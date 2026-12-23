import { NextResponse } from "next/server";
import { requirePasscode } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const { data, error } = await supabaseAdmin
    .from("members")
    .select("id, username, email, rating, tier, team_id, has_lichess_token, personal_coins, season_xp, active_title, created_at")
    .order("season_xp", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ members: data ?? [] });
}

export async function POST(req: Request): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const body = await req.json();
  const { username, email, rating = 1200, team_id } = body;

  if (!username || !email) {
    return NextResponse.json({ error: "username and email required" }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from("members")
    .insert({ username, email, rating, team_id })
    .select("id, username, email, rating, tier, team_id, personal_coins, season_xp, active_title, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ member: data }, { status: 201 });
}
