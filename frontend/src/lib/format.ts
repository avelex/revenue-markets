export const pp = (v: number) => (v / 1e4).toFixed(2);
export const int = (n: number) => n.toLocaleString("en-US");
export const usd = (v: number | string) => Number(v).toLocaleString("en-US", { style: "currency", currency: "USD" });
export const compact = (v: number) =>
  v.toLocaleString("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
export const millions = (v: number) => `$${(v / 1e6).toFixed(1)}M`;
export const size = (a: number, b: number) => `${Math.abs(100 * (b / a - 1)).toFixed(0)}%`;
export const pct = (a: number, b: number) => `${b >= a ? "+" : "−"}${Math.abs(100 * (b / a - 1)).toFixed(0)}%`;
export const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
export const short = (h: string) => (h.length > 12 ? `${h.slice(0, 4)}…${h.slice(-4)}` : h);
export const shortDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function amount(raw: string, decimals: number | undefined) {
  if (decimals === undefined) return `${raw} base units`;
  const neg = raw.startsWith("-"), digits = raw.replace("-", "").padStart(decimals + 1, "0");
  const whole = digits.slice(0, digits.length - decimals), frac = digits.slice(digits.length - decimals).replace(/0+$/, "");
  return (neg ? "-" : "") + BigInt(whole).toLocaleString("en-US") + (frac && `.${frac}`);
}
