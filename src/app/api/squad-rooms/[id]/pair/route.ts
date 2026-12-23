import { NextResponse } from "next/server";
import { requirePasscode } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { lichessChallenge } from "@/lib/lichess";
import { parseBody } from "@/lib/parseBody";

export const runtime = "nodejs";

export async function POST(
  req: Request,
  { params }: { params: { id: string } },
): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const { id } = params;

  const { data: room } = await supabaseAdmin
    .from("live_squad_rooms")
    .select("id, squad_size, status")
    .eq("id", id)
    .single();

  if (!room) return NextResponse.json({ error: "Room not found" }, { status: 404 });
  if (room.status !== "ready") {
    return NextResponse.json({ error: "Room not ready" }, { status: 400 });
  }

  const { data: seats } = await supabaseAdmin
    .from("live_squad_seats")
    .select("id, side, seat_index, member_id")
    .eq("room_id", id)
    .order("seat_index", { ascending: true });

  const sideA = (seats ?? []).filter((s) => s.side === "A").sort((a, b) => a.seat_index - b.seat_index);
  const sideB = (seats ?? []).filter((s) => s.side === "B").sort((a, b) => a.seat_index - b.seat_index);

  const pairs = Math.min(sideA.length, sideB.length);
  const results: any[] = [];
  const now = new Date().toISOString();

  for (let i = 0; i < pairs; i++) {
    const white = sideA[i];
    const black = sideB[i];

    // Prefer Side A's token; fall back to Side B's token.
    let challenger: { member_id: string; token: string | null } | null = null;
    let opponentUsername = black.member_id;
    let fallback = false;

    if (white.member_id && black.member_id) {
      const [wTok, bTok] = await Promise.all([
        supabaseAdmin.from("members").select("lichess_token, username").eq("id", white.member_id).single(),
        supabaseAdmin.from("members").select("lichess_token, username").eq("id", black.member_id).single(),
      ]);
      if (wTok.data?.lichess_token) {
        challenger = { member_id: white.member_id, token: wTok.data.lichess_token };
        opponentUsername = bTok.data?.username ?? black.member_id;
      } else if (bTok.data?.lichess_token) {
        challenger = { member_id: black.member_id, token: bTok.data.lichess_token };
        opponentUsername = wTok.data?.username ?? white.member_id;
        fallback = true;
      }
    }

    let gameId: string | null = null;
    let error: string | null = null;

    if (challenger?.token) {
      try {
        const challenge = await lichessChallenge(challenger.token, opponentUsername, {
          clockLimit: 10,
          clockIncrement: 0,
        });
        gameId = challenge.id;
      } catch (err) {
        error = err instanceof Error ? err.message : "challenge failed";
      }
    } else {
      fallback = true;
      error = "no lichess token";
    }

    // Save game_id to both paired seats
    await supabaseAdmin.from("live_squad_seats").update({ lichess_game_id: gameId }).eq("id", white.id);
    await supabaseAdmin.from("live_squad_seats").update({ lichess_game_id: gameId }).eq("id", black.id);

    results.push({
      pair: i + 1,
      white: white.member_id,
      black: black.member_id,
      lichess_game_id: gameId,
      fallback,
      error,
      lichess_url: gameId ? `https://lichess.org/${gameId}` : `https://lichess.org/${opponentUsername}#friend`,
    });
  }

  await supabaseAdmin.from("live_squad_rooms").update({ status: "in_progress" }).eq("id", id);

  return NextResponse.json({ ok: true, pairs: results });
}
