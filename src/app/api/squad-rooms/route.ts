import { NextResponse } from "next/server";
import { requirePasscode } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { parseBody } from "@/lib/parseBody";

export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const { data, error } = await supabaseAdmin
    .from("live_squad_rooms")
    .select("id, host_id, squad_size, status, expires_at, created_at")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ rooms: data ?? [] });
}

export async function POST(req: Request): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const body = await parseBody(req);
  const { host_id, squad_size } = body;

  if (!host_id || !squad_size) {
    return NextResponse.json({ error: "host_id and squad_size required" }, { status: 400 });
  }
  if (!["2", "3", "4"].includes(String(squad_size))) {
    return NextResponse.json({ error: "squad_size must be 2, 3, or 4" }, { status: 400 });
  }

  const expiresAt = new Date(Date.now() + 2 * 60 * 1000);

  const { data, error } = await supabaseAdmin
    .from("live_squad_rooms")
    .insert({
      host_id,
      squad_size,
      status: "forming",
      expires_at: expiresAt.toISOString(),
    })
    .select("id, host_id, squad_size, status, expires_at, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Auto-create seat 1 for the host on Side A
  await supabaseAdmin.from("live_squad_seats").insert({
    room_id: data.id,
    side: "A",
    seat_index: 1,
    member_id: host_id,
    ready: true,
  });

  return NextResponse.json({ room: data }, { status: 201 });
}
