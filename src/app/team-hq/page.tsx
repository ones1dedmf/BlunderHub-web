"use client";

import { useEffect, useState } from "react";
import PuzzleBoard from "@/components/PuzzleBoard";

async function fetchJson(path: string, opts?: RequestInit): Promise<any> {
  const res = await fetch(`${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}${path}`, {
    cache: "no-store",
    headers: { Accept: "application/json", ...opts?.headers },
  });
  if (!res.ok) return null;
  return res.json();
}

export default function TeamHQ() {
  const [wars, setWars] = useState<any[]>([]);
  const [war, setWar] = useState<any>(null);
  const [seats, setSeats] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [voteSan, setVoteSan] = useState("");
  const [voteComment, setVoteComment] = useState("");
  const [memberId, setMemberId] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    fetchJson("/api/daily-team-wars").then((d) => {
      setWars(d?.wars ?? []);
      setLoading(false);
    });
  }, []);

  const loadWar = (id: string) => {
    fetchJson(`/api/daily-team-wars/${id}`).then((d) => {
      setWar(d?.war ?? null);
    });
    fetchJson(`/api/squad-rooms/${id}`).then((d) => {
      setSeats(d?.seats ?? []);
    });
  };

  const handleVote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!war?.id || !memberId || !voteSan) return;
    const data = await fetchJson(`/api/daily-team-wars/${war.id}/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ member_id: memberId, san: voteSan, comment: voteComment }),
    });
    if (data?.error) {
      setMessage(data.error);
    } else {
      setMessage("Vote cast");
      setVoteSan("");
      loadWar(war.id);
    }
  };

  const handleResolve = async () => {
    if (!war?.id) return;
    const data = await fetchJson(`/api/daily-team-wars/${war.id}/resolve`, {
      method: "POST",
    });
    if (data?.error) {
      setMessage(data.error);
    } else {
      setMessage(`Resolved: ${data.san} ${data.result ? `(${data.result})` : ""}`);
      loadWar(war.id);
    }
  };

  return (
    <div className="space-y-6">
      <div className="card">
        <h1 className="text-2xl font-bold text-emerald-400 mb-1">Team HQ & Daily Wars</h1>
        <p className="text-slate-400 text-sm">Create teams, join async Vote Chess wars.</p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="card space-y-4">
          <h2 className="font-bold text-slate-100 mb-2">Active Wars</h2>
          {loading ? (
            <p className="text-slate-400 text-sm">Loading…</p>
          ) : wars.length === 0 ? (
            <p className="text-slate-500 text-sm">No active wars.</p>
          ) : (
            <ul className="divide-y divide-slate-800 space-y-3">
              {wars.map((w) => (
                <li key={w.id} className="flex items-center gap-3 cursor-pointer hover:bg-slate-800 p-2 rounded" onClick={() => loadWar(w.id)}>
                  <span className="text-sm text-slate-100">Team {w.team_a_id} vs {w.team_b_id}</span>
                  <span className="ml-auto text-xs text-emerald-400">{w.status}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card space-y-4">
          <h2 className="font-bold text-slate-100 mb-2">Vote Chess Board</h2>
          {war ? (
            <>
              <PuzzleBoard fen={war.current_fen} />
              <p className="text-sm text-slate-300">Turn: {war.turn_color === "w" ? "White" : "Black"} • PGN: {war.pgn}</p>
              <form onSubmit={handleVote} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Your Member ID</label>
                  <input className="input" value={memberId} onChange={(e) => setMemberId(e.target.value)} placeholder="member id" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Move (SAN)</label>
                  <input className="input" value={voteSan} onChange={(e) => setVoteSan(e.target.value)} placeholder="e.g. Nf3" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Comment (optional)</label>
                  <input className="input" value={voteComment} onChange={(e) => setVoteComment(e.target.value)} />
                </div>
                <button className="btn-primary w-full" disabled={!memberId || !voteSan}>
                  Cast Vote
                </button>
              </form>
              <button
                onClick={handleResolve}
                className="btn-secondary w-full"
              >
                Resolve Turn / Check Deadline
              </button>
              {message && <p className="text-xs text-emerald-400">{message}</p>}
            </>
          ) : (
            <p className="text-slate-500 text-sm">Select a war to view the board.</p>
          )}
        </div>
      </div>

      <div className="card">
        <h2 className="font-bold text-slate-100 mb-4">Live Squad Room</h2>
        <p className="text-slate-400 text-sm">2-minute ready countdown → auto-pair via Lichess challenges (Phase 4).</p>
        <form className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Squad size</label>
            <select className="input" defaultValue="2">
              <option value="2">2v2</option>
              <option value="3">3v3</option>
              <option value="4">4v4</option>
            </select>
          </div>
          <button className="btn-secondary w-full">Create Room</button>
        </form>
      </div>
    </div>
  );
}
