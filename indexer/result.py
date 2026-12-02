"""Summarise a rule's result rows (Dune JSON): revenue, unpriced assets, transaction list.  python3 indexer/result.py result.json"""
import json
import sys
from decimal import Decimal


def summary(rows):
    assets = [r for r in rows if r["is_asset"]]
    txs = [r for r in rows if r["listed"]]
    usd = sum((Decimal(r["mint_raw"]) / 10 ** r["decimals"] * Decimal(str(r["price"])) for r in assets if r["price"] is not None), Decimal(0))
    count = assets[0]["txs"] if assets else 0
    complete = len({r["tx_id"] for r in txs}) == count
    if complete:    # a complete list re-adds to the native amounts exactly
        for a in assets:
            assert sum(int(r["raw"]) for r in txs if r["mint"] == a["mint"]) == int(a["mint_raw"]), a["mint"]
    else:
        assert count > 1_000 and len({r["tx_id"] for r in txs}) == 100
    return {"usd": usd, "assets": len(assets), "unpriced": max((r["unpriced_assets"] for r in rows), default=0),
            "txs": count, "list": len(txs), "complete": complete}


if __name__ == "__main__":
    d = json.load(open(sys.argv[1]))
    d = d.get("result_preview", d)
    print(summary(d["data"]["rows"]), "credits", d["resultMetadata"].get("executionCostCredits"))
