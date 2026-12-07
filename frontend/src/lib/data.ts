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

export type Loaded<T> = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: T };

export const text = async (path: string, init?: RequestInit) => {
  const r = await fetch(path, init);
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r.text();
};
export const json = async <T>(path: string, init?: RequestInit): Promise<T> => JSON.parse(await text(path, init));
export const jsonl = async <T>(path: string): Promise<T[]> =>
  (await text(path)).split("\n").filter(Boolean).map(l => JSON.parse(l));

/** Rejects with the sentence a visitor reads; the technical cause goes to the console. */
export const named = <T,>(p: Promise<T>, what: string) =>
  p.catch((e: Error) => { console.error(e); throw new Error(`${what} could not be loaded.`); });

let latest: Promise<Print> | undefined;
/** The daily index of the data day that /data/latest.json names. Loaded once per page load; the pointer is
 *  revalidated because it is the one file whose content changes under a fixed address. */
export function latestPrint() {
  latest ??= named((async () => {
    const { data_day } = await json<{ data_day: string }>("/data/latest.json", { cache: "no-cache" });
    const print = await json<Print>(`/data/${data_day}/index.json`);
    if (print.data_day !== data_day) throw new Error(`/data/${data_day}/index.json states data day ${print.data_day}`);
    return print;
  })(), "The daily index");
  latest.catch(() => {});
  return latest;
}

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

export function displayName(p: { id: string; name: string }) {
  return p.name.trim() || p.id;
}

export function revenueBySector(print: Print, registry: Protocol[]) {
  const out: Record<string, { name: string; revenue: number }[]> = {};
  for (const p of registry) if (p.id in print.window_revenue) {
    (out[p.sector] ??= []).push({ name: displayName(p), revenue: Number(print.window_revenue[p.id]) || 0 });
  }
  return out;
}

/** Sectors by index, largest first. */
export const sectorsOf = (print: Print) => Object.entries(print.index).sort((a, b) => b[1] - a[1]);
