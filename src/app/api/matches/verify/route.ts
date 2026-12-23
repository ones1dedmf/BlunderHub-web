import { NextResponse } from "next/server";
import { requirePasscode } from "@/lib/auth";
import { parseBody } from "@/lib/parseBody";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { lichessGame } from "@/lib/lichess";
import {
  getTier,
  upsetBonusXP,
  splitCoins,
  monthKey,
  DAILY_MATCH_CAP,
  XP,
} from "@/lib/gameRules";

export const runtime = "nodejs";

const FINISHED_STATUSES = new Set([
  "mate",
  "resign",
  "stalemate",
  "timeout",
  "draw",
  "outoftime",
]);

export async function POST(req: Request): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const body = await parseBody(req);
  const { match_id, claimer_id } = body;

  if (!match_id || !claimer_id) {
    return NextResponse.json({ error: "match_id and claimer_id required" }, { status: 400 });
  }

  const { data: match, error: matchErr } = await supabaseAdmin
    .from("club_matches")
    .select(
      "id, challenger_id, opponent_id, lichess_game_id, status, winner_id, played_date",
    )
    .eq("id", match_id)
    .single();

  if (matchErr || !match) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }
  if (match.status === "verified") {
    return NextResponse.json({ error: "Match already verified" }, { status: 409 });
  }
  if (!match.lichess_game_id) {
    return NextResponse.json({ error: "No Lichess game linked" }, { status: 400 });
  }

  const [gameRes, challengerRes, opponentRes] = await Promise.all([
    lichessGame(match.lichess_game_id),
    supabaseAdmin
      .from("members")
      .select("id, username, rating, team_id, personal_coins, season_xp")
      .eq("id", match.challenger_id)
      .single(),
    supabaseAdmin
      .from("members")
      .select("id, username, rating, team_id, personal_coins, season_xp")
      .eq("id", match.opponent_id)
      .single(),
  ]);

  const game = gameRes as any;
  if (game.error || !game.status) {
    return NextResponse.json({ error: "Could not fetch Lichess game" }, { status: 502 });
  }

  const wUser = game.players?.white?.user?.id;
  const bUser = game.players?.black?.user?.id;
  if (!wUser || !bUser) {
    return NextResponse.json({ error: "Lichess game missing player info" }, { status: 400 });
  }

  const challenger = challengerRes.data as any;
  const opponent = opponentRes.data as any;

  const playersMatch =
    (wUser === challenger.username && bUser === opponent.username) ||
    (wUser === opponent.username && bUser === challenger.username);
  if (!playersMatch) {
    return NextResponse.json({ error: "Lichess players do not match match record" }, { status: 400 });
  }

  if (!FINISHED_STATUSES.has(game.status)) {
    return NextResponse.json({ error: "Lichess game not finished" }, { status: 400 });
  }

  let winner: "challenger" | "opponent" | "draw";
  if (game.status === "draw") {
    winner = "draw";
  } else if (game.winner === "white") {
    winner = wUser === challenger.username ? "challenger" : "opponent";
  } else {
    winner = wUser === challenger.username ? "opponent" : "challenger";
  }

  const playedDate = match.played_date || new Date().toISOString().slice(0, 10);

  // Daily cap: count verified matches for each player on this date
  const [chCapRes, oCapRes] = await Promise.all([
    supabaseAdmin
      .from("club_matches")
      .select("id")
      .eq("status", "verified")
      .eq("played_date", playedDate)
      .or(`challenger_id.eq.${match.challenger_id},opponent_id.eq.${match.challenger_id}`),
    supabaseAdmin
      .from("club_matches")
      .select("id")
      .eq("status", "verified")
      .eq("played_date", playedDate)
      .or(`challenger_id.eq.${match.opponent_id},opponent_id.eq.${match.opponent_id}`),
  ]);

  const challengerCount = (chCapRes?.data ?? []).length;
  const opponentCount = (oCapRes?.data ?? []).length;

  const award = async (
    member: any,
    isWinner: boolean,
    isDraw: boolean,
    countBefore: number,
  ): Promise<void> => {
    const underCap = countBefore < DAILY_MATCH_CAP;
    let xp = 0;
    let coins = 0;

    if (underCap) {
      if (isDraw) {
        xp = XP.DRAW_XP;
        coins = XP.DRAW_COINS;
      } else if (isWinner) {
        const winnerTier = getTier(member.rating ?? 1200);
        const loserRating =
          member.id === match.challenger_id ? (opponent.rating ?? 1200) : (challenger.rating ?? 1200);
        const loserTier = getTier(loserRating);
        xp = XP.WIN_BASE + upsetBonusXP(winnerTier.tier, loserTier.tier);
        coins = XP.COINS_WIN_BASE;
      } else {
        xp = XP.LOSS_XP;
        coins = XP.LOSS_COINS;
      }
    }

    const { personal, vault } = splitCoins(coins, !!member.team_id);

    const newSeasonXp = (member.season_xp ?? 0) + xp;
    const newPersonalCoins = (member.personal_coins ?? 0) + personal;

    await supabaseAdmin
      .from("members")
      .update({ season_xp: newSeasonXp, personal_coins: newPersonalCoins })
      .eq("id", member.id);

    if (vault > 0 && member.team_id) {
      const { data: team } = await supabaseAdmin
        .from("teams")
        .select("vault_coins")
        .eq("id", member.team_id)
        .single();
      await supabaseAdmin
        .from("teams")
        .update({ vault_coins: ((team?.vault_coins ?? 0) + vault) })
        .eq("id", member.team_id);
    }
  };

  const logs: any[] = [];
  const now = new Date().toISOString();
  const mk = monthKey();

  if (winner === "draw") {
    await award(challenger, false, true, challengerCount);
    await award(opponent, false, true, opponentCount);
    logs.push(
      {
        member_id: challenger.id,
        activity_type: "draw",
        xp_change: challengerCount < DAILY_MATCH_CAP ? XP.DRAW_XP : 0,
        coins_change: challengerCount < DAILY_MATCH_CAP ? splitCoins(XP.DRAW_COINS, !!challenger.team_id).personal : 0,
        month_key: mk,
        created_at: now,
        reference_id: match.id,
      },
      {
        member_id: opponent.id,
        activity_type: "draw",
        xp_change: opponentCount < DAILY_MATCH_CAP ? XP.DRAW_XP : 0,
        coins_change: opponentCount < DAILY_MATCH_CAP ? splitCoins(XP.DRAW_COINS, !!opponent.team_id).personal : 0,
        month_key: mk,
        created_at: now,
        reference_id: match.id,
      },
    );
  } else {
    const wMember = winner === "challenger" ? challenger : opponent;
    const lMember = winner === "challenger" ? opponent : challenger;
    const wCount = winner === "challenger" ? challengerCount : opponentCount;
    const lCount = winner === "challenger" ? opponentCount : challengerCount;

    const wTier = getTier(wMember.rating ?? 1200);
    const lTier = getTier(lMember.rating ?? 1200);
    const wXp = wCount < DAILY_MATCH_CAP ? XP.WIN_BASE + upsetBonusXP(wTier.tier, lTier.tier) : 0;
    const wCoins = wCount < DAILY_MATCH_CAP ? XP.COINS_WIN_BASE : 0;
    const lXp = lCount < DAILY_MATCH_CAP ? XP.LOSS_XP : 0;
    const lCoins = lCount < DAILY_MATCH_CAP ? XP.LOSS_COINS : 0;

    await award(wMember, true, false, wCount);
    await award(lMember, false, false, lCount);

    const { personal: wPersonal } = splitCoins(wCoins, !!wMember.team_id);
    const { personal: lPersonal } = splitCoins(lCoins, !!lMember.team_id);

    logs.push(
      {
        member_id: wMember.id,
        activity_type: "win",
        xp_change: wXp,
        coins_change: wPersonal,
        month_key: mk,
        created_at: now,
        reference_id: match.id,
      },
      {
        member_id: lMember.id,
        activity_type: "loss",
        xp_change: lXp,
        coins_change: lPersonal,
        month_key: mk,
        created_at: now,
        reference_id: match.id,
      },
    );
  }

  await supabaseAdmin
    .from("club_matches")
    .update({
      status: "verified",
      winner_id:
        winner === "challenger"
          ? match.challenger_id
          : winner === "opponent"
          ? match.opponent_id
          : null,
      played_date: playedDate,
    })
    .eq("id", match.id);

  if (logs.length) await supabaseAdmin.from("point_logs").insert(logs);

  return NextResponse.json({
    ok: true,
    match_id: match.id,
    winner,
    status: "verified",
  });
}
