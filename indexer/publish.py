"""Publish rule texts as public Dune queries and record them in the registry.

python3 indexer/publish.py [protocol id ...]             creates queries for entries without a rule
python3 indexer/publish.py --before-launch [id ...]     replaces the text of existing queries that differ from the rule text

For every registry entry that has rules/<id>.sql and no rule yet: creates a public query whose text is the rule text,
reads the text back from Dune and writes {query_id, sha256, effective_from} into registry/protocols.json. The hash is taken
from the text Dune returns, because that is the text a third party sees. Entries that already have a rule are skipped, so
a rerun creates no duplicates. Creating or changing a query costs no credits.

--before-launch rewrites the rule in place. It is only for the time before the first print: afterwards a changed text needs a
new rule with its own query and effective-from day.
"""
import json
import sys
from hashlib import sha256
from pathlib import Path

from dune import call
from rows import ROOT, published_text, rule_text

REGISTRY = ROOT / "registry/protocols.json"


def save(entries):
    REGISTRY.write_text("[\n" + ",\n".join("  " + json.dumps(e, ensure_ascii=False) for e in entries) + "\n]\n")


if __name__ == "__main__":
    update = "--before-launch" in sys.argv
    only = set(sys.argv[1:]) - {"--before-launch"}
    entries = json.loads(REGISTRY.read_text())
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
        text = rule_text(e["id"])
        qid = call("POST", "/query", {
            "name": f"Revenue rule: {e['name']} ({e['id']})",
            "description": "Daily protocol revenue from chain data, one row per transaction and asset. Parameter day is a UTC date, YYYY-MM-DD.",
            "query_sql": text, "is_private": False,
            "parameters": [{"key": "day", "type": "text", "value": "2026-11-28"}],
        })["query_id"]
        published = call("GET", f"/query/{qid}")["query_sql"]
        e["rules"] = [{"query_id": qid, "sha256": sha256(published.encode()).hexdigest(), "effective_from": e["effective_from"]}]
        save(entries)      # after every query: an interrupted run must not lose an id and create it twice
        print(e["id"], e["name"], qid, "text unchanged" if published == text else "TEXT CHANGED BY DUNE")
