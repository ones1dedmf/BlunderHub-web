import { NextResponse } from "next/server";
import { requirePasscode } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { parseBody } from "@/lib/parseBody";
import { monthKey, XP, splitCoins } from "@/lib/gameRules";

export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const { data, error } = await supabaseAdmin
    .from("highlights")
    .select("id, member_id, lichess_game_url, key_move, note, coach_tip, created_at")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ highlights: data ?? [] });
}

export async function POST(req: Request): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const body = await parseBody(req);
  const { member_id, lichess_game_url, key_move, note } = body;

  if (!member_id || !lichess_game_url || !key_move || !note) {
    return NextResponse.json(
      { error: "member_id, lichess_game_url, key_move, and note required" },
      { status: 400 },
    );
  }

  const { data: member, error: mErr } = await supabaseAdmin
    .from("members")
    .select("id, rating, team_id, personal_coins, season_xp")
    .eq("id", member_id)
    .single();

  if (mErr || !member) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  const now = new Date().toISOString();
  const mk = monthKey();

  const { personal } = splitCoins(0, !!member.team_id); // 0 coins for highlight post
  const newSeasonXp = (member.season_xp ?? 0) + XP.HIGHLIGHT_XP;
  const newPersonalCoins = (member.personal_coins ?? 0) + personal;

  await supabaseAdmin
    .from("members")
    .update({ season_xp: newSeasonXp, personal_coins: newPersonalCoins })
    .eq("id", member_id);

  const { data: highlight, error: hErr } = await supabaseAdmin
    .from("highlights")
    .insert({
      member_id,
      lichess_game_url,
      key_move,
      note,
      coach_tip: null,
    })
    .select("id")
    .single();

  if (hErr) return NextResponse.json({ error: hErr.message }, { status: 500 });

  await supabaseAdmin.from("point_logs").insert({
    member_id,
    activity_type: "highlight",
    xp_change: XP.HIGHLIGHT_XP,
    coins_change: personal,
    month_key: mk,
    created_at: now,
    reference_id: highlight.id,
  });

  return NextResponse.json({ ok: true, highlight_id: highlight.id, xp: XP.HIGHLIGHT_XP });
}

export async function PATCH(req: Request): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const body = await parseBody(req);
  const { highlight_id, coach_id, coach_tip } = body;

  if (!highlight_id || !coach_id || !coach_tip) {
    return NextResponse.json(
      { error: "highlight_id, coach_id, and coach_tip required" },
      { status: 400 },
    );
  }

  const highlightRes = await supabaseAdmin
    .from("highlights")
    .select("member_id")
    .eq("id", highlight_id)
    .single();
  const highlight = highlightRes.data as any;
  if (!highlight) {
    return NextResponse.json({ error: "Highlight not found" }, { status: 404 });
  }

  const [coachRes, posterRes] = await Promise.all([
    supabaseAdmin
      .from("members")
      .select("id, rating, tier, team_id, personal_coins, season_xp")
      .eq("id", coach_id)
      .single(),
    supabaseAdmin.from("members").select("id, rating, tier").eq("id", highlight.member_id).single(),
  ]);
  const coach = coachRes.data as any;
  const poster = posterRes.data as any;

  if (!highlight || !coach || !poster) {
    return NextResponse.json({ error: "Highlight, coach, or poster not found" }, { status: 404 });
  }

  const coachTierNum = coach.tier ? Number(String(coach.tier).slice(1)) : 6;
  const posterTierNum = poster.tier ? Number(String(poster.tier).slice(1)) : 6;
  if (coachTierNum >= posterTierNum) {
    return NextResponse.json(
      { error: "Coach must be a higher tier (lower tier number) than the poster" },
      { status: 400 },
    );
  }

  const now = new Date().toISOString();
  const mk = monthKey();

  const { personal, vault } = splitCoins(XP.COACH_TIP_COINS, !!coach.team_id);
  const newSeasonXp = (coach.season_xp ?? 0) + XP.COACH_TIP_XP;
  const newPersonalCoins = (coach.personal_coins ?? 0) + personal;

  await supabaseAdmin.from("members").update({
    season_xp: newSeasonXp,
    personal_coins: newPersonalCoins,
  }).eq("id", coach_id);

  if (vault > 0 && coach.team_id) {
    const { data: team } = await supabaseAdmin
      .from("teams")
      .select("vault_coins")
      .eq("id", coach.team_id)
      .single();
    await supabaseAdmin
      .from("teams")
      .update({ vault_coins: ((team?.vault_coins ?? 0) + vault) })
      .eq("id", coach.team_id);
  }

  await supabaseAdmin.from("highlights").update({ coach_tip }).eq("id", highlight_id);

  await supabaseAdmin.from("point_logs").insert({
    member_id: coach_id,
    activity_type: "coach_tip",
    xp_change: XP.COACH_TIP_XP,
    coins_change: personal,
    month_key: mk,
    created_at: now,
    reference_id: highlight_id,
  });

  return NextResponse.json({ ok: true, xp: XP.COACH_TIP_XP, coins: personal });
}
