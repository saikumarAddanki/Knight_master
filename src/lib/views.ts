import type { SupabaseClient } from "@supabase/supabase-js";
import type { TradeView, RuleView } from "@/components/TradesTable";
import type { ChecklistItem, TradeRow } from "@/lib/types";

/** Select string that returns each trade with its ticked rules embedded. */
export const TRADE_SELECT = "*, trade_checks(checklist_item_id, rule_title, followed)";

export function toTradeView(t: TradeRow, ignored = false): TradeView {
  return {
    id: t.id, symbol: t.symbol, side: t.side, lots: Number(t.lots),
    openPrice: Number(t.open_price), closePrice: Number(t.close_price),
    openTime: t.open_time, closeTime: t.close_time, profit: Number(t.profit),
    notes: t.notes, tags: t.tags ?? [], ignored,
    takeProfit: t.take_profit == null ? null : Number(t.take_profit),
    stopLoss: t.stop_loss == null ? null : Number(t.stop_loss),
    closeReason: t.close_reason,
    checks: (t.trade_checks ?? []).map((c) => ({ itemId: c.checklist_item_id, title: c.rule_title, followed: c.followed })),
  };
}

export async function loadRules(supabase: SupabaseClient): Promise<{ all: ChecklistItem[]; active: RuleView[] }> {
  const { data } = await supabase.from("checklist_items").select("*").order("position").order("created_at");
  const all = (data ?? []) as ChecklistItem[];
  return { all, active: all.filter((r) => r.is_active).map((r) => ({ id: r.id, title: r.title, description: r.description })) };
}
