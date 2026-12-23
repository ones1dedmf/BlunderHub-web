import { NextResponse } from "next/server";
import { requirePasscode } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { isTeamTierValid, getTier } from "@/lib/gameRules";

export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const { data, error } = await supabaseAdmin
    .from("teams")
    .select("id, name, tag, team_tier, banner_color, motto, rival_team_id, vault_coins, season_xp, created_at")
    .order("season_xp", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ teams: data ?? [] });
}

export async function POST(req: Request): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const body = await req.json();
  const { name, tag, team_tier, banner_color, motto, rival_team_id } = body;

  if (!name || !tag || !team_tier) {
    return NextResponse.json({ error: "name, tag, and team_tier required" }, { status: 400 });
  }
  if (team_tier !== 3 && team_tier !== 6) {
    return NextResponse.json({ error: "team_tier must be 3 or 6" }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from("teams")
    .insert({ name, tag, team_tier, banner_color, motto, rival_team_id })
    .select("id, name, tag, team_tier, banner_color, motto, rival_team_id, vault_coins, season_xp, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ team: data }, { status: 201 });
}
