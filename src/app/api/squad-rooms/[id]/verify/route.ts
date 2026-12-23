import { NextResponse } from "next/server";
import { requirePasscode } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { lichessGame } from "@/lib/lichess";
import { parseBody } from "@/lib/parseBody";
import { monthKey, XP, splitCoins } from "@/lib/gameRules";

export const runtime = "nodejs";

const FINISHED_STATUSES = new Set(["mate", "resign", "stalemate", "timeout", "draw", "outoftime"]);

export async function POST(
  req: Request,
  { params }: { params: { id: string } },
): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const { id } = params;

  const { data: room } = await supabaseAdmin
    .from("live_squad_rooms")
    .select("id, status")
    .eq("id", id)
    .single();

  if (!room) return NextResponse.json({ error: "Room not found" }, { status: 404 });

  const { data: seats } = await supabaseAdmin
    .from("live_squad_seats")
    .select("id, side, seat_index, member_id, lichess_game_id, board_result")
    .eq("room_id", id)
    .order("seat_index", { ascending: true });

  const sideA = (seats ?? []).filter((s) => s.side === "A").sort((a, b) => a.seat_index - b.seat_index);
  const sideB = (seats ?? []).filter((s) => s.side === "B").sort((a, b) => a.seat_index - b.seat_index);

  const pairs = Math.min(sideA.length, sideB.length);
  const now = new Date().toISOString();
  const mk = monthKey();

  // Verify each pair's board
  for (let i = 0; i < pairs; i++) {
    const white = sideA[i];
    const black = sideB[i];
    const gameId = white.lichess_game_id ?? black.lichess_game_id;

    if (!gameId) continue;

    let result: "A" | "B" | "draw" | null = null;
    try {
      const game = await lichessGame(gameId);
      if (FINISHED_STATUSES.has(game.status)) {
        if (game.status === "draw") result = "draw";
        else if (game.winner === "white") result = "A";
        else if (game.winner === "black") result = "B";
      }
    } catch {
      // board result not available yet
    }

    if (result) {
      await supabaseAdmin.from("live_squad_seats").update({ board_result: result }).eq("id", white.id);
      await supabaseAdmin.from("live_squad_seats").update({ board_result: result }).eq("id", black.id);
    }
  }

  // Refresh seats
  const { data: freshSeats } = await supabaseAdmin
    .from("live_squad_seats")
    .select("id, side, seat_index, member_id, board_result")
    .eq("room_id", id)
    .order("seat_index", { ascending: true });

  const freshA = (freshSeats ?? []).filter((s) => s.side === "A").sort((a, b) => a.seat_index - b.seat_index);
  const freshB = (freshSeats ?? []).filter((s) => s.side === "B").sort((a, b) => a.seat_index - b.seat_index);

  const allHaveResults = freshA.every((s) => s.board_result) && freshB.every((s) => s.board_result);

  if (!allHaveResults) {
    return NextResponse.json({
      ok: false,
      error: "Not all boards have results yet",
      verified: freshSeats?.filter((s) => s.board_result).length ?? 0,
      total: pairs,
    });
  }

  // Tally
  let winsA = 0;
  let winsB = 0;
  let draws = 0;
  for (let i = 0; i < pairs; i++) {
    const r = freshA[i].board_result;
    if (r === "A") winsA++;
    else if (r === "B") winsB++;
    else draws++;
  }

  const winnerSide = winsA > winsB ? "A" : winsB > winsA ? "B" : "draw";

  await supabaseAdmin
    .from("live_squad_rooms")
    .update({ status: "completed" })
    .eq("id", id);

  // Awards
  const awardXP = winnerSide === "draw" ? 8 : 20;
  const awardCoins = winnerSide === "draw" ? 5 : 15;

  const winningMembers =
    winnerSide === "draw"
      ? [...freshA, ...freshB]
      : winnerSide === "A"
      ? freshA
      : freshB;

  const logs: any[] = [];

  for (const m of winningMembers) {
    const { data: member } = await supabaseAdmin
      .from("members")
      .select("id, rating, team_id, personal_coins, season_xp")
      .eq("id", m.member_id)
      .single();

    if (!member) continue;

    const { personal, vault } = splitCoins(awardCoins, !!member.team_id);
    const newSeasonXp = (member.season_xp ?? 0) + awardXP;
    const newPersonalCoins = (member.personal_coins ?? 0) + personal;

    await supabaseAdmin.from("members").update({
      season_xp: newSeasonXp,
      personal_coins: newPersonalCoins,
    }).eq("id", member.id);

    if (vault > 0 && member.team_id) {
      const { data: team } = await supabaseAdmin
        .from("teams")
        .select("vault_coins")
        .eq("id", member.team_id)
        .single();
      await supabaseAdmin.from("teams").update({
        vault_coins: ((team?.vault_coins ?? 0) + vault),
      }).eq("id", member.team_id);
    }

    logs.push({
      member_id: member.id,
      activity_type: "live_squad",
      xp_change: awardXP,
      coins_change: personal,
      month_key: mk,
      created_at: now,
    });
  }

  if (logs.length) await supabaseAdmin.from("point_logs").insert(logs);

  return NextResponse.json({
    ok: true,
    winner_side: winnerSide,
    wins_a: winsA,
    wins_b: winsB,
    draws,
    awarded_members: winningMembers.length,
    xp_per_member: awardXP,
    coins_per_member: awardCoins,
  });
}
