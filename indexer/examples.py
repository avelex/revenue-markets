"""Frozen data for the index examples of the landing page (spec: landing-page). Written once, never by the daily run.

python3 indexer/examples.py           14-day sector revenue in dollars, BTC and SOL prices and hackathon days, into data/examples.json
python3 indexer/examples.py --test
"""
import json
import sys
import urllib.request
from datetime import datetime, timezone
from decimal import Decimal

from index import ROOT, WINDOW, days_back, external, sector_totals, window_revenue

LAUNCH = ("2026-03-01", "2026-06-30")
TREND = ("2026-09-15", "2026-11-30")
EVENTS = [    # launch_date of each hackathon page; the page text shows only the deadline
    {"name": "Perps and Prediction Markets", "day": "2026-12-01", "url": "https://hackathons.solana.com/hackathons/perps-and-prediction-markets"},
    {"name": "Stocklana", "day": "2026-09-11", "url": "https://hackathons.solana.com/hackathons/stocklana"},
]
COINS = {"BTC": "coingecko:bitcoin", "SOL": "coingecko:solana"}


def span(start, end):
    return days_back(end, (datetime.fromisoformat(end) - datetime.fromisoformat(start)).days + 1)


def sector_series(rows, sector, wanted, start, end):
    """rows: (day, protocol, revenue). {sector: {day: dollars over the 14 days ending on that day}} for each wanted sector."""
    by_day = {}
    for r in rows:
        by_day.setdefault(r[0], []).append(r)
    out = {s: {} for s in wanted}
    for d in span(start, end):
        totals = sector_totals(window_revenue([r for x in days_back(d, WINDOW) for r in by_day.get(x, [])], d), sector)
        for s in wanted:
            out[s][d] = round(float(totals.get(s, 0)), 2)
    return out


def prices(start, end):
    """{symbol: {day: usd}} from DefiLlama's coins chart; a point is assigned to the nearest UTC day."""
    ts = int(datetime.fromisoformat(start).replace(tzinfo=timezone.utc).timestamp())
    n = len(span(start, end))
    url = f"https://coins.llama.fi/chart/{','.join(COINS.values())}?start={ts}&span={n}&period=1d"
    d = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=120))
    out = {}
    for sym, coin in COINS.items():
        out[sym] = {}
        for p in d["coins"][coin]["prices"]:
            day = datetime.fromtimestamp(p["timestamp"] + 43200, timezone.utc).date().isoformat()   # 23:59 counts as the next day
            if start <= day <= end:
                out[sym].setdefault(day, round(p["price"], 2))
    return out


def complete(series, start, end):
    days = span(start, end)
    return all(set(days) <= set(v) for v in series.values())


def demo():
    sector = {"a": "LAUNCH", "b": "LAUNCH", "c": "PERPS"}
    days = span("2026-02-01", "2026-03-02")
    rows = [(d, p, str(i + 1)) for i, d in enumerate(days) for p in "abc"]
    s = sector_series(rows, sector, ["LAUNCH", "PERPS"], "2026-03-01", "2026-03-02")
    # the window ending on 2026-03-01 holds the 14 days 2026-02-16 .. 2026-03-01, values 16 .. 29, two protocols in LAUNCH
    assert s["LAUNCH"]["2026-03-01"] == 2 * sum(range(16, 30)) and s["PERPS"]["2026-03-01"] == sum(range(16, 30))
    assert s["PERPS"]["2026-03-02"] == sum(range(17, 31))
    assert complete(s, "2026-03-01", "2026-03-02") and not complete(s, "2026-02-28", "2026-03-02")
    assert span("2026-03-01", "2026-03-03") == ["2026-03-01", "2026-03-02", "2026-03-03"]
    print("examples: all checks passed")


def build():
    entries = json.loads((ROOT / "registry/protocols.json").read_text())
    sector, rows = {e["id"]: e["sector"] for e in entries}, external(entries)
    launch = sector_series(rows, sector, ["LAUNCH"], *LAUNCH)
    trend = sector_series(rows, sector, ["PREDICT", "PERPS"], *TREND)
    price = prices(*LAUNCH)
    for name, series, (a, b) in (("launch revenue", launch, LAUNCH), ("trend revenue", trend, TREND), ("price", price, LAUNCH)):
        if not complete(series, a, b):
            raise SystemExit(f"{name}: a day of {a} .. {b} has no value")
    out = {
        "launch": {"from": LAUNCH[0], "to": LAUNCH[1], "revenue": launch, "price": price},
        "trend": {"from": TREND[0], "to": TREND[1], "revenue": trend, "events": EVENTS},
    }
    (ROOT / "data/examples.json").write_text(json.dumps(out, indent=1) + "\n")
    return out


if __name__ == "__main__":
    if sys.argv[1:] == ["--test"]:
        demo()
    else:
        o = build()
        change = lambda v: f"{v[max(v)] / v[min(v)] - 1:+.1%}" if v[min(v)] else "from zero"
        print("LAUNCH revenue", change(o["launch"]["revenue"]["LAUNCH"]), " SOL", change(o["launch"]["price"]["SOL"]),
              " BTC", change(o["launch"]["price"]["BTC"]))
        for s in ("PREDICT", "PERPS"):
            v = o["trend"]["revenue"][s]
            print(s, f"{v[min(v)]:,.0f} -> {v[max(v)]:,.0f}", change(v))
