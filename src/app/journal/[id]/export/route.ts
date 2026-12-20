import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/data";

const esc = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: j } = await supabase.from("journals").select("name").eq("id", id).maybeSingle();
  if (!j) return new NextResponse("Not found", { status: 404 });
  const trades = await fetchAll<Record<string, unknown>>((from, to) =>
    supabase.from("trades").select("*, trade_checks(rule_title, followed)").eq("journal_id", id).order("close_time").order("id").range(from, to),
  );
  const header = ["symbol", "side", "lots", "open_price", "close_price", "stop_loss", "take_profit", "open_time", "close_time", "close_reason", "profit", "rules_followed", "rules_broken", "tags", "notes"];
  const lines = [header.join(",")];
  for (const t of trades) {
    const checks = (t.trade_checks as { rule_title: string; followed: boolean }[] | undefined) ?? [];
    lines.push([
      t.symbol, t.side, t.lots, t.open_price, t.close_price, t.stop_loss, t.take_profit, t.open_time, t.close_time, t.close_reason, t.profit,
      checks.filter((c) => c.followed).map((c) => c.rule_title).join("|"),
      checks.filter((c) => !c.followed).map((c) => c.rule_title).join("|"),
      ((t.tags as string[]) ?? []).join("|"), t.notes,
    ].map(esc).join(","));
  }
  const filename = String(j.name).replace(/[^A-Za-z0-9 _.-]/g, "").trim() || "journal";
  return new NextResponse(lines.join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}.csv"` },
  });
}
