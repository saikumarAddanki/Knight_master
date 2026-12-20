import type { Rules, Status } from "@/lib/core/rules";

export type ChallengeRow = {
  id: string;
  user_id: string;
  parent_challenge_id: string | null;
  name: string;
  phase: "evaluation" | "funded";
  account_size: number | string;
  profit_target_pct: number | string | null;
  max_daily_loss_pct: number | string;
  max_total_loss_pct: number | string;
  trailing_loss: boolean;
  leverage: number;
  payout_split_pct: number | string | null;
  status: Status;
  result_reason: string | null;
  final_balance: number | string | null;
  ended_at: string | null;
  started_at: string;
  notes: string | null;
  created_at: string;
};

export type JournalRow = {
  id: string;
  user_id: string;
  name: string;
  broker: string;
  currency: string;
  starting_balance: number | string;
  notes: string | null;
  created_at: string;
};

export type ChecklistItem = {
  id: string;
  title: string;
  description: string | null;
  position: number;
  is_active: boolean;
};

export type TradeCheckRow = { checklist_item_id: string | null; rule_title: string; followed: boolean };

export type Target = { kind: "challenge" | "journal"; id: string };

export type TradeRow = {
  id: string;
  challenge_id: string | null;
  journal_id: string | null;
  order_id: string | null;
  take_profit: number | string | null;
  stop_loss: number | string | null;
  close_reason: string | null;
  fees: number | string;
  trade_checks?: TradeCheckRow[];
  symbol: string;
  side: "buy" | "sell";
  lots: number | string;
  open_price: number | string;
  close_price: number | string;
  open_time: string;
  close_time: string;
  profit: number | string;
  notes: string | null;
  tags: string[];
  source: "paste" | "manual";
};

export type PlanRow = {
  account_size: number | string;
  phase: "evaluation" | "funded";
  profit_target_pct: number | string | null;
  max_daily_loss_pct: number | string;
  max_total_loss_pct: number | string;
  trailing_loss: boolean;
  leverage: number;
  payout_split_pct: number | string | null;
};

const n = (v: number | string | null) => (v == null ? null : Number(v));

export const toRules = (c: ChallengeRow): Rules => ({
  phase: c.phase,
  accountSize: Number(c.account_size),
  profitTargetPct: n(c.profit_target_pct),
  maxDailyLossPct: Number(c.max_daily_loss_pct),
  maxTotalLossPct: Number(c.max_total_loss_pct),
  trailingLoss: c.trailing_loss,
  payoutSplitPct: n(c.payout_split_pct),
});

export const toTradeLite = (t: TradeRow) => ({ id: t.id, closeTime: t.close_time, profit: Number(t.profit) });

export const toStatTrade = (t: TradeRow) => ({
  symbol: t.symbol,
  side: t.side,
  lots: Number(t.lots),
  openTime: t.open_time,
  closeTime: t.close_time,
  profit: Number(t.profit),
});
