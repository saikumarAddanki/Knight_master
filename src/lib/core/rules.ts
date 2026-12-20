/**
 * Challenge rules engine. Pure functions, no I/O.
 *
 * Conventions (documented in the UI as well):
 *  - Trades are processed in close-time order; the FIRST event wins (breach or target).
 *    Trades after that event are ignored.
 *  - Daily loss: net closed P/L of one calendar day (close date as shown in Exness),
 *    measured against the INITIAL account size. Breach only when the loss EXCEEDS the limit.
 *  - Max total loss: static = initial size − limit; trailing = highest balance − limit.
 *    Breach only when balance falls BELOW that floor.
 *  - Profit target (evaluation only): balance ≥ size × (1 + target%) → passed.
 */

export type Rules = {
  phase: "evaluation" | "funded";
  accountSize: number;
  profitTargetPct: number | null;
  maxDailyLossPct: number;
  maxTotalLossPct: number;
  trailingLoss: boolean;
  payoutSplitPct: number | null;
};

export type TradeLite = { id?: string; closeTime: string; profit: number };

export type Status = "active" | "passed" | "failed";

export type EquityPoint = { time: string | null; balance: number; tradeId?: string };

export type Evaluation = {
  status: Status;
  reason: string | null;
  endedAt: string | null;
  endTradeId: string | null;
  balance: number;
  netProfit: number;
  highWaterMark: number;
  lossFloor: number;
  profitTargetAmount: number | null;
  targetProgressPct: number | null; // 0..100+ of the profit target reached
  dailyLossLimit: number;
  totalLossLimit: number;
  worstDay: { date: string; loss: number } | null;
  latestDay: { date: string; pnl: number } | null;
  dailyPnl: { date: string; pnl: number }[];
  bufferToFloor: number; // balance − lossFloor
  tradesCounted: number;
  tradesIgnored: number;
  payout: number | null; // funded only: positive profit × split
  equity: EquityPoint[];
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const money = (n: number) => `$${r2(Math.abs(n)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function evaluate(rules: Rules, trades: TradeLite[]): Evaluation {
  const size = rules.accountSize;
  const dailyLimit = r2((size * rules.maxDailyLossPct) / 100);
  const totalLimit = r2((size * rules.maxTotalLossPct) / 100);
  const targetAmount =
    rules.phase === "evaluation" && rules.profitTargetPct != null ? r2((size * rules.profitTargetPct) / 100) : null;

  const ordered = trades
    .map((t, i) => ({ t, i }))
    .sort((a, b) => (a.t.closeTime < b.t.closeTime ? -1 : a.t.closeTime > b.t.closeTime ? 1 : a.i - b.i))
    .map((x) => x.t);

  let balance = size;
  let hwm = size;
  let status: Status = "active";
  let reason: string | null = null;
  let endedAt: string | null = null;
  let endTradeId: string | null = null;
  let counted = 0;
  const equity: EquityPoint[] = [{ time: null, balance }];
  const dayMap = new Map<string, number>();

  for (const t of ordered) {
    if (status !== "active") break;
    counted++;
    balance = r2(balance + t.profit);
    const day = t.closeTime.slice(0, 10);
    const dayPnl = r2((dayMap.get(day) ?? 0) + t.profit);
    dayMap.set(day, dayPnl);
    equity.push({ time: t.closeTime, balance, tradeId: t.id });

    const floor = rules.trailingLoss ? hwm - totalLimit : size - totalLimit;
    const totalBreach = balance < floor - 1e-9;
    const dailyBreach = -dayPnl > dailyLimit + 1e-9;

    if (totalBreach || dailyBreach) {
      status = "failed";
      endedAt = t.closeTime;
      endTradeId = t.id ?? null;
      reason = totalBreach
        ? `Max total loss breached${rules.trailingLoss ? " (trailing)" : ""}: balance ${money(balance)} fell below the ${money(floor)} floor.`
        : `Max daily loss breached on ${day}: lost ${money(dayPnl)} vs the ${money(dailyLimit)} limit.`;
    } else if (targetAmount != null && balance - size >= targetAmount - 1e-9) {
      status = "passed";
      endedAt = t.closeTime;
      endTradeId = t.id ?? null;
      reason = `Profit target reached: +${money(balance - size)} (target ${money(targetAmount)}).`;
    }
    hwm = Math.max(hwm, balance);
  }

  const lossFloor = rules.trailingLoss ? hwm - totalLimit : size - totalLimit;
  const dailyPnl = [...dayMap.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, pnl]) => ({ date, pnl }));
  const worst = dailyPnl.reduce<{ date: string; loss: number } | null>(
    (w, d) => (d.pnl < 0 && (!w || -d.pnl > w.loss) ? { date: d.date, loss: -d.pnl } : w),
    null,
  );
  const net = r2(balance - size);

  return {
    status,
    reason,
    endedAt,
    endTradeId,
    balance,
    netProfit: net,
    highWaterMark: hwm,
    lossFloor: r2(lossFloor),
    profitTargetAmount: targetAmount,
    targetProgressPct: targetAmount ? Math.max(0, (net / targetAmount) * 100) : null,
    dailyLossLimit: dailyLimit,
    totalLossLimit: totalLimit,
    worstDay: worst,
    latestDay: dailyPnl.length ? dailyPnl[dailyPnl.length - 1] : null,
    dailyPnl,
    bufferToFloor: r2(balance - lossFloor),
    tradesCounted: counted,
    tradesIgnored: ordered.length - counted,
    payout: rules.phase === "funded" && rules.payoutSplitPct != null ? r2(Math.max(0, net) * (rules.payoutSplitPct / 100)) : null,
    equity,
  };
}
