/** Rule-following analytics: does ticking your checklist actually make you more profitable? */

export type CheckedTrade = {
  profit: number;
  checks: { title: string; followed: boolean }[];
};

type Group = { count: number; net: number; winRate: number | null; avg: number | null };

export type Discipline = {
  checkedTrades: number;
  uncheckedTrades: number;
  adherencePct: number | null; // ticks followed / ticks total
  followedAll: Group;
  brokeAny: Group;
  byRule: { title: string; followed: number; broken: number; netWhenFollowed: number; netWhenBroken: number }[];
};

const r2 = (n: number) => Math.round(n * 100) / 100;

function group(trades: CheckedTrade[]): Group {
  const net = r2(trades.reduce((s, t) => s + t.profit, 0));
  return {
    count: trades.length,
    net,
    winRate: trades.length ? (trades.filter((t) => t.profit > 0).length / trades.length) * 100 : null,
    avg: trades.length ? r2(net / trades.length) : null,
  };
}

export function computeDiscipline(trades: CheckedTrade[]): Discipline {
  const checked = trades.filter((t) => t.checks.length > 0);
  const allTicks = checked.flatMap((t) => t.checks);
  const rules = new Map<string, { followed: number; broken: number; netWhenFollowed: number; netWhenBroken: number }>();

  for (const t of checked) {
    for (const c of t.checks) {
      const r = rules.get(c.title) ?? { followed: 0, broken: 0, netWhenFollowed: 0, netWhenBroken: 0 };
      if (c.followed) { r.followed++; r.netWhenFollowed = r2(r.netWhenFollowed + t.profit); }
      else { r.broken++; r.netWhenBroken = r2(r.netWhenBroken + t.profit); }
      rules.set(c.title, r);
    }
  }

  return {
    checkedTrades: checked.length,
    uncheckedTrades: trades.length - checked.length,
    adherencePct: allTicks.length ? (allTicks.filter((c) => c.followed).length / allTicks.length) * 100 : null,
    followedAll: group(checked.filter((t) => t.checks.every((c) => c.followed))),
    brokeAny: group(checked.filter((t) => t.checks.some((c) => !c.followed))),
    byRule: [...rules.entries()]
      .map(([title, v]) => ({ title, ...v }))
      .sort((a, b) => b.broken - a.broken || a.title.localeCompare(b.title)),
  };
}
