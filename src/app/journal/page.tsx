import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { usd } from "@/lib/format";
import { Money } from "@/components/ui";
import { JournalForm } from "@/components/JournalForm";

type Row = { id: string; name: string; broker: string; currency: string; starting_balance: number | string; trade_count: number; wins: number; losses: number; net_profit: number | string; balance: number | string };

export default async function JournalsPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("journal_overview").select("*").order("created_at", { ascending: false });
  const journals = (data ?? []) as Row[];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Trading journals</h1>
        <p className="text-sm text-slate-400">For your normal broker accounts: track profit and loss, tick your rules after each trade, and review your calendar.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {journals.map((j) => (
          <Link key={j.id} href={`/journal/${j.id}`} className="card block space-y-3 p-5 transition hover:!border-slate-600">
            <div className="flex items-center justify-between">
              <div className="font-bold text-white">{j.name}</div>
              <span className="text-xs text-slate-500">{j.broker}</span>
            </div>
            <div className="flex items-end justify-between">
              <div>
                <div className="label">{Number(j.starting_balance) > 0 ? "Balance" : "Net P/L"}</div>
                <div className="text-2xl font-bold text-white">{Number(j.starting_balance) > 0 ? usd(Number(j.balance)) : <Money n={Number(j.net_profit)} />}</div>
              </div>
              <div className="text-right text-sm text-slate-400">{j.trade_count} trades<br /><span className="text-emerald-400">{j.wins}W</span> / <span className="text-rose-400">{j.losses}L</span></div>
            </div>
          </Link>
        ))}
        {journals.length === 0 && <div className="card p-6 text-sm text-slate-400 md:col-span-2">No journal yet. Create your first one below.</div>}
      </div>

      <div className="card p-6">
        <h2 className="mb-4 font-bold text-white">New journal</h2>
        <JournalForm />
      </div>
    </div>
  );
}
