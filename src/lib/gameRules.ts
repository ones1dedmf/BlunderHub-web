export type TierName =
  | "t1"
  | "t2"
  | "t3"
  | "t4"
  | "t5"
  | "t6";

export interface TierInfo {
  tier: TierName;
  label: string;
  min: number | null;
  max: number | null;
}

export const TIERS: TierInfo[] = [
  { tier: "t1", label: "Tier 1", min: 1600, max: null },
  { tier: "t2", label: "Tier 2", min: 1400, max: 1599 },
  { tier: "t3", label: "Tier 3", min: 1200, max: 1399 },
  { tier: "t4", label: "Tier 4", min: 1000, max: 1199 },
  { tier: "t5", label: "Tier 5", min: 800, max: 999 },
  { tier: "t6", label: "Tier 6", min: null, max: 799 },
];

export function getTier(rating: number): TierInfo {
  const t = TIERS.find((tier) => {
    if (tier.min !== null && rating < tier.min) return false;
    if (tier.max !== null && rating > tier.max) return false;
    return true;
  });
  if (!t) throw new Error(`No tier found for rating ${rating}`);
  return t;
}

export function tierNumber(tier: TierName): number {
  const order: Record<TierName, number> = { t1: 1, t2: 2, t3: 3, t4: 4, t5: 5, t6: 6 };
  return order[tier];
}

export function isTeamTierValid(teamTier: number, memberTier: TierName): boolean {
  const t = tierNumber(memberTier);
  return teamTier === 3 ? t <= 3 : t >= 4;
}

export const XP = {
  WIN_BASE: 10,
  COINS_WIN_BASE: 10,
  UPSET_PER_GAP: 5,
  UPSET_MAX_GAP: 3,
  DRAW_XP: 4,
  DRAW_COINS: 4,
  LOSS_XP: 2,
  LOSS_COINS: 1,
  PUZZLE_XP: 5,
  PUZZLE_COINS: 5,
  SQUAD_COMBO_XP: 10,
  SQUAD_COMBO_COINS: 10,
  HIGHLIGHT_XP: 3,
  COACH_TIP_XP: 5,
  COACH_TIP_COINS: 5,
  TEAM_WAR_WIN_XP: 25,
  TEAM_WAR_WIN_VAULT_COINS: 25,
  TEAM_WAR_PARTICIPANT_XP: 10,
  LIVE_SQUAD_WIN_XP: 20,
  LIVE_SQUAD_WIN_COINS: 15,
} as const;

export const DAILY_MATCH_CAP = 5;
export const TEAM_COIN_TAX = 0.2;

export function upsetBonusXP(winnerTier: TierName, loserTier: TierName): number {
  const gap = tierNumber(loserTier) - tierNumber(winnerTier);
  if (gap <= 0) return 0;
  return Math.min(gap * XP.UPSET_PER_GAP, XP.UPSET_MAX_GAP * XP.UPSET_PER_GAP);
}

export function splitCoins(coins: number, hasTeam: boolean) {
  const personal = hasTeam ? Math.floor(coins * (1 - TEAM_COIN_TAX)) : coins;
  const vault = hasTeam ? Math.floor(coins * TEAM_COIN_TAX) : 0;
  return { personal, vault };
}

export function monthKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 7);
}

export function lichessAuthUrl(state?: string): string {
  const params = new URLSearchParams();
  params.set("[]", "challenge:write");
  params.set("description", "BlunderHub");
  if (state) params.set("state", state);
  return `https://lichess.org/oauth?${params.toString()}`;
}

export function lichessChallengeUrl(opponentUsername: string): string {
  return `https://lichess.org/challenge/${opponentUsername}`;
}

export function lichessGameUrl(gameId: string): string {
  return `https://lichess.org/${gameId}`;
}

export function lichessGameJsonUrl(gameId: string): string {
  return `https://lichess.org/game/${gameId}?pgnInJson=true`;
}

export const FINISHED_STATUSES = new Set([
  "mate",
  "resign",
  "stalemate",
  "timeout",
  "draw",
  "outoftime",
]);

export function isFinishedStatus(status: string): boolean {
  return FINISHED_STATUSES.has(status);
}
