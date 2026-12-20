/** Pure helpers for the P/L calendar. Days are the close date exactly as shown in Exness (UTC wall-clock). */

export type CalTrade = { closeTime: string; profit: number };

export type DayAgg = { date: string; pnl: number; count: number; wins: number; losses: number };

export type Cell = { date: string; day: number; inMonth: boolean; agg: DayAgg | null };
export type Week = { cells: Cell[]; pnl: number; count: number };
export type MonthView = {
  weeks: Week[];
  total: number;
  count: number;
  tradeDays: number;
  winDays: number;
  lossDays: number;
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const iso = (d: Date) => d.toISOString().slice(0, 10);

export function aggregateDays(trades: CalTrade[]): Map<string, DayAgg> {
  const map = new Map<string, DayAgg>();
  for (const t of trades) {
    const date = t.closeTime.slice(0, 10);
    const a = map.get(date) ?? { date, pnl: 0, count: 0, wins: 0, losses: 0 };
    a.pnl = r2(a.pnl + t.profit);
    a.count++;
    if (t.profit > 0) a.wins++;
    else if (t.profit < 0) a.losses++;
    map.set(date, a);
  }
  return map;
}

/** Monday-first month grid. `month0` is 0-based. */
export function buildMonth(year: number, month0: number, days: Map<string, DayAgg>): MonthView {
  const first = new Date(Date.UTC(year, month0, 1));
  const lead = (first.getUTCDay() + 6) % 7; // Mon=0 … Sun=6
  const start = new Date(Date.UTC(year, month0, 1 - lead));
  const lastDay = new Date(Date.UTC(year, month0 + 1, 0));
  const totalCells = Math.ceil((lead + lastDay.getUTCDate()) / 7) * 7;

  const weeks: Week[] = [];
  let total = 0, count = 0, tradeDays = 0, winDays = 0, lossDays = 0;

  for (let w = 0; w < totalCells / 7; w++) {
    const cells: Cell[] = [];
    let wp = 0, wc = 0;
    for (let d = 0; d < 7; d++) {
      const dt = new Date(start.getTime() + (w * 7 + d) * 86_400_000);
      const inMonth = dt.getUTCMonth() === month0;
      const agg = days.get(iso(dt)) ?? null;
      cells.push({ date: iso(dt), day: dt.getUTCDate(), inMonth, agg });
      if (inMonth && agg) {
        wp += agg.pnl; wc += agg.count; total += agg.pnl; count += agg.count; tradeDays++;
        if (agg.pnl > 0) winDays++; else if (agg.pnl < 0) lossDays++;
      }
    }
    weeks.push({ cells, pnl: r2(wp), count: wc });
  }
  return { weeks, total: r2(total), count, tradeDays, winDays, lossDays };
}
