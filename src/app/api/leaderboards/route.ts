import { NextResponse } from "next/server";
import { requirePasscode } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const { data: members, error: mErr } = await supabaseAdmin
    .from("members")
    .select("id, username, rating, tier, season_xp, personal_coins, active_title, team_id")
    .order("season_xp", { ascending: false });

  if (mErr) return NextResponse.json({ error: mErr.message }, { status: 500 });

  const { data: teams, error: tErr } = await supabaseAdmin
    .from("teams")
    .select("id, name, tag, banner_color, season_xp, vault_coins")
    .order("season_xp", { ascending: false });

  if (tErr) return NextResponse.json({ error: tErr.message }, { status: 500 });

  return NextResponse.json({
    members: members ?? [],
    teams: teams ?? [],
  });
}
