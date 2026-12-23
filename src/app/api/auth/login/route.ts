import { NextResponse } from "next/server";
import { setSessionCookie } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(req: Request): Promise<Response> {
  const { passcode } = (await req.json()) as { passcode?: string };
  const expected = process.env.CLUB_PASSCODE;
  if (!expected || passcode !== expected) {
    return NextResponse.json({ error: "Invalid passcode" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  setSessionCookie(res);
  return res;
}
