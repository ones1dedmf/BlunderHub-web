import { NextResponse } from "next/server";
import { requirePasscode } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { parseBody } from "@/lib/parseBody";

export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const { data, error } = await supabaseAdmin
    .from("daily_team_wars")
    .select("id, team_a_id, team_b_id, team_tier, current_fen, pgn, turn_color, turn_deadline, status, created_at")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ wars: data ?? [] });
}

export async function POST(req: Request): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const body = await parseBody(req);
  const { team_a_id, team_b_id, team_tier } = body;

  if (!team_a_id || !team_b_id || !team_tier) {
    return NextResponse.json({ error: "team_a_id, team_b_id, team_tier required" }, { status: 400 });
  }
  if (team_tier !== 3 && team_tier !== 6) {
    return NextResponse.json({ error: "team_tier must be 3 or 6" }, { status: 400 });
  }

  const now = new Date();
  const deadline = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const { data, error } = await supabaseAdmin
    .from("daily_team_wars")
    .insert({
      team_a_id,
      team_b_id,
      team_tier,
      current_fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      pgn: "",
      turn_color: "w",
      turn_deadline: deadline.toISOString(),
      status: "active",
    })
    .select("id, team_a_id, team_b_id, team_tier, current_fen, pgn, turn_color, turn_deadline, status, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ war: data }, { status: 201 });
}
