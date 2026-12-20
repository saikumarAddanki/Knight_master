export type StatTrade = {
  symbol: string;
  side: "buy" | "sell";
  lots: number;
  openTime: string;
  closeTime: string;
  profit: number;
};

export type Stats = {
  count: number;
  wins: number;
  losses: number;
  winRate: number | null;
  netProfit: number;
  grossProfit: number;
  grossLoss: number;
  profitFactor: number | null;
  avgWin: number | null;
  avgLoss: number | null;
  expectancy: number | null;
  best: number | null;
  worst: number | null;
  maxConsecWins: number;
  maxConsecLosses: number;
  avgHoldMinutes: number | null;
  totalLots: number;
  bySymbol: { key: string; count: number; net: number; winRate: number }[];
  bySide: { key: string; count: number; net: number; winRate: number }[];
  byWeekday: { key: string; count: number; net: number; winRate: number }[];
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function group(trades: StatTrade[], keyOf: (t: StatTrade) => string) {
  const m = new Map<string, { count: number; net: number; wins: number }>();
  for (const t of trades) {
    const k = keyOf(t);
    const g = m.get(k) ?? { count: 0, net: 0, wins: 0 };
    g.count++;
    g.net += t.profit;
    if (t.profit > 0) g.wins++;
    m.set(k, g);
  }
  return [...m.entries()].map(([key, g]) => ({ key, count: g.count, net: r2(g.net), winRate: (g.wins / g.count) * 100 }));
}

export function computeStats(trades: StatTrade[]): Stats {
  const sorted = [...trades].sort((a, b) => (a.closeTime < b.closeTime ? -1 : 1));
  const wins = sorted.filter((t) => t.profit > 0);
  const losses = sorted.filter((t) => t.profit < 0);
  const grossProfit = r2(wins.reduce((s, t) => s + t.profit, 0));
  const grossLoss = r2(Math.abs(losses.reduce((s, t) => s + t.profit, 0)));
  const n = sorted.length;

  let cw = 0, cl = 0, maxW = 0, maxL = 0;
  for (const t of sorted) {
    if (t.profit > 0) { cw++; cl = 0; } else if (t.profit < 0) { cl++; cw = 0; } else { cw = 0; cl = 0; }
    maxW = Math.max(maxW, cw);
    maxL = Math.max(maxL, cl);
  }
  const hold = sorted.map((t) => (Date.parse(t.closeTime) - Date.parse(t.openTime)) / 60000);

  return {
    count: n,
    wins: wins.length,
    losses: losses.length,
    winRate: n ? (wins.length / n) * 100 : null,
    netProfit: r2(grossProfit - grossLoss),
    grossProfit,
    grossLoss,
    profitFactor: grossLoss > 0 ? r2(grossProfit / grossLoss) : null,
    avgWin: wins.length ? r2(grossProfit / wins.length) : null,
    avgLoss: losses.length ? r2(grossLoss / losses.length) : null,
    expectancy: n ? r2((grossProfit - grossLoss) / n) : null,
    best: n ? Math.max(...sorted.map((t) => t.profit)) : null,
    worst: n ? Math.min(...sorted.map((t) => t.profit)) : null,
    maxConsecWins: maxW,
    maxConsecLosses: maxL,
    avgHoldMinutes: n ? r2(hold.reduce((a, b) => a + b, 0) / n) : null,
    totalLots: r2(sorted.reduce((s, t) => s + t.lots, 0)),
    bySymbol: group(sorted, (t) => t.symbol).sort((a, b) => b.net - a.net),
    bySide: group(sorted, (t) => t.side),
    byWeekday: group(sorted, (t) => WEEKDAYS[new Date(t.closeTime).getUTCDay()]),
  };
}

/** Running balance after each closed trade, for the equity curve. */
export function equityCurve(startBalance: number, trades: { closeTime: string; profit: number }[]) {
  const sorted = [...trades].sort((a, b) => (a.closeTime < b.closeTime ? -1 : a.closeTime > b.closeTime ? 1 : 0));
  let bal = startBalance;
  const pts: { time: string | null; balance: number }[] = [{ time: null, balance: bal }];
  for (const t of sorted) {
    bal = r2(bal + t.profit);
    pts.push({ time: t.closeTime, balance: bal });
  }
  return pts;
}
