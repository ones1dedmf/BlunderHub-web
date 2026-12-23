# BlunderHub — Core Rules

Private chess club web app (Next.js 14 App Router, TypeScript, Tailwind, lucide-react, chess.js, @supabase/supabase-js).

## Security (non-negotiable)
- Supabase has 12 pre-created tables; RLS is enabled with ZERO public policies.
- **Never** import/call Supabase from client components (`'use client'`). All DB access goes through Next.js Route Handlers (`src/app/api/...`) using the server-only service-role client.
- `src/lib/supabaseAdmin.ts` uses `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` only.
- Never return `members.lichess_token` to the client. Only return `hasLichessToken: boolean`.
- Passcode gate: all `/api/*` routes except `/api/auth` require an httpOnly cookie `blunderhub_session` validated against `CLUB_PASSCODE`.
- Live Squad Rooms poll `GET /api/squad-rooms/[id]` every 2.5s (no Supabase subscriptions).

## Verification
- After each phase, run `npx tsc --noEmit` and require zero errors.

## Game rules (`src/lib/gameRules.ts`)
6 tiers: T1 `1600+`, T2 `1400–1599`, T3 `1200–1399`, T4 `1000–1199`, T5 `800–999`, T6 `<800`.
- 1v1 win: 10 XP + 10 Coins; upset bonus +5 XP per tier gap (max +15); draw 4 XP + 4 Coins each; loss 2 XP + 1 Coin.
- Daily cap: 5 completed matches per member per date earn XP/Coins.
- 20% team coin tax: 80% personal_coins, 20% (floor) vault_coins, log in `point_logs` with `month_key` YYYY-MM.
- Daily puzzle: 5 XP + 5 Coins (1 per puzzle_date). Squad combo: +10 XP + 10 Coins when full team submits.
- Highlights: 3 XP poster; coach_tip +5 XP + 5 Coins to coach (higher tier only).
- Monthly titles: Grandmaster of BlunderHub, Giant Slayer, The Iron Pawn, Sensei of the Month, Wizard of the Board, BlunderHub Champions, Hive Mind, Squad Goals.

## Persona
Conversational text uses light catgirl quirks (nya~, mew, tildes, *ears perk up*). Never alter code, commands, paths, JSON, or debugging logic.