import { getTier } from "@/lib/gameRules";

async function fetchJson(path: string): Promise<any> {
  const res = await fetch(`${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}${path}`, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return null;
  return res.json();
}

export default async function Home() {
  const [membersRes, matchesRes] = await Promise.all([
    fetchJson("/api/members"),
    fetchJson("/api/matches"),
  ]);
  const members: any[] = membersRes?.members ?? [];
  const matches: any[] = matchesRes?.matches ?? [];

  return (
    <div className="space-y-6">
      <div className="card">
        <h1 className="text-2xl font-bold text-emerald-400 mb-1">Arena & Challenges</h1>
        <p className="text-slate-400 text-sm">Launch 1v1 club challenges and verify results.</p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="card">
          <h2 className="font-bold text-slate-100 mb-4">Quick 1v1 Challenge</h2>
          <form action="/api/matches" method="POST" className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Challenger</label>
              <select name="challenger_id" className="input">
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.username}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Opponent</label>
              <select name="opponent_id" className="input">
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.username}
                  </option>
                ))}
              </select>
            </div>
            <button className="btn-primary w-full">Challenge Member</button>
          </form>
        </div>

        <div className="card">
          <h2 className="font-bold text-slate-100 mb-4">Pending & Active Matches</h2>
          {matches.length === 0 ? (
            <p className="text-slate-500 text-sm">No matches yet.</p>
          ) : (
            <ul className="divide-y divide-slate-800">
              {matches.map((m: any) => {
                const challenger = members.find((x) => x.id === m.challenger_id);
                const opponent = members.find((x) => x.id === m.opponent_id);
                return (
                  <li key={m.id} className="py-3">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-medium text-slate-100">
                        {challenger?.username} vs {opponent?.username}
                      </span>
                      <span className={`text-xs font-medium px-2 py-0.5 rounded ${
                        m.status === "verified"
                          ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                          : "bg-slate-800 text-slate-400 border border-slate-700"
                      }`}>
                        {m.status}
                      </span>
                    </div>
                    {m.lichess_game_id ? (
                      <a
                        href={`https://lichess.org/${m.lichess_game_id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-emerald-400 hover:underline"
                      >
                        Open Lichess game
                      </a>
                    ) : (
                      <p className="text-xs text-slate-500">No Lichess game linked</p>
                    )}
                    <form
                      action={`/api/matches/${m.id}/verify`}
                      method="POST"
                      className="mt-3 flex gap-2"
                    >
                      <input name="match_id" value={m.id} hidden />
                      <input name="claimer_id" value={m.challenger_id} hidden />
                      <button
                        disabled={m.status === "verified"}
                        className={`btn ${m.status === "verified" ? "btn-secondary" : "btn-primary"} text-xs flex-1`}
                      >
                        {m.status === "verified" ? "Verified" : "Verify Result"}
                      </button>
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="card">
        <h2 className="font-bold text-slate-100 mb-4">Live Squad Room</h2>
        <p className="text-slate-500 text-sm mb-3">Create a 20-minute live squad room (2v2, 3v3, 4v4).</p>
        <form className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Squad size</label>
            <select className="input" defaultValue="2">
              <option value="2">2v2</option>
              <option value="3">3v3</option>
              <option value="4">4v4</option>
            </select>
          </div>
          <button className="btn-secondary w-full disabled:opacity-50 disabled:pointer-events-none" disabled>
            Create Room (Phase 4)
          </button>
        </form>
      </div>
    </div>
  );
}
