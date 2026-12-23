import { NextResponse } from "next/server";
import { requirePasscode } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { parseBody } from "@/lib/parseBody";

export const runtime = "nodejs";

const READY_STATUSES = new Set(["accepted", "ready"]);

export async function POST(
  req: Request,
  { params }: { params: { id: string } },
): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const { id } = params;
  const body = await parseBody(req);
  const { member_id, side, seat_index, invite_status, is_ready } = body;

  if (member_id == null || side == null || seat_index == null) {
    return NextResponse.json({ error: "member_id, side, seat_index required" }, { status: 400 });
  }

  const { data: room } = await supabaseAdmin
    .from("live_squad_rooms")
    .select("id, status, expires_at, squad_size")
    .eq("id", id)
    .single();

  if (!room) return NextResponse.json({ error: "Room not found" }, { status: 404 });
  if (room.status !== "forming") {
    return NextResponse.json({ error: "Room is not forming" }, { status: 400 });
  }
  if (new Date(room.expires_at) < new Date()) {
    await supabaseAdmin.from("live_squad_rooms").update({ status: "disbanded" }).eq("id", id);
    return NextResponse.json({ error: "Room disbanded" }, { status: 410 });
  }

  const existing = await supabaseAdmin
    .from("live_squad_seats")
    .select("id")
    .eq("room_id", id)
    .eq("member_id", member_id)
    .maybeSingle();

  const now = new Date().toISOString();
  const update: Record<string, any> = {
    side,
    seat_index,
    invite_status: invite_status ?? "accepted",
    is_ready: is_ready ?? true,
    ready_at: is_ready ? now : null,
  };

  if (existing?.data) {
    const { error } = await supabaseAdmin
      .from("live_squad_seats")
      .update(update)
      .eq("id", existing.data.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else {
    const { error } = await supabaseAdmin.from("live_squad_seats").insert({
      room_id: id,
      side,
      seat_index,
      member_id,
      invite_status: update.invite_status,
      is_ready: update.is_ready,
      ready_at: update.ready_at,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Auto-trigger pair when all seats are accepted + ready
  const { data: seats } = await supabaseAdmin
    .from("live_squad_seats")
    .select("id, side, seat_index, member_id, invite_status, is_ready")
    .eq("room_id", id);

  const allSeats = seats ?? [];
  const squadSize = Number(room.squad_size);
  const expectedSeats = squadSize * 2; // Side A + Side B

  if (
    allSeats.length >= expectedSeats &&
    allSeats.every((s) => READY_STATUSES.has(s.invite_status) && s.is_ready)
  ) {
    await supabaseAdmin.from("live_squad_rooms").update({ status: "ready" }).eq("id", id);
  }

  return NextResponse.json({ ok: true });
}
