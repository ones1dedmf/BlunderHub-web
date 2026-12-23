import { NextResponse } from "next/server";
import { requirePasscode } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { lichessChallenge, lichessGameUrl } from "@/lib/lichess";
import { getTier } from "@/lib/gameRules";

export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const { data, error } = await supabaseAdmin
    .from("club_matches")
    .select(
      "id, challenger_id, opponent_id, lichess_game_id, status, winner_id, played_date, created_at",
    )
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ matches: data ?? [] });
}

export async function POST(req: Request): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const body = await req.json();
  const { challenger_id, opponent_id } = body;

  if (!challenger_id || !opponent_id) {
    return NextResponse.json(
      { error: "challenger_id and opponent_id required" },
      { status: 400 },
    );
  }

  const [challengerRes, opponentRes] = await Promise.all([
    supabaseAdmin
      .from("members")
      .select("id, username, lichess_token, rating")
      .eq("id", challenger_id)
      .single(),
    supabaseAdmin.from("members").select("id, username, rating").eq("id", opponent_id).single(),
  ]);

  if (challengerRes.error || !challengerRes.data) {
    return NextResponse.json({ error: "Challenger not found" }, { status: 404 });
  }
  if (opponentRes.error || !opponentRes.data) {
    return NextResponse.json({ error: "Opponent not found" }, { status: 404 });
  }

  const challenger = challengerRes.data;
  const opponent = opponentRes.data;
  const token: string | null = challenger.lichess_token ?? null;

  let lichessGameId: string | null = null;
  if (token) {
    try {
      const challenge = await lichessChallenge(token, opponent.username);
      lichessGameId = challenge.id;
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Lichess challenge failed" },
        { status: 502 },
      );
    }
  }

  const tier = getTier(challenger.rating ?? 1200);
  const { data, error } = await supabaseAdmin
    .from("club_matches")
    .insert({
      challenger_id,
      opponent_id,
      lichess_game_id: lichessGameId ?? null,
      status: lichessGameId ? "pending" : "unranked",
    })
    .select("id, challenger_id, opponent_id, lichess_game_id, status, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json(
    {
      match: data,
      lichessUrl: lichessGameId ? lichessGameUrl(lichessGameId) : null,
      challengerTier: tier.label,
    },
    { status: 201 },
  );
}
