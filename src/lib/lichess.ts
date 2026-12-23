export interface LichessGame {
  id: string;
  status: string;
  winner: string | null;
  players: {
    white: { user: { id: string } | null };
    black: { user: { id: string } | null };
  };
}

export interface LichessChallenge {
  id: string;
  url: string;
}

const BASE = "https://lichess.org";

export async function lichessFetch(
  token: string,
  path: string,
  opts: RequestInit = {},
): Promise<Response> {
  return fetch(`${BASE}${path}`, {
    ...opts,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      ...opts.headers,
    },
  });
}

export interface LichessChallenge {
  id: string;
  url: string;
}

export async function lichessChallenge(
  token: string,
  opponentUsername: string,
  opts: { clockLimit?: number; clockIncrement?: number } = {},
): Promise<LichessChallenge> {
  const params = new URLSearchParams();
  if (opts.clockLimit !== undefined) params.set("clock.limit", String(opts.clockLimit));
  if (opts.clockIncrement !== undefined) params.set("clock.increment", String(opts.clockIncrement));
  const qs = params.toString() ? `?${params.toString()}` : "";
  const res = await lichessFetch(
    token,
    `/api/challenge/${encodeURIComponent(opponentUsername)}${qs}`,
    { method: "POST" },
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Lichess challenge failed (${res.status}): ${text}`);
  }
  return (await res.json()) as LichessChallenge;
}

export async function lichessGame(gameId: string): Promise<LichessGame> {
  const res = await fetch(`${BASE}/game/${encodeURIComponent(gameId)}?pgnInJson=true`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Lichess game fetch failed (${res.status}): ${text}`);
  }
  return (await res.json()) as LichessGame;
}

export function lichessGameUrl(gameId: string): string {
  return `${BASE}/${gameId}`;
}

export async function lichessDailyPuzzle(): Promise<any> {
  const res = await fetch(`${BASE}/api/puzzle/daily`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Lichess daily puzzle failed (${res.status}): ${text}`);
  }
  return res.json();
}
