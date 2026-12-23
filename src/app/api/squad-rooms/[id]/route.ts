import { NextResponse } from "next/server";
import { requirePasscode } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { lichessChallenge } from "@/lib/lichess";

export const runtime = "nodejs";

export async function GET(
  req: Request,
  { params }: { params: { id: string } },
): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const { id } = params;

  const { data: room } = await supabaseAdmin
    .from("live_squad_rooms")
    .select("id, host_id, squad_size, status, expires_at, created_at")
    .eq("id", id)
    .single();

  if (!room) return NextResponse.json({ error: "Room not found" }, { status: 404 });

  // Auto-disband if expired and still forming
  if (room.status === "forming" && new Date(room.expires_at) < new Date()) {
    await supabaseAdmin.from("live_squad_rooms").update({ status: "disbanded" }).eq("id", id);
    room.status = "disbanded";
  }

  const { data: seats } = await supabaseAdmin
    .from("live_squad_seats")
    .select("id, side, seat_index, member_id, ready, ready_at")
    .eq("room_id", id)
    .order("side", { ascending: true })
    .order("seat_index", { ascending: true });

  return NextResponse.json({ room, seats: seats ?? [] });
}

export async function POST(
  req: Request,
  { params }: { params: { id: string } },
): Promise<Response> {
  const gate = requirePasscode();
  if (gate) return gate;

  const { id } = params;
  const body = await req.json();
  const { pair } = body;

  if (pair !== true) {
    return NextResponse.json({ error: "pair required" }, { status: 400 });
  }

  const { data: room } = await supabaseAdmin
    .from("live_squad_rooms")
    .select("id, squad_size, status")
    .eq("id", id)
    .single();

  if (!room) return NextResponse.json({ error: "Room not found" }, { status: 404 });
  if (room.status !== "ready") {
    return NextResponse.json({ error: "Room not ready" }, { status: 400 });
  }

  const { data: seats } = await supabaseAdmin
    .from("live_squad_seats")
    .select("id, side, seat_index, member_id")
    .eq("room_id", id)
    .eq("ready", true)
    .order("seat_index", { ascending: true });

  const sideA = (seats ?? []).filter((s) => s.side === "A").sort((a, b) => a.seat_index - b.seat_index);
  const sideB = (seats ?? []).filter((s) => s.side === "B").sort((a, b) => a.seat_index - b.seat_index);

  const pairs = Math.min(sideA.length, sideB.length);
  const challenges: any[] = [];

  for (let i = 0; i < pairs; i++) {
    const white = sideA[i];
    const black = sideB[i];
    // Fetch challenger token
    const { data: member } = await supabaseAdmin
      .from("members")
      .select("username, lichess_token")
      .eq("id", white.member_id)
      .single();

    if (member?.lichess_token) {
      try {
        const challenge = await lichessChallenge(member.lichess_token, black.member_id);
        challenges.push({ white: white.member_id, black: black.member_id, challenge });
      } catch (err) {
        challenges.push({ white: white.member_id, black: black.member_id, error: "challenge failed" });
      }
    } else {
      challenges.push({ white: white.member_id, black: black.member_id, error: "no token" });
    }
  }

  await supabaseAdmin.from("live_squad_rooms").update({ status: "paired" }).eq("id", id);

  return NextResponse.json({ ok: true, pairs: challenges });
}
