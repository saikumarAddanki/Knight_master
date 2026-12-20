/**
 * Parses rows copied from the Exness terminal / MT5 history, e.g.
 *   XAU/USD Buy 0.01 4,564.508 4,564.604 4,569.617 4,564.634 May 25, 3:11:15 PM May 25, 3:15:28 PM +0.10
 *   XAU/USD Buy 0.01 4564.50 4564.60 May 25, 3:11 PM +0.10            (short form)
 *
 * Full terminal row (cells may be on separate lines):
 *   BTC Buy 1 46,429.92 46,404.81 46,511.78 46,404.81 56026974 Dec 20, 3:35:20 PM Dec 20, 3:37:28 PM 0 Stop Loss -25.11
 *
 * Column order: symbol, side, lots, open price, close price, [take profit, stop loss], [order id],
 * open time, close time, [commission/swap], [close reason], profit.
 * Everything in [] is optional. Times are kept exactly as shown (wall-clock, tagged UTC).
 */

export type ParsedTrade = {
  symbol: string;
  side: "buy" | "sell";
  lots: number;
  openPrice: number;
  closePrice: number;
  openTime: string; // ISO, wall-clock tagged as UTC
  closeTime: string;
  profit: number;
  takeProfit: number | null;
  stopLoss: number | null;
  orderId: string | null;
  closeReason: string | null;
  fees: number;
  rawText: string;
  dedupeKey: string;
  warnings: string[];
};

export type ParseResult = { trades: ParsedTrade[]; unparsed: string };

const NUM = String.raw`(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)`;
const MON = String.raw`(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?`;
// "May 25, 3:11:15 PM"  |  "May 25, 2026, 3:11 PM"
const DT = String.raw`${MON}\s+\d{1,2}(?:,?\s+\d{4})?,?\s+\d{1,2}:\d{2}(?::\d{2})?\s*[AaPp][Mm]`;
const DT_PARTS = new RegExp(
  String.raw`^(${MON})\s+(\d{1,2})(?:,?\s+(\d{4}))?,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])$`,
  "i",
);

const SIGNED = String.raw`[+\-\u2212\u2013]?\s?${NUM}`;
// Known Exness close reasons only, so a following row's symbol is never mistaken for one.
const REASON = String.raw`(?:Stop\s*Loss|Take\s*Profit|Stop\s*Out|Trailing\s*Stop|Margin\s*Call|Partial\s*Close|User|Client|Manual|Dealer|Expert|Mobile|Web|Terminal|API|SL|TP)`;

const ROW = new RegExp(
  String.raw`([A-Za-z][A-Za-z0-9._#/-]{1,31})\s+(Buy|Sell)\s+(${NUM})\s+(${NUM}(?:\s+${NUM}){1,4})\s+(${DT})\s+(${DT})(?:\s+(${SIGNED}))?(?:\s+(${REASON}))?\s+(${SIGNED})`,
  "gi",
);

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const toNum = (s: string) => Number(s.replace(/,/g, ""));

function parseDate(text: string, fallbackYear: number | null, now: Date) {
  const m = DT_PARTS.exec(text.trim());
  if (!m) return null;
  const month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
  const day = Number(m[2]);
  let hour = Number(m[4]) % 12;
  if (/p/i.test(m[7])) hour += 12;
  const min = Number(m[5]);
  const sec = m[6] ? Number(m[6]) : 0;
  const explicitYear = m[3] ? Number(m[3]) : null;
  let year = explicitYear ?? fallbackYear ?? now.getUTCFullYear();
  let d = new Date(Date.UTC(year, month, day, hour, min, sec));
  // Year missing and date is in the future → it must be from last year.
  if (explicitYear === null && fallbackYear === null && d.getTime() > now.getTime() + 86_400_000) {
    year -= 1;
    d = new Date(Date.UTC(year, month, day, hour, min, sec));
  }
  return { date: d, year, explicitYear };
}

export function parseTrades(input: string, now: Date = new Date()): ParseResult {
  const text = input.replace(/[\t\r\n\u00a0]+/g, " ").replace(/\s{2,}/g, " ").trim();
  const trades: ParsedTrade[] = [];
  let consumed = "";
  let lastIndex = 0;
  let leftover = "";

  for (const m of text.matchAll(ROW)) {
    const [raw, symbol, side, lots, pricesTxt, openTxt, closeTxt, feeTxt, reasonTxt, profitTxt] = m;
    leftover += text.slice(lastIndex, m.index) + " ";
    lastIndex = (m.index ?? 0) + raw.length;
    consumed += raw;

    const open = parseDate(openTxt, null, now);
    if (!open) continue;
    let close = parseDate(closeTxt, open.explicitYear === null ? open.year : null, now);
    if (!close) continue;
    // Close earlier than open with no explicit year → crossed New Year.
    if (close.explicitYear === null && close.date < open.date) {
      close = parseDate(closeTxt, open.year + 1, now)!;
    }

    const tokens = pricesTxt.trim().split(/\s+/);
    // A bare 5+ digit integer right after the prices is the order ticket, not a price.
    let orderId: string | null = null;
    if (tokens.length > 2 && /^\d{5,}$/.test(tokens[tokens.length - 1])) orderId = tokens.pop()!;
    const p = tokens.map(toNum);
    const clean = (t: string) => toNum(t.replace(/[\u2212\u2013]/g, "-").replace(/\s/g, "").replace("+", ""));
    const profit = clean(profitTxt);
    const fees = feeTxt ? clean(feeTxt) : 0;
    const sideNorm = side.toLowerCase() as "buy" | "sell";
    const lotsNum = toNum(lots);
    const warnings: string[] = [];

    const move = sideNorm === "buy" ? p[1] - p[0] : p[0] - p[1];
    if (Math.abs(profit) >= 1 && Math.sign(move) !== 0 && Math.sign(move) !== Math.sign(profit)) {
      warnings.push("Profit sign does not match open/close prices. Check the column order.");
    }
    if (lotsNum <= 0) warnings.push("Lots must be greater than 0.");

    // With both extra prices present, TP is the one in the profit direction, SL the other.
    let takeProfit: number | null = null;
    let stopLoss: number | null = null;
    if (p.length === 4 && p[2] > 0 && p[3] > 0) {
      const hi = Math.max(p[2], p[3]);
      const lo = Math.min(p[2], p[3]);
      takeProfit = sideNorm === "buy" ? hi : lo;
      stopLoss = sideNorm === "buy" ? lo : hi;
    }

    const symbolNorm = symbol.toUpperCase();
    const openIso = open.date.toISOString();
    const closeIso = close.date.toISOString();
    trades.push({
      symbol: symbolNorm,
      side: sideNorm,
      lots: lotsNum,
      openPrice: p[0],
      closePrice: p[1],
      openTime: openIso,
      closeTime: closeIso,
      profit,
      takeProfit,
      stopLoss,
      orderId,
      closeReason: reasonTxt ? reasonTxt.replace(/\s+/g, " ") : null,
      fees,
      rawText: raw,
      dedupeKey: orderId ? `order:${orderId}` : [symbolNorm, sideNorm, lotsNum, p[0], p[1], openIso, closeIso, profit].join("|"),
      warnings,
    });
  }
  leftover += text.slice(lastIndex);
  void consumed;
  return { trades, unparsed: leftover.replace(/\s+/g, " ").trim() };
}
