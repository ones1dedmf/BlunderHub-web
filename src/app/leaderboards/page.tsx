import Link from "next/link";

async function fetchJson(path: string): Promise<any> {
  const res = await fetch(`${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}${path}`, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return null;
  return res.json();
}

export default async function Leaderboards() {
  const data = await fetchJson("/api/leaderboards");
  const members: any[] = data?.members ?? [];
  const teams: any[] = data?.teams ?? [];

  return (
    <div className="space-y-6">
      <div className="card">
        <h1 className="text-2xl font-bold text-emerald-400 mb-1">Leaderboards & Hall of Fame</h1>
        <p className="text-slate-400 text-sm">Individual & team season_xp standings with active titles.</p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="card">
          <h2 className="font-bold text-slate-100 mb-2">Individual Standings</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-slate-500 border-b border-slate-800">
                <th className="text-left pb-2">#</th>
                <th className="text-left pb-2">Member</th>
                <th className="text-right pb-2">XP</th>
                <th className="text-right pb-2">Coins</th>
              </tr>
            </thead>
            <tbody>
              {members.slice(0, 10).map((m, i) => (
                <tr key={m.id} className="border-b border-slate-900/50">
                  <td className="py-2 text-slate-400">{i + 1}</td>
                  <td className="py-2 text-slate-100 font-medium">{m.username}</td>
                  <td className="py-2 text-right text-emerald-400">{m.season_xp ?? 0}</td>
                  <td className="py-2 text-right text-amber-400">{m.personal_coins ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card">
          <h2 className="font-bold text-slate-100 mb-2">Team Standings</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-slate-500 border-b border-slate-800">
                <th className="text-left pb-2">#</th>
                <th className="text-left pb-2">Team</th>
                <th className="text-right pb-2">XP</th>
                <th className="text-right pb-2">Vault</th>
              </tr>
            </thead>
            <tbody>
              {teams.slice(0, 10).map((t, i) => (
                <tr key={t.id} className="border-b border-slate-900/50">
                  <td className="py-2 text-slate-400">{i + 1}</td>
                  <td className="py-2 text-slate-100 font-medium">{t.name}</td>
                  <td className="py-2 text-right text-emerald-400">{t.season_xp ?? 0}</td>
                  <td className="py-2 text-right text-amber-400">{t.vault_coins ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h2 className="font-bold text-slate-100 mb-4">Past Monthly Titles</h2>
        <p className="text-slate-500 text-sm">Archive populated after the first season reset.</p>
      </div>
    </div>
  );
}
