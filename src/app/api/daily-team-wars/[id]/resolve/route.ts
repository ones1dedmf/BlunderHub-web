import { NextResponse } from "next/server";
import { requirePasscode } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { parseBody } from "@/lib/parseBody";
import { Chess } from "chess.js";
import type { Square } from "chess.js";
import { XP, monthKey, splitCoins } from "@/lib/gameRules";

export const runtime = "nodejs";

export async function POST(
  req: Request,
  { params }: { params: { id: string } },
): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const { id } = params;

  const { data: war } = await supabaseAdmin
    .from("daily_team_wars")
    .select("id, team_a_id, team_b_id, current_fen, pgn, turn_color, status")
    .eq("id", id)
    .single();

  if (!war) return NextResponse.json({ error: "War not found" }, { status: 404 });
  if (war.status !== "active") {
    return NextResponse.json({ error: "War is not active" }, { status: 400 });
  }

  const c = new Chess(war.current_fen);

  // Top-voted legal move, tie-break by earliest vote
  const { data: votes } = await supabaseAdmin
    .from("team_war_votes")
    .select("san, created_at")
    .eq("war_id", id)
    .order("created_at", { ascending: true });

  const legalMoves: { san: string; from: Square; to: Square }[] = c.moves({
    verbose: true,
  });
  const legalSans = new Set(legalMoves.map((m) => m.san));

  const voteCounts: Record<string, { count: number; earliest: string }> = {};
  for (const v of votes ?? []) {
    if (!legalSans.has(v.san)) continue;
    if (!voteCounts[v.san]) voteCounts[v.san] = { count: 0, earliest: v.created_at };
    voteCounts[v.san].count++;
  }

  const best = Object.entries(voteCounts).sort((a, b) => {
    if (b[1].count !== a[1].count) return b[1].count - a[1].count;
    return a[1].earliest.localeCompare(b[1].earliest);
  })[0];

  if (!best) {
    return NextResponse.json({ error: "No legal votes to resolve" }, { status: 400 });
  }

  const [san] = best;
  const move = c.move(san);
  if (!move) {
    return NextResponse.json({ error: "Selected move is not legal" }, { status: 400 });
  }

  const newFen = c.fen();
  const newPgn = war.pgn ? `${war.pgn} ${san}` : san;
  const isGameOver = c.isGameOver();
  const nextTurn = c.turn() as "w" | "b";

  const now = new Date();
  const deadline = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const mk = monthKey();

  const update: Record<string, any> = {
    current_fen: newFen,
    pgn: newPgn,
    turn_color: nextTurn,
    turn_deadline: deadline.toISOString(),
  };

  let result: "checkmate" | "draw" | null = null;
  if (isGameOver) {
    update.status = "finished";
    result = c.isCheckmate() ? "checkmate" : "draw";
  }

  await supabaseAdmin.from("daily_team_wars").update(update).eq("id", id);

  // Award on checkmate/draw
  if (result) {
    const [teamARes, teamBRes] = await Promise.all([
      supabaseAdmin.from("teams").select("id, season_xp, vault_coins").eq("id", war.team_a_id).single(),
      supabaseAdmin.from("teams").select("id, season_xp, vault_coins").eq("id", war.team_b_id).single(),
    ]);

    const teamA = teamARes.data as any;
    const teamB = teamBRes.data as any;

    if (result === "checkmate") {
      // Winner = side that delivered checkmate = side that just moved = previous turn color
      const winnerColor = c.turn() === "w" ? "b" : "w";
      const winnerTeam = winnerColor === "w" ? teamA : teamB;
      const loserTeam = winnerColor === "w" ? teamB : teamA;

      await supabaseAdmin.from("teams").update({
        season_xp: (winnerTeam.season_xp ?? 0) + XP.TEAM_WAR_WIN_XP,
        vault_coins: (winnerTeam.vault_coins ?? 0) + XP.TEAM_WAR_WIN_VAULT_COINS,
      }).eq("id", winnerTeam.id);

      // 10 XP per participant of winning team
      const { data: winnerMembers } = await supabaseAdmin
        .from("members")
        .select("id, season_xp")
        .eq("team_id", winnerTeam.id);

      const now2 = new Date().toISOString();
      const logs = (winnerMembers ?? []).map((m) => ({
        member_id: m.id,
        activity_type: "team_war_win",
        xp_change: XP.TEAM_WAR_PARTICIPANT_XP,
        coins_change: 0,
        month_key: mk,
        created_at: now2,
      }));
      if (logs.length) await supabaseAdmin.from("point_logs").insert(logs);
      for (const m of winnerMembers ?? []) {
        await supabaseAdmin.from("members").update({
          season_xp: (m.season_xp ?? 0) + XP.TEAM_WAR_PARTICIPANT_XP,
        }).eq("id", m.id);
      }
    } else {
      // Draw: split award
      for (const team of [teamA, teamB]) {
        await supabaseAdmin.from("teams").update({
          season_xp: (team.season_xp ?? 0) + Math.floor(XP.TEAM_WAR_WIN_XP / 2),
          vault_coins: (team.vault_coins ?? 0) + Math.floor(XP.TEAM_WAR_WIN_VAULT_COINS / 2),
        }).eq("id", team.id);
      }
    }
  }

  return NextResponse.json({
    ok: true,
    san,
    fen: newFen,
    pgn: newPgn,
    turn_color: nextTurn,
    status: update.status ?? "active",
    result,
  });
}
