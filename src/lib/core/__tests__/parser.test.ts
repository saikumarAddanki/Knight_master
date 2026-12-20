import { describe, expect, it } from "vitest";
import { parseTrades } from "../parser";

const NOW = new Date("2026-12-20T10:00:00Z");
const SAMPLE =
  "XAU/USD Buy 0.01 4,564.508 4,564.604 4,569.617 4,564.634 May 25, 3:11:15 PM May 25, 3:15:28 PM +0.10";

describe("parseTrades", () => {
  it("parses the Exness example row", () => {
    const { trades, unparsed } = parseTrades(SAMPLE, NOW);
    expect(unparsed).toBe("");
    expect(trades).toHaveLength(1);
    const t = trades[0];
    expect(t).toMatchObject({ symbol: "XAU/USD", side: "buy", lots: 0.01, openPrice: 4564.508, closePrice: 4564.604, profit: 0.1 });
    expect(t.openTime).toBe("2026-05-25T15:11:15.000Z");
    expect(t.closeTime).toBe("2026-05-25T15:15:28.000Z");
    expect(t.warnings).toEqual([]);
  });

  it("parses the short placeholder form", () => {
    const { trades } = parseTrades("XAU/USD Buy 0.01 4564.50 4564.60 May 25, 3:11 PM May 25, 3:12 PM +0.10", NOW);
    expect(trades).toHaveLength(1);
    expect(trades[0].closePrice).toBe(4564.6);
  });

  it("parses many rows pasted on separate lines / tabs", () => {
    const text = `${SAMPLE}\nXAU/USD\tSell\t0.02\t4,570.000\t4,572.500\t4,580.000\t4,560.000\tMay 26, 9:05:00 AM\tMay 26, 9:30:10 AM\t-5.00\n`;
    const { trades } = parseTrades(text, NOW);
    expect(trades).toHaveLength(2);
    expect(trades[1]).toMatchObject({ side: "sell", lots: 0.02, profit: -5 });
  });

  it("parses rows pasted back-to-back on one line, with thousands separators and unicode minus", () => {
    const text = `${SAMPLE} EUR/USD Sell 1.00 1.08500 1.08600 Jun 2, 10:00:00 AM Jun 2, 11:00:00 AM \u22121,234.50`;
    const { trades } = parseTrades(text, NOW);
    expect(trades).toHaveLength(2);
    expect(trades[1].profit).toBe(-1234.5);
  });

  it("handles 12 AM / 12 PM correctly", () => {
    const { trades } = parseTrades("XAU/USD Buy 0.01 1.0 2.0 May 25, 12:05 AM May 25, 12:10 PM +1.00", NOW);
    expect(trades[0].openTime).toBe("2026-05-25T00:05:00.000Z");
    expect(trades[0].closeTime).toBe("2026-05-25T12:10:00.000Z");
  });

  it("infers last year for future dates and rolls the close over New Year", () => {
    const { trades } = parseTrades("XAU/USD Buy 0.01 1.0 2.0 Dec 31, 11:55 PM Jan 1, 12:10 AM +1.00", new Date("2026-03-01T00:00:00Z"));
    expect(trades[0].openTime.startsWith("2025-12-31")).toBe(true);
    expect(trades[0].closeTime.startsWith("2026-01-01")).toBe(true);
  });

  it("respects an explicit year", () => {
    const { trades } = parseTrades("XAU/USD Buy 0.01 1.0 2.0 May 25, 2024, 3:11 PM May 25, 2024, 3:15 PM +1.00", NOW);
    expect(trades[0].openTime.startsWith("2024-05-25")).toBe(true);
  });

  it("returns identical dedupe keys for the same row and reports unreadable text", () => {
    const a = parseTrades(SAMPLE, NOW).trades[0];
    const b = parseTrades(SAMPLE, NOW).trades[0];
    expect(a.dedupeKey).toBe(b.dedupeKey);
    const { trades, unparsed } = parseTrades("hello world", NOW);
    expect(trades).toHaveLength(0);
    expect(unparsed).toBe("hello world");
  });

  it("warns when profit sign contradicts the prices", () => {
    const { trades } = parseTrades("XAU/USD Buy 0.10 4500.00 4510.00 May 25, 3:11 PM May 25, 3:15 PM -10.00", NOW);
    expect(trades[0].warnings.length).toBe(1);
  });

  it("parses the full terminal row with TP/SL, order id, fee and close reason (BTC)", () => {
    const row = "BTC Buy 1 46,429.92 46,404.81 46,511.78 46,404.81 56026974 Dec 20, 3:35:20 PM Dec 20, 3:37:28 PM 0 Stop Loss -25.11";
    const { trades, unparsed } = parseTrades(row, NOW);
    expect(unparsed).toBe("");
    expect(trades).toHaveLength(1);
    expect(trades[0]).toMatchObject({
      symbol: "BTC", side: "buy", lots: 1, openPrice: 46429.92, closePrice: 46404.81,
      takeProfit: 46511.78, stopLoss: 46404.81, orderId: "56026974", closeReason: "Stop Loss", fees: 0, profit: -25.11,
    });
    expect(trades[0].openTime).toBe("2026-12-20T15:35:20.000Z");
    expect(trades[0].dedupeKey).toBe("order:56026974");
    expect(trades[0].warnings).toEqual([]);
  });

  it("parses the same row when every cell is on its own line (as copied from the web terminal)", () => {
    const cells = ["BTC","Buy","1","46,429.92","46,404.81","46,511.78","46,404.81","56026974","Dec 20, 3:35:20 PM","Dec 20, 3:37:28 PM","0","Stop Loss","-25.11"];
    const { trades } = parseTrades(cells.join("\n"), NOW);
    expect(trades).toHaveLength(1);
    expect(trades[0].profit).toBe(-25.11);
  });

  it("handles several full rows, mixed reasons, and a sell with TP below / SL above", () => {
    const a = "BTC Buy 1 46,429.92 46,404.81 46,511.78 46,404.81 56026974 Dec 20, 3:35:20 PM Dec 20, 3:37:28 PM 0 Stop Loss -25.11";
    const b = "BTC Sell 0.5 46,000.00 45,900.00 45,800.00 46,100.00 56026999 Dec 20, 4:00:00 PM Dec 20, 4:20:00 PM 0 Take Profit +50.00";
    const { trades } = parseTrades(`${a}\n${b}`, NOW);
    expect(trades).toHaveLength(2);
    expect(trades[1]).toMatchObject({ side: "sell", takeProfit: 45800, stopLoss: 46100, closeReason: "Take Profit", profit: 50 });
  });

  it("does not mistake the next row's symbol for a close reason in old-format rows", () => {
    const a = "XAU/USD Buy 0.01 4564.50 4564.60 May 25, 3:11 PM May 25, 3:12 PM +0.10";
    const b = "XAU/USD Sell 0.02 4570.00 4568.00 May 26, 9:00 AM May 26, 9:10 AM +4.00";
    const { trades } = parseTrades(`${a} ${b}`, NOW);
    expect(trades.map((t) => t.profit)).toEqual([0.1, 4]);
  });
});
