import { describe, expect, it } from "vitest";
import { aggregateDays, buildMonth } from "../calendar";
import { computeDiscipline } from "../discipline";
import { equityCurve } from "../stats";

const t = (date: string, profit: number) => ({ closeTime: `${date}T10:00:00.000Z`, profit });

describe("calendar", () => {
  it("aggregates per day and builds a Monday-first month grid with week totals", () => {
    const days = aggregateDays([t("2026-12-01", 10), t("2026-12-01", -4), t("2026-12-02", -20), t("2026-12-20", 7.5), t("2026-11-30", 99)]);
    expect(days.get("2026-12-01")).toMatchObject({ pnl: 6, count: 2, wins: 1, losses: 1 });

    const m = buildMonth(2026, 11, days); // December 2026 starts on a Tuesday
    expect(m.weeks[0].cells[0].date).toBe("2026-11-30"); // Monday before the 1st
    expect(m.weeks[0].cells[0].inMonth).toBe(false);
    expect(m.weeks[0].cells[1].date).toBe("2026-12-01");
    expect(m.total).toBe(-6.5); // 6 − 20 + 7.5; the Nov 30 trade is outside the month
    expect(m.tradeDays).toBe(3);
    expect(m.winDays).toBe(2);
    expect(m.lossDays).toBe(1);
    expect(m.weeks[0].pnl).toBe(-14); // week of Dec 1–6 counts only in-month cells
    expect(m.weeks.every((w) => w.cells.length === 7)).toBe(true);
    expect(m.weeks.at(-1)!.cells.at(-1)!.date).toBe("2027-01-03");
  });
});

describe("discipline", () => {
  it("compares trades where every rule was followed vs broken, and per rule", () => {
    const d = computeDiscipline([
      { profit: 10, checks: [{ title: "SL set", followed: true }, { title: "Risk 1%", followed: true }] },
      { profit: 20, checks: [{ title: "SL set", followed: true }, { title: "Risk 1%", followed: true }] },
      { profit: -30, checks: [{ title: "SL set", followed: true }, { title: "Risk 1%", followed: false }] },
      { profit: -5, checks: [] },
    ]);
    expect(d.checkedTrades).toBe(3);
    expect(d.uncheckedTrades).toBe(1);
    expect(d.followedAll).toMatchObject({ count: 2, net: 30, winRate: 100 });
    expect(d.brokeAny).toMatchObject({ count: 1, net: -30, winRate: 0 });
    expect(d.adherencePct).toBeCloseTo(83.33, 1);
    expect(d.byRule[0]).toMatchObject({ title: "Risk 1%", broken: 1, netWhenBroken: -30 });
  });
  it("handles no data", () => {
    const d = computeDiscipline([]);
    expect(d.adherencePct).toBeNull();
    expect(d.followedAll.count).toBe(0);
  });
});

describe("equityCurve", () => {
  it("starts at the start balance and follows close order", () => {
    const c = equityCurve(1000, [t("2026-12-02", -20), t("2026-12-01", 10)]);
    expect(c.map((p) => p.balance)).toEqual([1000, 1010, 990]);
  });
});
