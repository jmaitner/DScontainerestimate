export const money = (n: number | null): string =>
  n == null ? "—" : n.toLocaleString("en-US", { style: "currency", currency: "USD" });

export const pct = (n: number | null): string =>
  n == null ? "—" : `${n.toFixed(1)}%`;

export const num = (n: number | null, digits = 2): string =>
  n == null ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: digits });
