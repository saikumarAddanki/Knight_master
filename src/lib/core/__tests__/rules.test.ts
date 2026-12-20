import { describe, expect, it } from "vitest";
import { evaluate, type Rules } from "../rules";

const evalRules: Rules = {
  phase: "evaluation", accountSize: 5000, profitTargetPct: 6, maxDailyLossPct: 3, maxTotalLossPct: 5,
  trailingLoss: false, payoutSplitPct: null,
};
const funded: Rules = { ...evalRules, phase: "funded", profitTargetPct: null, trailingLoss: true, payoutSplitPct: 80 };
const t = (day: string, profit: number, time = "10:00:00") => ({ closeTime: `${day}T${time}.000Z`, profit });

describe("evaluate – evaluation phase", () => {
  it("stays active with no trades", () => {
    const e = evaluate(evalRules, []);
    expect(e.status).toBe("active");
    expect(e.balance).toBe(5000);
    expect(e.profitTargetAmount).toBe(300);
  });

  it("passes when profit target is reached", () => {
    const e = evaluate(evalRules, [t("2026-05-25", 150), t("2026-05-26", 160)]);
    expect(e.status).toBe("passed");
    expect(e.netProfit).toBe(310);
    expect(e.endedAt).toBe("2026-05-26T10:00:00.000Z");
  });

  it("passes at exactly the target", () => {
    expect(evaluate(evalRules, [t("2026-05-25", 300)]).status).toBe("passed");
  });

  it("fails on daily loss (>3% = $150) and ignores later trades", () => {
    const e = evaluate(evalRules, [t("2026-05-25", -100, "09:00:00"), t("2026-05-25", -60, "11:00:00"), t("2026-05-26", 500)]);
    expect(e.status).toBe("failed");
    expect(e.reason).toMatch(/daily loss/i);
    expect(e.tradesIgnored).toBe(1);
    expect(e.balance).toBe(4840);
  });

  it("exactly 3% daily loss is still allowed", () => {
    expect(evaluate(evalRules, [t("2026-05-25", -150)]).status).toBe("active");
  });

  it("daily loss resets each day, but total loss accumulates and fails below $4750", () => {
    const days = ["25", "26", "27", "28"].map((d) => t(`2026-05-${d}`, -70));
    const e = evaluate(evalRules, days);
    expect(e.status).toBe("failed");
    expect(e.reason).toMatch(/total loss/i);
    expect(e.balance).toBe(4720);
  });

  it("a winning trade earlier in the day offsets a later loss for the daily limit", () => {
    const e = evaluate(evalRules, [t("2026-05-25", 100, "08:00:00"), t("2026-05-25", -200, "09:00:00")]);
    expect(e.status).toBe("active");
    expect(e.worstDay?.loss).toBe(100);
  });

  it("orders by close time, not input order", () => {
    const e = evaluate(evalRules, [t("2026-05-26", 400), t("2026-05-25", -50)]);
    expect(e.status).toBe("passed");
    expect(e.equity[1].balance).toBe(4950);
  });
});

describe("evaluate – funded phase", () => {
  it("never passes, computes 80% payout on profit", () => {
    const e = evaluate(funded, [t("2026-05-25", 400), t("2026-05-26", 600)]);
    expect(e.status).toBe("active");
    expect(e.payout).toBe(800);
  });

  it("trailing loss follows the high-water mark", () => {
    // Up 500 → floor = 5500 − 250 = 5250. Drop to 5240 breaches (static floor would be 4750).
    const e = evaluate(funded, [t("2026-05-25", 500), t("2026-05-26", -140), t("2026-05-27", -120)]);
    expect(e.status).toBe("failed");
    expect(e.reason).toMatch(/trailing/i);
  });

  it("trailing loss keeps buffer measured from the peak", () => {
    const e = evaluate(funded, [t("2026-05-25", 500), t("2026-05-26", -100)]);
    expect(e.status).toBe("active");
    expect(e.lossFloor).toBe(5250);
    expect(e.bufferToFloor).toBe(150);
  });
});
