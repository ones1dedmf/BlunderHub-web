import { NextResponse } from "next/server";
import { requirePasscode } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { lichessDailyPuzzle } from "@/lib/lichess";
import { parseBody } from "@/lib/parseBody";
import { monthKey, XP, splitCoins } from "@/lib/gameRules";

export const runtime = "nodejs";

const today = new Date().toISOString().slice(0, 10);

export async function GET(): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const { data: cached } = await supabaseAdmin
    .from("daily_puzzles")
    .select("*")
    .eq("puzzle_date", today)
    .single();

  if (cached) return NextResponse.json({ puzzle: cached });

  let puzzle: any;
  try {
    puzzle = await lichessDailyPuzzle();
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch daily puzzle" },
      { status: 502 },
    );
  }

  const { data, error } = await supabaseAdmin
    .from("daily_puzzles")
    .upsert({ puzzle_date: today, ...puzzle }, { onConflict: "puzzle_date" })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ puzzle: data });
}

export async function POST(req: Request): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const body = await parseBody(req);
  const { member_id, move_san, explanation } = body;

  if (!member_id || !move_san || !explanation) {
    return NextResponse.json(
      { error: "member_id, move_san, and explanation required" },
      { status: 400 },
    );
  }

  // 1 per puzzle_date: prevent duplicate submissions
  const { data: existing } = await supabaseAdmin
    .from("point_logs")
    .select("id")
    .eq("member_id", member_id)
    .eq("activity_type", "puzzle")
    .gte("created_at", `${today}T00:00:00.000Z`)
    .lt("created_at", `${new Date(Date.now() + 86400000).toISOString().slice(0, 10)}T00:00:00.000Z`)
    .maybeSingle();

  if (existing) {
    return NextResponse.json({ error: "Already submitted today's puzzle" }, { status: 409 });
  }

  const { data: member, error: mErr } = await supabaseAdmin
    .from("members")
    .select("id, username, rating, team_id, personal_coins, season_xp")
    .eq("id", member_id)
    .single();

  if (mErr || !member) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  const now = new Date().toISOString();
  const mk = monthKey();

  const { personal, vault } = splitCoins(XP.PUZZLE_COINS, !!member.team_id);
  const newSeasonXp = (member.season_xp ?? 0) + XP.PUZZLE_XP;
  const newPersonalCoins = (member.personal_coins ?? 0) + personal;

  await supabaseAdmin
    .from("members")
    .update({ season_xp: newSeasonXp, personal_coins: newPersonalCoins })
    .eq("id", member_id);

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

  await supabaseAdmin.from("point_logs").insert({
    member_id,
    activity_type: "puzzle",
    xp_change: XP.PUZZLE_XP,
    coins_change: personal,
    month_key: mk,
    created_at: now,
  });

  // Squad combo: if full team submitted today, award +10 XP + 10 Coins each
  let comboAwarded = false;
  if (member.team_id) {
    const { data: teamMembers } = await supabaseAdmin
      .from("members")
      .select("id, personal_coins, season_xp")
      .eq("team_id", member.team_id);

    if (!teamMembers || teamMembers.length === 0) {
      return NextResponse.json({ ok: true, xp: XP.PUZZLE_XP, coins: personal, squadCombo: false });
    }

    const startOfDay = `${today}T00:00:00.000Z`;
    const endOfDay = `${new Date(Date.now() + 86400000).toISOString().slice(0, 10)}T00:00:00.000Z`;

    const submittedIds = await supabaseAdmin
      .from("point_logs")
      .select("member_id")
      .eq("activity_type", "puzzle")
      .gte("created_at", startOfDay)
      .lt("created_at", endOfDay);

    const submittedSet = new Set(
      (submittedIds.data ?? []).map((r) => r.member_id),
    );

    const allSubmitted = teamMembers.every((m) => submittedSet.has(m.id));

    if (allSubmitted && teamMembers.length > 0) {
      comboAwarded = true;
      const now2 = new Date().toISOString();
      const comboLogs = teamMembers.map((m) => ({
        member_id: m.id,
        activity_type: "squad_combo",
        xp_change: XP.SQUAD_COMBO_XP,
        coins_change: splitCoins(XP.SQUAD_COMBO_COINS, true).personal,
        month_key: mk,
        created_at: now2,
      }));
      await supabaseAdmin.from("point_logs").insert(comboLogs);

      for (const m of teamMembers) {
        await supabaseAdmin.from("members").update({
          season_xp: (m.season_xp ?? 0) + XP.SQUAD_COMBO_XP,
          personal_coins: (m.personal_coins ?? 0) + splitCoins(XP.SQUAD_COMBO_COINS, true).personal,
        }).eq("id", m.id);
      }

      // vault coins for team members with teams
      const { data: teams } = await supabaseAdmin
        .from("teams")
        .select("id, vault_coins")
        .eq("id", member.team_id)
        .single();
      if (teams) {
        const vaultTotal = splitCoins(XP.SQUAD_COMBO_COINS, true).vault * teamMembers.length;
        await supabaseAdmin
          .from("teams")
          .update({ vault_coins: (teams.vault_coins ?? 0) + vaultTotal })
          .eq("id", member.team_id);
      }
    }
  }

  return NextResponse.json({
    ok: true,
    xp: XP.PUZZLE_XP,
    coins: personal,
    squadCombo: comboAwarded,
  });
}
