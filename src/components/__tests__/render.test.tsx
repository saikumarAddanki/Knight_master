import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";

vi.mock("@/app/actions", () => ({
  deleteTrade: vi.fn(), saveTradeChecks: vi.fn(), saveTradeNotes: vi.fn(), updateTrade: vi.fn(),
  createRule: vi.fn(), deleteRule: vi.fn(), moveRule: vi.fn(), seedDefaultRules: vi.fn(), setRuleActive: vi.fn(), updateRule: vi.fn(),
}));

import { PnlCalendar } from "../PnlCalendar";
import { TradesTable } from "../TradesTable";
import { RulesManager } from "../RulesManager";
import { DisciplineCard } from "../DisciplineCard";
import { EquityChart } from "../EquityChart";
import { computeDiscipline } from "@/lib/core/discipline";

const trades = [
  { closeTime: "2026-12-18T10:00:00.000Z", profit: 25.5, symbol: "BTC", side: "buy" as const },
  { closeTime: "2026-12-19T10:00:00.000Z", profit: -10, symbol: "XAU/USD", side: "sell" as const },
];

describe("render smoke tests", () => {
  it("calendar shows the latest month with green and red days", () => {
    const html = renderToString(<PnlCalendar trades={trades} />).replace(/<!-- -->/g, "");
    expect(html).toContain("December 2026");
    expect(html).toContain("+$25.50");
    expect(html).toContain("-$10.00");
    expect(html).toContain("bg-emerald-500/15");
    expect(html).toContain("bg-rose-500/15");
  });

  it("calendar renders with no trades", () => {
    expect(renderToString(<PnlCalendar trades={[]} />)).toContain("P/L calendar");
  });

  it("trades table shows rule chip and actions", () => {
    const html = renderToString(
      <TradesTable
        target={{ kind: "journal", id: "j1" }} canEdit rules={[{ id: "r1", title: "SL set", description: null }]}
        trades={[{
          id: "t1", symbol: "BTC", side: "buy", lots: 1, openPrice: 46429.92, closePrice: 46404.81, openTime: "2026-12-20T15:35:20.000Z",
          closeTime: "2026-12-20T15:37:28.000Z", profit: -25.11, notes: null, tags: [], ignored: false, takeProfit: 46511.78, stopLoss: 46404.81,
          closeReason: "Stop Loss", checks: [{ itemId: "r1", title: "SL set", followed: true }],
        }]}
      />,
    );
    expect(html.replace(/<!-- -->/g, "")).toContain("1/1 rules");
    expect(html).toContain("Stop Loss");
    expect(html).toContain("-$25.11");
    expect(html).toContain("Delete");
  });

  it("rules manager: empty state offers suggested rules; list shows edit/delete", () => {
    expect(renderToString(<RulesManager rules={[]} />)).toContain("suggested rules");
    const html = renderToString(<RulesManager rules={[{ id: "1", title: "Risk 1%", description: "d", position: 1, is_active: true }]} />);
    expect(html).toContain("Risk 1%");
    expect(html).toContain("Edit");
    expect(html).toContain("Delete");
  });

  it("discipline card and equity chart render", () => {
    expect(renderToString(<DisciplineCard d={computeDiscipline([])} />)).toContain("Tick your rules");
    const d = computeDiscipline([{ profit: 5, checks: [{ title: "A", followed: true }] }]);
    expect(renderToString(<DisciplineCard d={d} />)).toContain("All rules followed");
    expect(renderToString(<EquityChart points={[{ time: null, balance: 0 }, { time: "x", balance: 10 }]} accountSize={0} floor={null} target={null} />)).toContain("<svg");
  });
});
