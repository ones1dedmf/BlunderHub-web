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

export default function Puzzle() {
  const [puzzle, setPuzzle] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [moveSan, setMoveSan] = useState("");
  const [explanation, setExplanation] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetchJson("/api/daily-puzzle").then((data) => {
      if (!cancelled) {
        setPuzzle(data?.puzzle ?? null);
        setLoading(false);
        if (!data) setError("Failed to load daily puzzle");
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);
    const data = await fetchJson("/api/daily-puzzle", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ member_id: "demo-member", move_san: moveSan, explanation }),
    });
    setSubmitting(false);
    if (data?.error) {
      setMessage(data.error);
    } else {
      setMessage(`Puzzle submitted! ${data.xp} XP + ${data.coins} coins${data.squadCombo ? " + Squad Combo!" : ""}`);
    }
  };

  if (loading) return <div className="card py-8 text-center text-slate-400">Loading daily puzzle…</div>;
  if (error) return <div className="card py-8 text-center text-red-400">{error}</div>;
  if (!puzzle) return <div className="card py-8 text-center text-slate-400">No puzzle available today.</div>;

  return (
    <div className="space-y-6">
      <div className="card">
        <h1 className="text-2xl font-bold text-emerald-400 mb-1">Daily Puzzle</h1>
        <p className="text-slate-400 text-sm">Submit your move and explanation (1 per day, 5 XP + 5 Coins).</p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="card">
          <div className="text-slate-400 text-xs mb-2">{puzzle.id}</div>
          <PuzzleBoard fen={puzzle.fen} onMove={(san) => setMoveSan(san)} />
          <p className="text-sm text-slate-300 mt-3">{puzzle.move_san || "Find the best move"}</p>
        </div>

        <div className="card space-y-4">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Your move (SAN)</label>
              <input
                className="input"
                value={moveSan}
                onChange={(e) => setMoveSan(e.target.value)}
                placeholder="e.g. Nf3"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Explanation</label>
              <textarea
                className="input"
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                rows={3}
                placeholder="Why is this the best move?"
              />
            </div>
            <button className="btn-primary w-full" disabled={submitting || !moveSan || !explanation}>
              {submitting ? "Submitting…" : "Submit Puzzle"}
            </button>
          </form>
          {message && (
            <div className={`rounded-lg p-3 text-xs font-medium ${
              message.includes("error") || message.includes("Already")
                ? "bg-red-500/20 text-red-400 border border-red-500/30"
                : "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
            }`}>
              {message}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <h2 className="font-bold text-slate-100 mb-4">Squad Combo Tracker</h2>
        <p className="text-slate-400 text-sm mb-3">
          When every member of your team submits today's puzzle, each teammate earns an extra
          +10 XP + 10 Coins (activity_type: `squad_combo`).
        </p>
        <p className="text-slate-500 text-sm">Combo progress tracked server-side at submission.</p>
      </div>
    </div>
  );
}
