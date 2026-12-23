"use client";

import { useEffect, useState } from "react";

async function fetchJson(path: string, opts?: RequestInit): Promise<any> {
  const res = await fetch(`${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}${path}`, {
    cache: "no-store",
    headers: { Accept: "application/json", ...opts?.headers },
  });
  if (!res.ok) return null;
  return res.json();
}

export default function SquadRoom({ searchParams }: { searchParams: { [key: string]: string } }) {
  const roomId = searchParams.id;
  const [room, setRoom] = useState<any>(null);
  const [seats, setSeats] = useState<any[]>([]);
  const [pairs, setPairs] = useState<any[]>([]);
  const [mySide, setMySide] = useState<"A" | "B" | null>(null);
  const [mySeat, setMySeat] = useState<number | null>(null);
  const [memberId, setMemberId] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pollTimer, setPollTimer] = useState<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!roomId) return;
    const poll = async () => {
      const d = await fetchJson(`/api/squad-rooms/${roomId}`);
      if (d?.room) setRoom(d.room);
      if (d?.seats) setSeats(d.seats);
    };
    poll();
    setPollTimer(setInterval(poll, 2500));
    return () => {
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [roomId, pollTimer]);

  const timeLeft = () => {
    if (!room?.expires_at) return 0;
    return Math.max(0, Math.ceil((new Date(room.expires_at).getTime() - Date.now()) / 1000));
  };

  const handleJoin = async (side: "A" | "B", seatIndex: number) => {
    if (!memberId || !roomId) return;
    const data = await fetchJson(`/api/squad-rooms/${roomId}/seat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ member_id: memberId, side, seat_index: seatIndex, invite_status: "accepted", is_ready: true }),
    });
    if (data?.error) {
      setMessage(data.error);
    } else {
      setMySide(side);
      setMySeat(seatIndex);
      setMessage("Joined & ready");
    }
  };

  const handlePair = async () => {
    if (!roomId) return;
    const data = await fetchJson(`/api/squad-rooms/${roomId}/pair`, { method: "POST" });
    if (data?.error) {
      setMessage(data.error);
    } else {
      setPairs(data.pairs ?? []);
      setMessage("Paired & boards created");
    }
  };

  const handleVerify = async () => {
    if (!roomId) return;
    const data = await fetchJson(`/api/squad-rooms/${roomId}/verify`, { method: "POST" });
    if (data?.error) {
      setMessage(data.error);
    } else {
      setMessage(`Room completed! ${data.winner_side} side won (${data.wins_a}-${data.wins_b}, ${data.draws} draws). ${data.xp_per_member} XP + ${data.coins_per_member} coins each.`);
      const d2 = await fetchJson(`/api/squad-rooms/${roomId}`);
      if (d2?.seats) setSeats(d2.seats);
    }
  };

  if (!roomId) {
    return <div className="card p-6">Use /squad-room?id={roomId} to view a room.</div>;
  }

  return (
    <div className="space-y-6">
      <div className="card">
        <h1 className="text-2xl font-bold text-emerald-400 mb-1">Live Squad Room</h1>
        <p className="text-slate-400 text-sm">Room: {roomId}</p>
      </div>

      {room ? (
        <div className="grid md:grid-cols-2 gap-6">
          <div className="card space-y-4">
            <h2 className="font-bold text-slate-100 mb-2">Room Status</h2>
            <p className="text-sm">
              Status:{" "}
              <span className={`font-medium ${room.status === "forming" ? "text-emerald-400" : "text-slate-400"}`}>
                {room.status}
              </span>
            </p>
            <p className="text-sm">Squad size: {room.squad_size}v{room.squad_size}</p>
            <p className="text-sm">Expires in: <span className="font-mono font-bold text-emerald-400">{timeLeft()}s</span></p>
            {room.status === "forming" && timeLeft() <= 0 && (
              <p className="text-xs text-red-400">Room disbanded (expired).</p>
            )}
            <div className="space-y-2">
              <input
                className="input"
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                placeholder="Your member ID"
              />
              <div className="grid grid-cols-2 gap-2">
                {[1, 2, 3, 4].slice(0, Number(room.squad_size)).map((i) => (
                  <button
                    key={`A${i}`}
                    onClick={() => handleJoin("A", i)}
                    disabled={room.status !== "forming" || timeLeft() <= 0}
                    className="btn btn-secondary text-xs"
                  >
                    Side A Seat {i}
                  </button>
                ))}
                {[1, 2, 3, 4].slice(0, Number(room.squad_size)).map((i) => (
                  <button
                    key={`B${i}`}
                    onClick={() => handleJoin("B", i)}
                    disabled={room.status !== "forming" || timeLeft() <= 0}
                    className="btn btn-secondary text-xs"
                  >
                    Side B Seat {i}
                  </button>
                ))}
              </div>
              {room.status === "ready" && (
                <button
                  onClick={handlePair}
                  disabled={!memberId}
                  className="btn-primary w-full text-xs mt-2"
                >
                  Auto-Pair & Create Boards
                </button>
              )}
              {room.status === "in_progress" && (
                <button onClick={handleVerify} className="btn-secondary w-full text-xs mt-2">
                  Verify Board Results
                </button>
              )}
            </div>
          </div>

          <div className="card space-y-2">
            <h2 className="font-bold text-slate-100 mb-2">Seats & Boards</h2>
            {seats.length === 0 ? (
              <p className="text-slate-500 text-sm">No seats yet.</p>
            ) : (
              <div className="space-y-2">
                {seats.map((s) => (
                  <div key={s.id} className="p-3 rounded bg-slate-800 border border-slate-700">
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-slate-100">Seat {s.seat_index}</span>
                      <span className={`text-xs px-1.5 py-0.5 rounded ${s.is_ready ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" : "bg-slate-700 text-slate-400 border border-slate-600"}`}>
                        {s.invite_status === "accepted" && s.is_ready ? "Ready" : s.invite_status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 mb-1">Member {s.member_id}</div>
                    {s.lichess_game_id && (
                      <div className="text-xs mb-1">
                        <span className="font-medium">Board:</span>{" "}
                        <a
                          href={`https://lichess.org/${s.lichess_game_id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-emerald-400 hover:underline"
                        >
                          lichess.org/{s.lichess_game_id}
                        </a>
                      </div>
                    )}
                    {s.board_result && (
                      <div className={`text-xs font-bold px-1.5 py-0.5 rounded ${s.board_result === "draw" ? "bg-amber-500/20 text-amber-400" : s.board_result === (mySide === "A" ? "A" : "B") ? "bg-emerald-500/20 text-emerald-400" : "bg-red-500/20 text-red-400"}`}>
                        Result: {s.board_result}
                      </div>
                    )}
                    {!s.lichess_game_id && (
                      <p className="text-xs text-slate-500">No board yet</p>
                    )}
                  </div>
                ))}
              </div>
            )}
            {mySide && mySeat != null && (
              <p className="text-xs text-emerald-400 mt-2">You are Side {mySide} Seat {mySeat}</p>
            )}
            {message && <p className="text-xs text-emerald-400">{message}</p>}
          </div>
        </div>
      ) : (
        <div className="card p-6 text-center text-slate-400">Room not found.</div>
      )}
    </div>
  );
}
