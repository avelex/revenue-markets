import { useEffect, useState } from "react";

export type Print = {
  data_day: string;
  index: Record<string, number>;
  rows: number;
  window_revenue: Record<string, number | string>;
  history: Record<string, Record<string, number | null>>;
};
export type Protocol = { id: string; name: string; sector: string };
export type Row = {
  protocol: string;
  missing: boolean;
  revenue_usd: string;
  tx_count: number;
  assets: { mint: string; decimals: number }[];
};
export type Tx = [sig: string, mint: string, raw: string];
type Series = Record<string, number>;
export type Examples = {
  launch: { from: string; to: string; revenue: { LAUNCH: Series }; price: { SOL: Series; BTC: Series } };
  trend: {
    from: string;
    to: string;
    revenue: { PREDICT: Series; PERPS: Series };
    events: { name: string; day: string; url: string }[];
  };
};

export type Loaded<T> = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: T };

export const text = async (path: string) => {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r.text();
};
export const json = async <T>(path: string): Promise<T> => JSON.parse(await text(path));
export const jsonl = async <T>(path: string): Promise<T[]> =>
  (await text(path)).split("\n").filter(Boolean).map(l => JSON.parse(l));

const cache = new Map<string, Promise<Row[]>>();
export function rowsOf(day: string) {
  if (!cache.has(day)) {
    const p = jsonl<Row>(`/data/${day}/rows.jsonl`);
    p.catch(() => cache.delete(day));
    cache.set(day, p);
  }
  return cache.get(day)!;
}

/** Follows a promise that the caller keeps stable across renders. */
export function useLoaded<T>(promise: Promise<T>): Loaded<T> {
  const [state, setState] = useState<Loaded<T>>({ status: "loading" });
  useEffect(() => {
    let live = true;
    promise.then(
      data => live && setState({ status: "ready", data }),
      (e: Error) => live && setState({ status: "error", message: e.message })
    );
    return () => { live = false; };
  }, [promise]);
  return state;
}

export type Board = [Print, Protocol[]];

export function revenueBySector(print: Print, registry: Protocol[]) {
  const out: Record<string, { name: string; revenue: number }[]> = {};
  for (const p of registry) if (p.id in print.window_revenue) {
    (out[p.sector] ??= []).push({ name: p.name, revenue: Number(print.window_revenue[p.id]) });
  }
  return out;
}

/** Sectors by index, largest first. */
export const sectorsOf = (print: Print) => Object.entries(print.index).sort((a, b) => b[1] - a[1]);
