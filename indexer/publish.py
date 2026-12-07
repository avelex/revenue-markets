"""Publish rule texts as public Dune queries and record them in the registry.

python3 indexer/publish.py [protocol id ...]             creates queries for entries without a rule
python3 indexer/publish.py --before-launch [id ...]     replaces the text of existing queries that differ from the rule text
python3 indexer/publish.py --new-rule <id> <day>        publishes the current rule text as a later rule, in force from <day>
python3 indexer/publish.py --test                       offline self-check

For every registry entry that has rules/<id>.sql and no rule yet: creates a public query whose text is the rule text,
reads the text back from Dune and writes {query_id, sha256, effective_from} into registry/protocols.json. The hash is taken
from the text Dune returns, because that is the text a third party sees. Entries that already have a rule are skipped, so
a rerun creates no duplicates. Creating or changing a query costs no credits.

--before-launch rewrites the rule in place. It is only for the time before the first print: afterwards a changed text needs a
new rule with its own query and effective-from day.

--new-rule appends such a rule. The day must come after the last rule's effective-from day, and no row of the protocol may
exist for it or a later day: that row would keep the earlier rule while the registry claimed the new one.
"""
import json
import sys
import tempfile
from hashlib import sha256
from pathlib import Path

from dune import call
from rows import ROOT, published_text, rule_text

REGISTRY = ROOT / "registry/protocols.json"
DATA = ROOT / "data"


def save(entries):
    REGISTRY.write_text("[\n" + ",\n".join("  " + json.dumps(e, ensure_ascii=False) for e in entries) + "\n]\n")


def new_rule_refusal(entry, day, data):
    """Why a rule of `entry` in force from `day` cannot be added, given the data directory; None when it can."""
    if not entry.get("rules"):
        return "the entry has no rule yet: publish its first rule without --new-rule"
    last = max(r["effective_from"] for r in entry["rules"])
    if day <= last:
        return f"{day} is not after the last rule's effective-from day {last}"
    for path in sorted(data.glob("*/rows.jsonl")):
        if path.parent.name >= day and any(json.loads(l)["protocol"] == entry["id"] for l in path.read_text().splitlines()):
            return f"a row of {entry['id']} exists for {path.parent.name}"
    return None


def create_query(e):
    """Creates the public query of the current rule text. Returns (rule without effective_from, text unchanged)."""
    text = rule_text(e["id"])
    qid = call("POST", "/query", {
        "name": f"Revenue rule: {e['name']} ({e['id']})",
        "description": "Daily protocol revenue from chain data, one row per transaction and asset. Parameter day is a UTC date, YYYY-MM-DD.",
        "query_sql": text, "is_private": False,
        "parameters": [{"key": "day", "type": "text", "value": "2026-11-28"}],
    })["query_id"]
    published = published_text(qid)
    return {"query_id": qid, "sha256": sha256(published.encode()).hexdigest()}, published == text


def test():
    entry = {"id": "7", "rules": [{"query_id": 1, "sha256": "a", "effective_from": "2025-11-17"}]}
    with tempfile.TemporaryDirectory() as d:
        data = Path(d)
        for day, pid in [("2026-12-05", "7"), ("2026-12-06", "8")]:
            (data / day).mkdir()
            (data / day / "rows.jsonl").write_text(json.dumps({"day": day, "protocol": pid}) + "\n")
        assert "no rule" in new_rule_refusal({"id": "7", "rules": []}, "2026-12-07", data)
        assert "not after" in new_rule_refusal(entry, "2025-11-17", data)
        assert new_rule_refusal(entry, "2026-12-05", data) == "a row of 7 exists for 2026-12-05"
        assert new_rule_refusal(entry, "2026-12-04", data) == "a row of 7 exists for 2026-12-05"
        assert new_rule_refusal(entry, "2026-12-06", data) is None       # only another protocol has a row that day
        assert new_rule_refusal(entry, "2026-12-07", data) is None
    print("ok")


if __name__ == "__main__":
    if "--test" in sys.argv:
        test()
        sys.exit()
    entries = json.loads(REGISTRY.read_text())
    if "--new-rule" in sys.argv:
        pid, day = sys.argv[sys.argv.index("--new-rule") + 1:][:2]
        e = next(e for e in entries if e["id"] == pid)
        if why := new_rule_refusal(e, day, DATA):
            sys.exit(f"{pid}: refused: {why}")
        rule, same = create_query(e)
        e["rules"].append(rule | {"effective_from": day})
        save(entries)
        print(e["id"], e["name"], rule["query_id"], day, "text unchanged" if same else "TEXT CHANGED BY DUNE")
        sys.exit()
    update = "--before-launch" in sys.argv
    only = set(sys.argv[1:]) - {"--before-launch"}
    for e in entries:
        if update and e["rules"] and (not only or e["id"] in only):
            rule, text = e["rules"][-1], rule_text(e["id"])
            if published_text(rule["query_id"]) != text:
                call("PATCH", f"/query/{rule['query_id']}", {"query_sql": text})
            published = published_text(rule["query_id"])
            rule["sha256"] = sha256(published.encode()).hexdigest()
            save(entries)
            print(e["id"], e["name"], rule["query_id"], "ok" if published == text else "TEXT CHANGED BY DUNE", flush=True)
        if e["rules"] or (only and e["id"] not in only) or not (ROOT / f"rules/{e['id']}.sql").exists():
            continue
        rule, same = create_query(e)
        e["rules"] = [rule | {"effective_from": e["effective_from"]}]
        save(entries)      # after every query: an interrupted run must not lose an id and create it twice
        print(e["id"], e["name"], rule["query_id"], "text unchanged" if same else "TEXT CHANGED BY DUNE")
