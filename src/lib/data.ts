import type { SupabaseClient } from "@supabase/supabase-js";
import { evaluate } from "@/lib/core/rules";
import { toRules, toTradeLite, type ChallengeRow, type TradeRow } from "@/lib/types";

/** Supabase returns at most 1000 rows per request; this walks every page. Order the query by a stable key. */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const size = 1000;
  const out: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if ((data?.length ?? 0) < size) break;
  }
  return out;
}

/**
 * Re-evaluates a challenge against its trades and persists the outcome.
 * A challenge that has ended is final (RLS also blocks adding/removing trades).
 */
export async function syncChallengeStatus(supabase: SupabaseClient, challengeId: string) {
  const { data: c, error } = await supabase.from("challenges").select("*").eq("id", challengeId).single<ChallengeRow>();
  if (error || !c) throw new Error(error?.message ?? "Challenge not found");
  const trades = await fetchAll<{ id: string; close_time: string; profit: number }>((from, to) =>
    supabase.from("trades").select("id, close_time, profit").eq("challenge_id", challengeId).order("id").range(from, to),
  );

  const ev = evaluate(
    toRules(c),
    trades.map((t) => toTradeLite(t as unknown as TradeRow)),
  );

  const patch = {
    status: ev.status,
    result_reason: ev.reason,
    ended_at: ev.endedAt,
    final_balance: ev.status === "active" ? null : ev.balance,
  };
  if (c.status !== patch.status || c.result_reason !== patch.result_reason || c.ended_at !== patch.ended_at) {
    const { error: uErr } = await supabase.from("challenges").update(patch).eq("id", challengeId);
    if (uErr) throw new Error(uErr.message);
  }
  return ev;
}
