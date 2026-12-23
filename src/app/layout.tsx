import type { Metadata } from "next";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@/lib/auth";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "BlunderHub — Private Chess Club & Arena",
  description: "Private chess club: 1v1 matches, team wars, daily puzzles, and squad rooms.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = cookies();
  const hasSession = !!cookieStore.get(SESSION_COOKIE)?.value;

  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased min-h-svh`}>
        {!hasSession ? <LoginGate /> : <AppShell>{children}</AppShell>}
      </body>
    </html>
  );
}

function LoginGate() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-slate-950 px-4">
      <div className="card w-full max-w-md">
        <h1 className="text-2xl font-bold text-emerald-400 mb-1">BlunderHub</h1>
        <p className="text-slate-400 text-sm mb-6">Club passcode required</p>
        <form
          action="/api/auth/login"
          method="POST"
          className="space-y-3"
        >
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Passcode</label>
            <input
              name="passcode"
              type="password"
              required
              className="input"
            />
          </div>
          <button className="btn-primary w-full">Enter Club</button>
        </form>
      </div>
    </div>
  );
}

const TABS = [
  { key: "arena", label: "Arena & Challenges", href: "/" },
  { key: "leaderboards", label: "Leaderboards", href: "/leaderboards" },
  { key: "team-hq", label: "Team HQ & Daily Wars", href: "/team-hq" },
  { key: "puzzle", label: "Daily Puzzle & Highlights", href: "/puzzle" },
  { key: "shop", label: "Shop & Profile", href: "/shop" },
] as const;

function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col h-svh">
      <nav className="border-b border-slate-800 bg-slate-950/80 backdrop-blur sticky top-0 z-40">
        <div className="flex items-center gap-6 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded bg-emerald-500 flex items-center justify-center text-white font-bold text-xs">B</div>
            <span className="font-bold text-xl tracking-tight">BlunderHub</span>
          </div>
          <div className="hidden md:flex gap-1">
            {TABS.map((tab) => (
              <a
                key={tab.key}
                href={tab.href}
                className={`nav-tab ${
                  typeof window !== "undefined" && window.location.pathname === tab.href
                    ? "nav-tab-active"
                    : "nav-tab-inactive"
                }`}
              >
                {tab.label}
              </a>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-3">
            <button className="btn-ghost text-xs">Logout</button>
          </div>
        </div>
      </nav>
      <main className="flex-1 overflow-y-auto p-4 sm:p-6">{children}</main>
    </div>
  );
}
