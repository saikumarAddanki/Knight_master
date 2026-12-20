import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const esc = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: c } = await supabase.from("challenges").select("name").eq("id", id).maybeSingle();
  if (!c) return new NextResponse("Not found", { status: 404 });
  const { data: trades } = await supabase.from("trades").select("*").eq("challenge_id", id).order("close_time");

  const header = ["symbol", "side", "lots", "open_price", "close_price", "open_time", "close_time", "profit", "tags", "notes"];
  const lines = [header.join(",")];
  for (const t of trades ?? []) {
    lines.push([t.symbol, t.side, t.lots, t.open_price, t.close_price, t.open_time, t.close_time, t.profit, (t.tags ?? []).join("|"), t.notes].map(esc).join(","));
  }
  const filename = String(c.name).replace(/[^A-Za-z0-9 _.-]/g, "").trim() || "challenge";
  return new NextResponse(lines.join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}.csv"` },
  });
}
