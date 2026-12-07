const pluralRules = new Intl.PluralRules("en-US");

export const plural = (n: number, one: string, other: string) => (pluralRules.select(n) === "one" ? one : other);

export const pp = (v: number | undefined | null) => (typeof v === "number" && Number.isFinite(v) ? (v / 1e4).toFixed(2) : "—");
export const int = (n: number) => (Number.isFinite(n) ? n.toLocaleString("en-US") : "0");
export const usd = (v: number | string) => {
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString("en-US", { style: "currency", currency: "USD" }) : "—";
};
export const compact = (v: number) =>
  Number.isFinite(v)
    ? v.toLocaleString("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 })
    : "—";
export const millions = (v: number) => (Number.isFinite(v) ? `$${(v / 1e6).toFixed(1)}M` : "$0.0M");
export const size = (a: number, b: number) => (a > 0 && Number.isFinite(b) ? `${Math.abs(100 * (b / a - 1)).toFixed(0)}%` : "0%");
export const pct = (a: number, b: number) => (a > 0 && Number.isFinite(b) ? `${b >= a ? "+" : "−"}${Math.abs(100 * (b / a - 1)).toFixed(0)}%` : "0%");
export const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
export const short = (h: string) => (h.length > 12 ? `${h.slice(0, 4)}…${h.slice(-4)}` : h);
export const shortDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function truncateGraphemes(text: string, max: number): string {
  const segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter("en", { granularity: "grapheme" })
    : null;
  const parts = segmenter ? Array.from(segmenter.segment(text), s => s.segment) : Array.from(text);
  return parts.length > max ? `${parts.slice(0, max - 1).join("")}…` : text;
}

export function amount(raw: string, decimals: number | undefined) {
  if (decimals === undefined) return `${raw} base units`;
  const neg = raw.startsWith("-"), digits = raw.replace("-", "").padStart(decimals + 1, "0");
  const whole = digits.slice(0, digits.length - decimals), frac = digits.slice(digits.length - decimals).replace(/0+$/, "");
  return (neg ? "-" : "") + BigInt(whole).toLocaleString("en-US") + (frac && `.${frac}`);
}

/** A signed figure at a fixed precision: "+0.06", "−0.21", and a bare "0.00" when it rounds to zero, so no "−0.00". */
export function signed(v: number, digits = 2): string {
  const abs = Math.abs(v).toFixed(digits);
  return Number(abs) === 0 ? abs : `${v > 0 ? "+" : "−"}${abs}`;
}

/** The long/short tone of a signed figure, none when it rounds to zero at the shown precision. */
export function signTone(v: number, digits = 2): "is-long" | "is-short" | "" {
  return Number(Math.abs(v).toFixed(digits)) === 0 ? "" : v > 0 ? "is-long" : "is-short";
}
