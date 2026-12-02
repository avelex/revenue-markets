"""Sector indexes, weekly move statistic and listing rule (specs: sector-index, perp-market).

python3 indexer/index.py 2026-11-30    index, root, statistic and listing table for a data day, into data/<day>/index.json
python3 indexer/index.py --test
"""
import json
import sys
import urllib.request
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "registry"))
from check import SECTORS
from merkle import root

MILLION = 1_000_000
WINDOW = 14


def published(totals):
    """{sector: revenue} -> {sector: millionths of total}, summing to exactly 1,000,000. Largest remainder,
    ties broken in sector order. None when there is no revenue."""
    amounts = [Decimal(totals.get(s, 0)) for s in SECTORS]
    total = sum(amounts)
    if total == 0:
        return None
    exact = [a * MILLION / total for a in amounts]
    floors = [int(x) for x in exact]
    order = sorted(range(len(SECTORS)), key=lambda i: (-(exact[i] - floors[i]), i))
    for i in order[: MILLION - sum(floors)]:
        floors[i] += 1
    return dict(zip(SECTORS, floors))


def days_back(end, n):
    """The n ISO days that end on `end`, oldest first."""
    return [(date.fromisoformat(end) - timedelta(i)).isoformat() for i in range(n - 1, -1, -1)]


def window_revenue(rows, end):
    """rows: iterable of (day, protocol, revenue or None when missing). {protocol: sum over the 14 days ending on `end`,
    or zero when the sum is negative}."""
    days, out = set(days_back(end, WINDOW)), {}
    for day, pid, revenue in rows:
        if day in days:
            out[pid] = out.get(pid, 0) + Decimal(revenue or 0)
    return {pid: max(x, Decimal(0)) for pid, x in out.items()}


def sector_totals(revenue, sector):
    out = {}
    for pid, x in revenue.items():
        out[sector[pid]] = out.get(sector[pid], 0) + x
    return out


def within_tolerance(missing, base):
    """missing: protocols with missing rows in the window; base: window revenue of the previous print."""
    total = sum(base.values())
    return total > 0 and sum(base.get(p, 0) for p in missing) / total < Decimal("0.01")


def weekly_move(series, end):
    """series: {ISO day: {sector: int}}. Largest absolute 7-day relative change within the 365 data days ending on
    `end`, per sector; None when a sector was zero on any of them or a day is missing."""
    days, out = days_back(end, 365), {}
    for s in SECTORS:
        v = [series[d].get(s, 0) if d in series else 0 for d in days]
        if any(x == 0 for x in v):
            out[s] = None
        else:
            out[s] = max(abs(Decimal(v[i + 7]) / v[i] - 1) for i in range(len(v) - 7))
    return out


def max_leverage(stat, leverages=(1, 2)):
    """Highest leverage whose statistic x leverage is below 95%; None when the sector passes none."""
    ok = [l for l in leverages if stat is not None and stat * l < Decimal("0.95")]
    return max(ok, default=None)


def demo():
    p = published({"LAUNCH": 1, "APPS": 1, "DEX": 1})
    assert (p["LAUNCH"], p["APPS"], p["DEX"]) == (333_334, 333_333, 333_333) and sum(p.values()) == MILLION
    assert sum(published({s: 7 * i + 3 for i, s in enumerate(SECTORS)}).values()) == MILLION
    assert published({}) is None
    rows = [("2026-11-16", "a", "1"), ("2026-11-29", "a", "2"), ("2026-11-15", "a", "4"), ("2026-11-30", "a", "8")]
    assert window_revenue(rows, "2026-11-29") == {"a": 3}
    # one negative day is counted in full; a negative window adds nothing to its sector or to the total
    rows += [("2026-11-20", "a", "-1.5"), ("2026-11-20", "b", "-40"), ("2026-11-21", "b", "1"), ("2026-11-21", "c", None)]
    w = window_revenue(rows, "2026-11-29")
    assert w == {"a": Decimal("1.5"), "b": 0, "c": 0}
    with_b = published(sector_totals(w, {"a": "MEV", "b": "MEV", "c": "DEX"}))
    assert with_b == published({"MEV": Decimal("1.5")}) and with_b["MEV"] == MILLION
    assert within_tolerance({"c"}, {"a": Decimal(996), "c": Decimal(4)}) and not within_tolerance({"c"}, {"a": Decimal(99), "c": Decimal(1)})
    end = date(2026, 11, 29)
    day = lambda i: (end - timedelta(364 - i)).isoformat()
    series = {day(i): {"LAUNCH": 100, "APPS": 100 if i != 200 else 115, "DEX": 0 if i == 5 else 50} for i in range(365)}
    stat = weekly_move(series, end.isoformat())
    assert stat["LAUNCH"] == 0 and stat["APPS"] == Decimal("0.15") and stat["DEX"] is None and stat["MEV"] is None
    del series[day(0)]
    assert weekly_move(series, end.isoformat())["LAUNCH"] is None            # under 365 days of history
    assert max_leverage(Decimal("0.15")) == 2 and max_leverage(Decimal("0.57")) == 1
    assert max_leverage(Decimal("1.04")) is None and max_leverage(None) is None
    assert max_leverage(Decimal("0.475")) == 1                               # 0.95 is not below 95%
    print("index: all checks passed")


