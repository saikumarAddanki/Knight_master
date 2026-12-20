# Knight Challenge

Prop-firm style challenge tracker for your Exness trades. Pick an account size, add trades by pasting rows from Exness,
and the app tells you whether the challenge is **passed** or **failed**. Every finished challenge goes into your history.

Stack: Next.js (App Router) · TypeScript · Tailwind · Supabase (Auth + Postgres + Row Level Security).

## Setup

1. Create a Supabase project.
2. Supabase → **SQL Editor** → paste `supabase/migrations/0001_init.sql` → **Run**, then do the same with `0002_journal_checklist.sql` (run each file once, in order).
3. Supabase → **Project Settings → API**: copy the Project URL and the anon/publishable key.
4. `cp .env.example .env.local` and fill in both values.
5. (Optional) Auth → Email Templates → *Confirm signup* link: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`.
   For quick local testing you can turn off "Confirm email" under Auth → Providers → Email.
6. `npm install && npm run dev` → http://localhost:3000

`npm test` runs the unit tests for the parser and the rules engine.

## Two ways to use it

- **Challenges** — prop-firm style: pick a size, add trades, get PASSED / FAILED and a history.
- **Journals** — a normal broker account: log trades, see profit factor, win rate and a red/green P/L calendar.
- **Rules checklist** (`/rules`) — create, edit, reorder, pause and delete your own trading rules. Open **Details** on any trade
  (journal or challenge) and tick the rules you followed. The app then shows your P/L when you follow all rules vs when you break one.
- **Calendar** (`/calendar`) — all accounts combined; green = profit day, red = loss day, weekly totals, click a day for its trades.

## How a challenge is judged (`src/lib/core/rules.ts`)

- Trades are processed in **close-time order**; the first event wins and later trades are ignored.
- **Profit target** (evaluation): balance ≥ account size × (1 + target %) → **PASSED**.
- **Max daily loss**: net closed P/L of one calendar day (as shown in Exness) is measured against the *initial* account size.
  Breach only when the loss **exceeds** the limit (exactly 3% is still allowed).
- **Max total loss**: static floor = size − limit; **trailing** floor = highest balance − limit. Breach only when balance falls below it.
- Funded accounts have no target; payout shown = positive profit × payout split.
- Only closed trades are counted (no floating P/L).
- Defaults (editable per challenge) come from the `account_plans` table: $5K/$10K/$25K/$50K/$100K, 6% / 3% / 5%, 1:50, funded 5% trailing and 80% payout.

## Exness paste format (`src/lib/core/parser.ts`)

`BTC Buy 1 46,429.92 46,404.81 46,511.78 46,404.81 56026974 Dec 20, 3:35:20 PM Dec 20, 3:37:28 PM 0 Stop Loss -25.11`

Read as: symbol, side, lots, **open price**, **close price**, take-profit / stop-loss (optional), order id (optional),
open time, close time, commission/swap (optional), close reason (optional), profit. The older short form
`XAU/USD Buy 0.01 4,564.508 4,564.604 4,569.617 4,564.634 May 25, 3:11:15 PM May 25, 3:15:28 PM +0.10` also works.
Several rows (separate lines or one blob) can be pasted at once; duplicates are skipped. If your terminal orders columns differently, only `parseTrades` needs changing.

## Database (`supabase/migrations/0001_init.sql`)

`profiles` · `account_plans` (reference rules) · `challenges` (rule snapshot + result) · `journals` · `trades` (belongs to exactly one challenge OR journal) ·
`checklist_items` (your rules) · `trade_checks` (rule ticked per trade, with a title snapshot so deleting a rule keeps history),
plus views `challenge_overview`, `journal_overview` and `user_challenge_stats`.
Row Level Security isolates every user; trades can only be added/removed while a challenge is active; check constraints guard rule values,
lots, and times; `(challenge_id, dedupe_key)` is unique so re-pasting never duplicates.
