import { createHash } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const SESSION_COOKIE = "blunderhub_session";

function sessionValue(passcode: string): string {
  return createHash("sha256").update(passcode).digest("hex");
}

export function validateSessionCookie(): boolean {
  const passcode = process.env.CLUB_PASSCODE;
  if (!passcode) return false;
  const cookieStore = cookies();
  const session = cookieStore.get(SESSION_COOKIE)?.value;
  if (!session) return false;
  return session === sessionValue(passcode);
}

export function requirePasscode(): NextResponse | null {
  if (!validateSessionCookie()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}

export function setSessionCookie(response: NextResponse): void {
  const passcode = process.env.CLUB_PASSCODE;
  if (!passcode) return;
  response.cookies.set(SESSION_COOKIE, sessionValue(passcode), {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    path: "/",
    expires: new Date(0),
  });
}