def own_rows():
    """{day: [(row, bytes)]} of every day that has a row file."""
    return {p.parent.name: [(json.loads(l), l.encode()) for l in p.read_text().splitlines()]
            for p in sorted((ROOT / "data").glob("*/rows.jsonl"))}


def external(entries):
    """Daily revenue per registered protocol from DefiLlama as (day, protocol, revenue). Only for the provisional history."""
    req = urllib.request.Request("https://api.llama.fi/overview/fees/solana?dataType=dailyRevenue", headers={"User-Agent": "Mozilla/5.0"})
    d = json.load(urllib.request.urlopen(req, timeout=120))
    names = {str(p["defillamaId"]): {p.get("name"), p.get("displayName")} for p in d["protocols"]}    # matched by id, not by name
    ids = {n: e["id"] for e in entries for n in names.get(e["id"], {e["name"]})}
    return [(datetime.fromtimestamp(ts, timezone.utc).date().isoformat(), ids[n], v)
            for ts, row in d["totalDataChartBreakdown"] for n, v in row.items() if n in ids]


def index_from_rows(end, rows, entries, base=None):
    """Published index of a data day from own rows; None when a day is absent or the missing rows exceed the tolerance."""
    sector, days = {e["id"]: e["sector"] for e in entries}, days_back(end, WINDOW)
    window = [r for d in days for r, _ in rows.get(d, [])]
    due = {(d, e["id"]) for d in days for e in entries if e["effective_from"] <= d}
    if due - {(r["day"], r["protocol"]) for r in window}:
        return None, None
    assert all(r["sector"] == sector[r["protocol"]] for r in window)
    revenue = window_revenue(((r["day"], r["protocol"], r.get("revenue_usd")) for r in window), end)
    missing = {r["protocol"] for r in window if r["missing"]}
    if missing and not within_tolerance(missing, base or revenue):
        return None, revenue
    return published(sector_totals(revenue, sector)), revenue


def build(end):
    entries = json.loads((ROOT / "registry/protocols.json").read_text())
    sector, rows = {e["id"]: e["sector"] for e in entries}, own_rows()
    earlier = [p.parent.name for p in (ROOT / "data").glob("*/index.json") if p.parent.name < end]
    base = index_from_rows(max(earlier), rows, entries)[1] if earlier else None
    index, revenue = index_from_rows(end, rows, entries, base)
    if index is None:
        raise SystemExit(f"no index for {end}: a day is absent or the missing rows exceed the tolerance")
    by_day = {}
    for d, pid, v in external(entries):
        by_day.setdefault(d, []).append((d, pid, v))
    series, own = {}, []
    for d in days_back(end, 365):
        mine = index_from_rows(d, rows, entries)[0]
        if mine:
            own.append(d)
        ext = [r for x in days_back(d, WINDOW) for r in by_day.get(x, [])]
        series[d] = mine or published(sector_totals(window_revenue(ext, d), sector))
    ext = [r for x in days_back(end, WINDOW) for r in by_day.get(x, [])]
    stat = weekly_move({d: s for d, s in series.items() if s}, end)
    window = [(r["day"], r["protocol"], b) for d in days_back(end, WINDOW) for r, b in rows[d]]
    out = {
        "data_day": end, "index": index, "root": root(window).hex(), "rows": len(window),
        "missing": sorted({r["protocol"] for d in days_back(end, WINDOW) for r, _ in rows[d] if r["missing"]}),
        "window_revenue": {p: str(x) for p, x in sorted(revenue.items())},
        "external_index": published(sector_totals(window_revenue(ext, end), sector)),
        "statistic": {s: None if x is None else {"weekly_move": str(round(x, 4)), "provisional": len(own) < 365,
                                                 "max_leverage": max_leverage(x)} for s, x in stat.items()},
        "history": series,
    }
    (ROOT / "data" / end / "index.json").write_text(json.dumps(out, indent=1) + "\n")
    return out


if __name__ == "__main__":
    if sys.argv[1] == "--test":
        demo()
    else:
        o = build(sys.argv[1])
        print(o["data_day"], "root", o["root"], o["rows"], "rows, sum", sum(o["index"].values()), "missing", o["missing"])
        for s in SECTORS:
            st = o["statistic"][s]
            print(f"{s:8s} {o['index'][s] / 1e4:8.4f} external {o['external_index'][s] / 1e4:8.4f}  "
                  + (f"{float(st['weekly_move']):.1%} provisional={st['provisional']} max leverage {st['max_leverage']}" if st else "no statistic"))
