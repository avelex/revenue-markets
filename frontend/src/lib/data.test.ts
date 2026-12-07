import { afterEach, beforeEach, expect, test, vi } from "vitest";

const print = (day: string) => ({ data_day: day, index: { APPS: 1_000_000 }, rows: 0, window_revenue: {}, history: {} });

function serve(files: Record<string, unknown>) {
  const fetch = vi.fn(async (path: string) =>
    path in files ? new Response(JSON.stringify(files[path])) : new Response("", { status: 404 }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

// latestPrint is memoised per module, that is per page load: each test loads the module afresh.
const load = async () => (await import("./data")).latestPrint();

beforeEach(() => { vi.resetModules(); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

test("loads the index file of the day the pointer names", async () => {
  const fetch = serve({ "/data/latest.json": { data_day: "2026-12-01" }, "/data/2026-12-01/index.json": print("2026-12-01") });
  expect((await load()).data_day).toBe("2026-12-01");
  expect(fetch).toHaveBeenCalledWith("/data/latest.json", { cache: "no-cache" });
});

test.each([
  ["pointer missing", { "/data/2026-11-30/index.json": print("2026-11-30") }],
  ["index file missing", { "/data/latest.json": { data_day: "2026-11-30" } }],
  ["index file of another day", { "/data/latest.json": { data_day: "2026-12-01" }, "/data/2026-12-01/index.json": print("2026-11-30") }],
])("%s: rejects with the visitor's sentence", async (_, files) => {
  serve(files);
  await expect(load()).rejects.toThrow(/^The daily index could not be loaded\.$/);
});

test("one pointer request for two calls", async () => {
  const fetch = serve({ "/data/latest.json": { data_day: "2026-11-30" }, "/data/2026-11-30/index.json": print("2026-11-30") });
  const { latestPrint } = await import("./data");
  expect(latestPrint()).toBe(latestPrint());
  await latestPrint();
  expect(fetch.mock.calls.filter(([p]) => p === "/data/latest.json")).toHaveLength(1);
});
