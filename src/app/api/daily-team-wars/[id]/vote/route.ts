import { NextResponse } from "next/server";
import { requirePasscode } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { parseBody } from "@/lib/parseBody";

export const runtime = "nodejs";

export async function POST(
  req: Request,
  { params }: { params: { id: string } },
): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const { id } = params;
  const body = await parseBody(req);
  const { member_id, san, comment } = body;

  if (!member_id || !san) {
    return NextResponse.json({ error: "member_id and san required" }, { status: 400 });
  }

  const { data: war } = await supabaseAdmin
    .from("daily_team_wars")
    .select("id, team_a_id, team_b_id, turn_color, status")
    .eq("id", id)
    .single();

  if (!war) return NextResponse.json({ error: "War not found" }, { status: 404 });
  if (war.status !== "active") {
    return NextResponse.json({ error: "War is not active" }, { status: 400 });
  }

  const { data: member } = await supabaseAdmin
    .from("members")
    .select("id, team_id")
    .eq("id", member_id)
    .single();

  if (!member || (member.team_id !== war.team_a_id && member.team_id !== war.team_b_id)) {
    return NextResponse.json({ error: "Member not on either team" }, { status: 403 });
  }

  const { error } = await supabaseAdmin.from("team_war_votes").insert({
    war_id: id,
    member_id,
    san,
    comment: comment ?? null,
    created_at: new Date().toISOString(),
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
