import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/data";
import { PnlCalendar } from "@/components/PnlCalendar";
import { Money, Stat } from "@/components/ui";
import { computeStats } from "@/lib/core/stats";
import { pct } from "@/lib/format";

type T = { close_time: string; profit: number | string; symbol: string; side: "buy" | "sell"; lots: number | string; open_time: string };

export default async function CalendarPage() {
  const supabase = await createClient();
  const trades = await fetchAll<T>((from, to) =>
    supabase.from("trades").select("close_time, open_time, profit, symbol, side, lots").order("close_time").order("id").range(from, to),
  );
  const stats = computeStats(trades.map((t) => ({ symbol: t.symbol, side: t.side, lots: Number(t.lots), openTime: t.open_time, closeTime: t.close_time, profit: Number(t.profit) })));
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Calendar</h1>
        <p className="text-sm text-slate-400">Every journal and challenge combined. Green days made money, red days lost money. Click a day to see its trades.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Net P/L" value={<Money n={stats.netProfit} />} sub={`${stats.count} trades`} />
        <Stat label="Win rate" value={pct(stats.winRate)} sub={`${stats.wins}W / ${stats.losses}L`} />
        <Stat label="Best trade" value={<Money n={stats.best ?? 0} />} />
        <Stat label="Worst trade" value={<Money n={stats.worst ?? 0} />} />
      </div>
      <PnlCalendar title="All accounts" trades={trades.map((t) => ({ closeTime: t.close_time, profit: Number(t.profit), symbol: t.symbol, side: t.side }))} />
    </div>
  );
}
