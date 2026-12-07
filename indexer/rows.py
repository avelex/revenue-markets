"""Daily revenue rows and transaction lists (specs: revenue-indexer, protocol-registry, oracle-print).

python3 indexer/rows.py 2026-11-28 [protocol id ...]    writes data/<day>/rows.jsonl and data/<day>/tx/<id>.jsonl
python3 indexer/rows.py --strict 2026-11-28 [...]       the same, but a query service that cannot be reached writes no
                                                        row: the day stays incomplete and the exit status is non-zero
python3 indexer/rows.py --check-texts                   fails when a published query text differs from its rule's hash
python3 indexer/rows.py --test

Each line of rows.jsonl is one row; its bytes (without the newline) are the leaf of the Merkle tree. A row that exists is
never rewritten: rows are frozen.
"""
import json
import sys
from decimal import Decimal
from hashlib import sha256
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "registry"))
from check import SECTORS
from dune import Unavailable

LIST_LIMIT = 1_000     # also in rules/common.sql


def dumps(x):
    return json.dumps(x, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def price_list():
    """The registry's price list as SQL values."""
    return ", ".join(f"('{p['mint']}', {p['decimals']}, DOUBLE '{p['sol_per_token']}', DATE '{p['effective_from']}')"
                     for p in json.loads((ROOT / "registry/prices.json").read_text()))


def rule_text(pid):
    common = (ROOT / "rules/common.sql").read_text().replace("/*price_list*/", price_list())
    return (ROOT / f"rules/{pid}.sql").read_text() + common


def rule_in_force(entry, day):
    """The rule with the latest effective-from day that is not after `day`, or None."""
    rules = [r for r in entry["rules"] if r["effective_from"] <= day]
    return max(rules, key=lambda r: r["effective_from"], default=None)


def usd(raw, decimals, price):
    return Decimal(raw) / Decimal(10) ** decimals * Decimal(str(price))


def build_row(entry, day, rule_sha, result):
    """result: rows returned by the rule's query, or None when the query failed. Returns (row, list lines or None)."""
    base = {"day": day, "protocol": entry["id"], "sector": entry["sector"], "rule": rule_sha, "missing": result is None}
    if result is None or not result:        # an empty result has no constant row, so the query did not run to the end
        return base | {"missing": True}, None
    assets = sorted((r for r in result if r["is_asset"]), key=lambda r: r["mint"])
    lines = sorted(dumps([r["tx_id"], r["mint"], r["raw"]]) for r in result if r["listed"])
    txs = max((r["txs"] for r in result), default=0)
    revenue = sum((usd(r["mint_raw"], r["decimals"], r["price"]) for r in assets), Decimal(0))
    body = "\n".join(lines).encode()
    return base | {
        "revenue_usd": str(revenue),
        "assets": [{"mint": r["mint"], "raw": r["mint_raw"], "decimals": r["decimals"], "price_usd": repr(r["price"]),
                    "price_time": str(r["price_time"]), "price_kind": r["price_kind"]} for r in assets],
        "assets_without_price": max(r["unpriced_assets"] for r in result),
        "tx_count": txs, "tx_list_complete": txs <= LIST_LIMIT, "tx_list_sha256": sha256(body).hexdigest(),
    }, lines


def published_text(query_id):
    """Text of the published query. With query_id 0 the published text is the one in this repository."""
    if query_id == 0:
        return None
    from dune import call
    return call("GET", f"/query/{query_id}")["query_sql"]


def check_text(pid, rule, text):
    """The text whose hash matches the rule, or None (then no value is accepted)."""
    return text if sha256(text.encode()).hexdigest() == rule["sha256"] else None


def build_day(entries, day, run, out, only=(), left=None):
    """run(entry, sql) -> result rows, raises RuntimeError. Writes the missing rows of the day. With a list in `left`
    (strict), a protocol whose query service is Unavailable gets no row and its id is appended to the list."""
    out.mkdir(parents=True, exist_ok=True)
    path = out / "rows.jsonl"
    done = {json.loads(l)["protocol"] for l in path.read_text().splitlines()} if path.exists() else set()
    for e in sorted(entries, key=lambda e: e["id"].encode()):
        if e["effective_from"] > day or e["id"] in done or (only and e["id"] not in only):
            continue
        rule, result = rule_in_force(e, day), None
        sha = rule["sha256"] if rule else None
        if rule:
            try:
                text = check_text(e["id"], rule, published_text(rule["query_id"]) or rule_text(e["id"]))
                if text:
                    result = run(e, text.replace("{{day}}", day))
                else:
                    print(e["id"], day, "published text does not match the rule's hash", file=sys.stderr)
            except RuntimeError as err:
                print(e["id"], day, "query failed:", str(err)[:150], file=sys.stderr)
                if left is not None and isinstance(err, Unavailable):
                    left.append(e["id"])
                    continue
        row, lines = build_row(e, day, sha, result)
        if lines is not None:
            (out / "tx").mkdir(exist_ok=True)
            (out / "tx" / f"{e['id']}.jsonl").write_text("\n".join(lines))
        with path.open("a") as f:
            f.write(dumps(row) + "\n")
    rows = sorted(path.read_text().splitlines(), key=lambda l: json.loads(l)["protocol"].encode()) if path.exists() else []
    if rows:
        path.write_text("\n".join(rows) + "\n")
    return rows


def check_row(row, lines):
    """What a third party can check without Dune: the list hash, and that a complete list re-adds to the amounts."""
    assert sha256("\n".join(lines).encode()).hexdigest() == row["tx_list_sha256"]
    parsed = [json.loads(l) for l in lines]
    if row["tx_list_complete"]:
        assert len({p[0] for p in parsed}) == row["tx_count"]
        for a in row["assets"]:
            assert sum(int(p[2]) for p in parsed if p[1] == a["mint"]) == int(a["raw"])
    else:
        assert len({p[0] for p in parsed}) == 100


def test():
    import tempfile
    q = lambda tx, raw, first=False, total="10", mint="SOL": {
        "tx_id": tx, "mint": mint, "raw": raw, "listed": True, "is_asset": first, "mint_raw": total, "decimals": 1,
        "price": 70.0, "price_time": "t", "price_kind": "dune", "txs": 2, "unpriced_assets": 1}
    end = {k: None for k in q("x", "1")} | {"txs": 0, "unpriced_assets": 0}
    entry = {"id": "1", "sector": "MEV", "effective_from": "2025-11-17", "rules": [{"query_id": 0, "sha256": "x", "effective_from": "2025-11-17"}]}
    row, lines = build_row(entry, "2026-11-28", "x", [q("a", "4", True), q("b", "6"), end])
    assert Decimal(row["revenue_usd"]) == 70 and row["sector"] == "MEV" and not row["missing"] and row["assets_without_price"] == 1
    check_row(row, lines)
    try:
        check_row(row, lines[:1])
        raise SystemExit("a shortened list was accepted")
    except AssertionError:
        pass
    zero, _ = build_row(entry, "2026-11-28", "x", [end])                 # zero is a value
    assert zero["missing"] is False and zero["revenue_usd"] == "0" and zero["tx_count"] == 0
    miss, none = build_row(entry, "2026-11-28", "x", None)               # failure is missing, with no value
    assert miss["missing"] and "revenue_usd" not in miss and none is None
    assert build_row(entry, "2026-11-28", "x", [])[0]["missing"]
    neg, _ = build_row(entry, "2026-11-28", "x", [q("a", "-4", True, "-4"), end])
    assert Decimal(neg["revenue_usd"]) == -28                            # signed, no floor
    for n, complete in ((1000, True), (1001, False)):                    # the limit of a complete list
        sql = [q(f"t{i:04}", "1", i == 0, str(n)) | {"txs": n, "listed": complete or i < 100} for i in range(n if complete else 100)]
        big, big_lines = build_row(entry, "2026-11-28", "x", sql + [end])
        assert big["tx_list_complete"] is complete and len(big_lines) == (n if complete else 100)
        check_row(big, big_lines)
    rules = {"rules": [{"effective_from": "2026-01-01", "sha256": "a"}, {"effective_from": "2026-06-01", "sha256": "b"}]}
    assert rule_in_force(rules, "2026-05-31")["sha256"] == "a" and rule_in_force(rules, "2026-06-01")["sha256"] == "b"
    assert rule_in_force(rules, "2025-12-31") is None
    good = "SELECT 1"
    h = {"sha256": sha256(good.encode()).hexdigest()}
    assert check_text("1", h, good) == good and check_text("1", h, good + " ") is None
    # forced query failure through the whole path: a missing row and no value, and frozen rows are not rewritten
    def boom(e, sql):
        raise RuntimeError("forced")
    with tempfile.TemporaryDirectory() as d:
        e = entry | {"rules": [{"query_id": 0, "sha256": sha256(b"txt").hexdigest(), "effective_from": "2025-11-17"}]}
        global rule_text
        orig, rule_text = rule_text, lambda pid: "txt"
        try:
            rows = build_day([e], "2026-11-28", boom, Path(d))
            assert json.loads(rows[0])["missing"] and "revenue_usd" not in json.loads(rows[0])
            again = build_day([e], "2026-11-28", lambda e, s: [end], Path(d))
            assert again == rows
            # strict: an unreachable service writes no row, the other protocol's row is kept, a later run adds only the absent one
            def down(e, sql):
                if e["id"] == "2":
                    raise Unavailable("forced")
                return [end]
            two, left = [e, e | {"id": "2"}], []
            first = build_day(two, "2026-11-29", down, Path(d) / "s", left=left)
            assert left == ["2"] and [json.loads(r)["protocol"] for r in first] == ["1"]
            later = build_day(two, "2026-11-29", lambda e, s: [end], Path(d) / "s", left=left)
            assert later[0] == first[0] and [json.loads(r)["protocol"] for r in later] == ["1", "2"] and left == ["2"]
            # not strict: the operator accepts the gap and the row is marked missing
            gap = build_day(two, "2026-11-30", down, Path(d) / "g")
            assert [json.loads(r)["missing"] for r in gap] == [False, True]
            # a rejected query is a missing row in both modes
            from dune import Rejected
            def refused(e, sql):
                raise Rejected("forced")
            left = []
            assert json.loads(build_day([e], "2026-12-01", refused, Path(d) / "r", left=left)[0])["missing"] and left == []
        finally:
            rule_text = orig
    assert dumps(row) == dumps(json.loads(dumps(row)))
    assert all(s in SECTORS for s in (entry["sector"],))
    print("rows: all checks passed")


if __name__ == "__main__":
    if sys.argv[1] == "--test":
        test()
    elif sys.argv[1] == "--check-texts":    # compare the text of every published query with its rule's hash
        bad = []
        for e in json.loads((ROOT / "registry/protocols.json").read_text()):
            for r in e["rules"]:
                text = published_text(r["query_id"]) or rule_text(e["id"])
                if check_text(e["id"], r, text) is None:
                    bad.append(f"{e['id']} ({e['name']}): text does not match the rule's hash")
        print(*bad, f"{len(bad)} mismatches", sep="\n")
        sys.exit(bool(bad))
    else:
        from dune import run_sql
        args = [a for a in sys.argv[1:] if a != "--strict"]
        day, only, left = args[0], set(args[1:]), [] if "--strict" in sys.argv else None
        entries = json.loads((ROOT / "registry/protocols.json").read_text())
        build_day(entries, day, lambda e, sql: run_sql(sql)[0], ROOT / "data" / day, only, left)
        if left:
            sys.exit(f"{day} is incomplete: the query service could not be reached for {' '.join(left)}")
