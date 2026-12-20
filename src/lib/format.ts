export const usd = (n: number | null | undefined, signed = false) => {
  if (n == null || Number.isNaN(n)) return "—";
  const abs = Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sign = n < 0 ? "-" : signed && n > 0 ? "+" : "";
  return `${sign}$${abs}`;
};

export const compactUsd = (n: number) =>
  n >= 1000 ? `$${n / 1000}K` : `$${n}`;

export const pct = (n: number | null | undefined, digits = 1) =>
  n == null ? "—" : `${n.toFixed(digits)}%`;

/** Times are stored as wall-clock tagged UTC, so always render in UTC. */
export const dt = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-US", {
        timeZone: "UTC", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
      })
    : "—";

export const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }) : "—";

export const tone = (n: number | null | undefined) =>
  n == null || n === 0 ? "text-slate-300" : n > 0 ? "text-emerald-400" : "text-rose-400";
