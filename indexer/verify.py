"""Compare rules with the DefiLlama daily figures, one range query per rule (development check only).

python3 indexer/verify.py <first day> <last day> <credit cap> <protocol id> [...]
Results are appended to research/verification.jsonl.
"""
import json
import sys
import urllib.request
from datetime import datetime, timezone

from dune import run_sql
from ranges import budget, range_sql
from rows import ROOT

LLAMA = "https://api.llama.fi/overview/fees/solana?dataType=dailyRevenue"


def llama():
    req = urllib.request.Request(LLAMA, headers={"User-Agent": "Mozilla/5.0"})
    data = json.load(urllib.request.urlopen(req, timeout=120))
    return {datetime.fromtimestamp(ts, timezone.utc).date().isoformat(): row for ts, row in data["totalDataChartBreakdown"]}


if __name__ == "__main__":
    first, last, cap, ids = sys.argv[1], sys.argv[2], float(sys.argv[3]), sys.argv[4:]
    names = {e["id"]: e["name"] for e in json.loads((ROOT / "registry/protocols.json").read_text())}
    ref = llama()
    for pid in ids:
        budget(cap)
        try:
            rows, credits = run_sql(range_sql(pid, first, last))
        except (RuntimeError, ValueError) as e:
            print(pid, names[pid], "FAILED", str(e)[:300], flush=True)
            continue
        days = {r["day"]: r for r in rows}
        out = []
        for d in sorted(x for x in ref if first <= x <= last):
            ours, theirs = days.get(d, {}).get("usd") or 0, ref[d].get(names[pid])
            out.append({"day": d, "ours": round(ours), "llama": theirs, "assets": days.get(d, {}).get("assets"),
                        "unpriced": days.get(d, {}).get("unpriced"), "txs": days.get(d, {}).get("txs")})
        a, b = sum(o["ours"] for o in out), sum(o["llama"] or 0 for o in out)
        print(pid, names[pid], f"{a} vs {b}", f"{a / b - 1:+.1%}" if b else "-", f"credits {credits:.2f}",
              " ".join(f"{o['ours'] / o['llama'] - 1:+.0%}" if o["llama"] else "-" for o in out), flush=True)
        with (ROOT / "research/verification.jsonl").open("a") as f:
            f.write(json.dumps({"protocol": pid, "name": names[pid], "first": first, "last": last, "credits": credits, "days": out}) + "\n")
