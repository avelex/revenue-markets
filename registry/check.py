"""Check the protocol registry.  python3 registry/check.py [file]   |   python3 registry/check.py --test"""
import json
import re
import sys
from datetime import date
from pathlib import Path

# Fixed order: it is the tie-break order of the index rounding and the order of the print. Append only.
SECTORS = ("LAUNCH", "APPS", "DEX", "PERPS", "CARDS", "MINING", "YIELD", "DEPIN", "PREDICT", "PRIVACY", "MEV")
SEED = Path(__file__).with_name("protocols.json")
PRICES = Path(__file__).with_name("prices.json")


def is_day(s):
    try:
        return isinstance(s, str) and date.fromisoformat(s).isoformat() == s
    except ValueError:
        return False


def errors(entries):
    out, seen = [], set()
    for e in entries:
        pid = e.get("id")
        who = f"{pid} ({e.get('name')})"
        if not (isinstance(pid, str) and pid):
            out.append(f"{who}: no id")
        elif pid in seen:
            out.append(f"{who}: duplicate id")
        seen.add(pid)
        if not e.get("sector"):
            out.append(f"{who}: no sector")
        elif e["sector"] not in SECTORS:
            out.append(f"{who}: unknown sector {e['sector']}")
        if not is_day(e.get("effective_from")):
            out.append(f"{who}: bad effective_from")
        src = e.get("source") or {}
        if not (src.get("repo") and src.get("path") and re.fullmatch(r"[0-9a-f]{40}", src.get("commit", ""))):
            out.append(f"{who}: no public source")
        if not e.get("rules"):
            out.append(f"{who}: no revenue rule")
        for r in e.get("rules") or []:
            if not (isinstance(r.get("query_id"), int) and re.fullmatch(r"[0-9a-f]{64}", r.get("sha256", ""))
                    and is_day(r.get("effective_from"))):
                out.append(f"{who}: malformed rule")
    return out


def price_errors(entries):
    out, seen = [], set()
    for e in entries:
        who = f"{e.get('mint')} ({e.get('name')})"
        if not re.fullmatch(r"[1-9A-HJ-NP-Za-km-z]{32,44}", e.get("mint") or ""):
            out.append(f"{who}: bad mint")
        if not is_day(e.get("effective_from")):
            out.append(f"{who}: bad effective_from")
        elif (e.get("mint"), e["effective_from"]) in seen:
            out.append(f"{who}: two rates from the same day")
        seen.add((e.get("mint"), e.get("effective_from")))
        if not re.fullmatch(r"\d+\.\d+", e.get("sol_per_token") or "") or float(e["sol_per_token"]) <= 0:
            out.append(f"{who}: bad sol_per_token")
        if not isinstance(e.get("decimals"), int):
            out.append(f"{who}: no decimals")
        if not re.fullmatch(r"[1-9A-HJ-NP-Za-km-z]{64,88}", e.get("tx") or "") or not e.get("reason"):
            out.append(f"{who}: no deposit transaction or reason")
    return out


def test():
    ok = {"id": "1", "name": "t", "sector": "LAUNCH", "effective_from": "2025-11-17",
          "source": {"repo": "r", "path": "p", "commit": "a" * 40},
          "rules": [{"query_id": 1, "sha256": "0" * 64, "effective_from": "2025-11-17"}]}
    assert errors([ok]) == []
    assert errors([ok | {"sector": "OTHER"}]) == ["1 (t): unknown sector OTHER"]
    assert errors([ok | {"sector": "RWA"}]) == ["1 (t): unknown sector RWA"]
    assert errors([{k: v for k, v in ok.items() if k != "sector"}]) == ["1 (t): no sector"]
    assert errors([ok | {"rules": []}]) == ["1 (t): no revenue rule"]
    assert errors([{k: v for k, v in ok.items() if k != "rules"}]) == ["1 (t): no revenue rule"]
    assert errors([ok | {"rules": [{"query_id": 1, "sha256": "x", "effective_from": "2025-11-17"}]}]) == ["1 (t): malformed rule"]
    assert errors([ok, ok]) == ["1 (t): duplicate id"]
    assert errors([ok | {"source": {}}]) == ["1 (t): no public source"]
    px = {"mint": "So11111111111111111111111111111111111111112", "name": "p", "decimals": 9, "sol_per_token": "1.1",
          "effective_from": "2026-11-17", "tx": "2" * 88, "reason": "r"}
    who = px["mint"] + " (p): "
    assert price_errors([px]) == []
    assert price_errors([{k: v for k, v in px.items() if k != "effective_from"}]) == [who + "bad effective_from"]
    assert price_errors([px | {"sol_per_token": "0.0"}]) == [who + "bad sol_per_token"]
    assert price_errors([px | {"sol_per_token": "1 OR 1"}]) == [who + "bad sol_per_token"]
    assert price_errors([px | {"tx": ""}]) == [who + "no deposit transaction or reason"]
    assert price_errors([px, px]) == [who + "two rates from the same day"]
    print("registry check: all tests passed")


if __name__ == "__main__":
    if "--test" in sys.argv:
        test()
        sys.exit()
    entries = json.loads(Path(sys.argv[1] if len(sys.argv) > 1 else SEED).read_text())
    prices = json.loads(PRICES.read_text())
    errs = errors(entries) + price_errors(prices)
    print(*errs, f"{len(entries)} entries, {len(prices)} listed prices, {len(errs)} errors", sep="\n")
    sys.exit(bool(errs))
