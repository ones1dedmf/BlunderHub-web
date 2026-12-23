import { NextResponse } from "next/server";
import { requirePasscode } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { monthKey } from "@/lib/gameRules";

export const runtime = "nodejs";

const MONTH = monthKey();

type TitleRow = {
  title: string;
  member_id: string | null;
  team_id: string | null;
};

async function insertTitles(titles: TitleRow[]): Promise<void> {
  await supabaseAdmin.from("monthly_titles").delete().eq("month_key", MONTH);
  const rows = titles.map((t) => ({
    title: t.title,
    member_id: t.member_id,
    team_id: t.team_id,
    month_key: MONTH,
  }));
  await supabaseAdmin.from("monthly_titles").insert(rows);
}

export async function POST(): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  // Individual standings
  const { data: members } = await supabaseAdmin
    .from("members")
    .select("id, username, season_xp, team_id")
    .order("season_xp", { ascending: false });

  // Team standings
  const { data: teams } = await supabaseAdmin
    .from("teams")
    .select("id, name, season_xp")
    .order("season_xp", { ascending: false });

  const titles: TitleRow[] = [];

  // 1. Grandmaster of BlunderHub — top season_xp
  titles.push({
    title: "Grandmaster of BlunderHub",
    member_id: members?.[0]?.id ?? null,
    team_id: null,
  });

  // 2. Giant Slayer — most upset XP (win logs with largest xp_change sum)
  const { data: winLogs } = await supabaseAdmin
    .from("point_logs")
    .select("member_id, xp_change")
    .eq("activity_type", "win")
    .eq("month_key", MONTH);
  const upsetMap = new Map<string, number>();
  for (const log of winLogs ?? []) {
    if (!log.member_id) continue;
    upsetMap.set(log.member_id, (upsetMap.get(log.member_id) ?? 0) + (log.xp_change ?? 0));
  }
  const giantSlayer = Array.from(upsetMap.entries()).sort((a, b) => b[1] - a[1])[0];
  titles.push({
    title: "Giant Slayer",
    member_id: giantSlayer ? giantSlayer[0] : null,
    team_id: null,
  });

  // 3. The Iron Pawn — most distinct days active in point_logs
  const { data: allLogs } = await supabaseAdmin
    .from("point_logs")
    .select("member_id, created_at")
    .eq("month_key", MONTH);
  const daysMap = new Map<string, Set<string>>();
  for (const log of allLogs ?? []) {
    if (!log.member_id || !log.created_at) continue;
    const day = log.created_at.slice(0, 10);
    if (!daysMap.has(log.member_id)) daysMap.set(log.member_id, new Set());
    daysMap.get(log.member_id)!.add(day);
  }
  const ironPawn = Array.from(daysMap.entries()).sort((a, b) => b[1].size - a[1].size)[0];
  titles.push({
    title: "The Iron Pawn",
    member_id: ironPawn ? ironPawn[0] : null,
    team_id: null,
  });

  // 4. Sensei of the Month — most coach_tip entries
  const { data: coachLogs } = await supabaseAdmin
    .from("point_logs")
    .select("member_id")
    .eq("activity_type", "coach_tip")
    .eq("month_key", MONTH);
  const coachMap = new Map<string, number>();
  for (const log of coachLogs ?? []) {
    if (!log.member_id) continue;
    coachMap.set(log.member_id, (coachMap.get(log.member_id) ?? 0) + 1);
  }
  const sensei = Array.from(coachMap.entries()).sort((a, b) => b[1] - a[1])[0];
  titles.push({
    title: "Sensei of the Month",
    member_id: sensei ? sensei[0] : null,
    team_id: null,
  });

  // 5. Wizard of the Board — most wizards_chess_enabled wins (placeholder field)
  const { data: wizardLogs } = await supabaseAdmin
    .from("point_logs")
    .select("member_id")
    .eq("activity_type", "wizard_win")
    .eq("month_key", MONTH);
  const wizardMap = new Map<string, number>();
  for (const log of wizardLogs ?? []) {
    if (!log.member_id) continue;
    wizardMap.set(log.member_id, (wizardMap.get(log.member_id) ?? 0) + 1);
  }
  const wizard = Array.from(wizardMap.entries()).sort((a, b) => b[1] - a[1])[0];
  titles.push({
    title: "Wizard of the Board",
    member_id: wizard ? wizard[0] : null,
    team_id: null,
  });

  // 6. BlunderHub Champions — top team season_xp
  titles.push({
    title: "BlunderHub Champions",
    member_id: null,
    team_id: teams?.[0]?.id ?? null,
  });

  // 7. Hive Mind — most daily_team_wars wins
  const { data: warLogs } = await supabaseAdmin
    .from("point_logs")
    .select("member_id")
    .eq("activity_type", "team_war_win")
    .eq("month_key", MONTH);
  const teamWinMap = new Map<string, number>();
  for (const log of warLogs ?? []) {
    if (!log.member_id) continue;
    const { data: member } = await supabaseAdmin
      .from("members")
      .select("team_id")
      .eq("id", log.member_id)
      .single();
    if (member?.team_id) {
      teamWinMap.set(member.team_id, (teamWinMap.get(member.team_id) ?? 0) + 1);
    }
  }
  const hiveMind = Array.from(teamWinMap.entries()).sort((a, b) => b[1] - a[1])[0];
  titles.push({
    title: "Hive Mind",
    member_id: null,
    team_id: hiveMind ? hiveMind[0] : null,
  });

  // 8. Squad Goals — most squad_combo logs
  const { data: comboLogs } = await supabaseAdmin
    .from("point_logs")
    .select("member_id")
    .eq("activity_type", "squad_combo")
    .eq("month_key", MONTH);
  const comboMap = new Map<string, number>();
  for (const log of comboLogs ?? []) {
    if (!log.member_id) continue;
    const { data: member } = await supabaseAdmin
      .from("members")
      .select("team_id")
      .eq("id", log.member_id)
      .single();
    if (member?.team_id) {
      comboMap.set(member.team_id, (comboMap.get(member.team_id) ?? 0) + 1);
    }
  }
  const squadGoals = Array.from(comboMap.entries()).sort((a, b) => b[1] - a[1])[0];
  titles.push({
    title: "Squad Goals",
    member_id: null,
    team_id: squadGoals ? squadGoals[0] : null,
  });

  await insertTitles(titles);

  // Set active_title on winning members
  for (const t of titles) {
    if (t.member_id) {
      await supabaseAdmin
        .from("members")
        .update({ active_title: t.title })
        .eq("id", t.member_id);
    }
    if (t.team_id) {
      await supabaseAdmin
        .from("teams")
        .update({ active_title: t.title })
        .eq("id", t.team_id);
    }
  }

  // Reset season_xp to 0 for all members and teams
  await supabaseAdmin.from("members").update({ season_xp: 0 }).neq("id", "-1");
  await supabaseAdmin.from("teams").update({ season_xp: 0 }).neq("id", "-1");

  return NextResponse.json({
    ok: true,
    month: MONTH,
    titles,
  });
}
