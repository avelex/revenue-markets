"""The daily run (spec: daily-operations): every due data day, oldest first, from chain data to the page.

python3 indexer/daily.py                 run it; needs DUNE_API_KEY and the operator keys (REM_KEYS or onchain/.keys/)
python3 indexer/daily.py --dry-run       list the due days and their steps; no query, no transaction, no file
python3 indexer/daily.py --from 2026-12-03    start at that day, giving up the days before it
    --max-days 3   --credit-cap 3600   --no-push (commit locally only)
python3 indexer/daily.py --test

Per day: records, index, check, commit and push data/<day>, print, pointer, commit and push the pointer, keeper.
It stops at the first step that fails. Every step is safe to repeat, so the next run continues from there.
"""
import json
import os
import subprocess
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).parent.parent
STEPS = ("records", "index", "check", "publish files", "print", "pointer", "publish pointer", "keeper")


def due(pointer, today, first=None, max_days=3):
    """Data days after `pointer` up to two days before `today` (sector-index, "Data lag"), oldest first, at most
    `max_days`. `first` starts later and so gives up the days before it; it never starts earlier."""
    start = max(d for d in ((date.fromisoformat(pointer) + timedelta(1)).isoformat(), first) if d)
    last = date.fromisoformat(today) - timedelta(2)
    days = []
    while len(days) < max_days and date.fromisoformat(start) + timedelta(len(days)) <= last:
        days.append((date.fromisoformat(start) + timedelta(len(days))).isoformat())
    return days


def run(days, step, before=lambda day: None, say=print):
    """Runs every step of every day in order. step(day, name) and before(day) return None, or the reason they failed.
    Returns None, or "<day>: <step> failed: <reason>" for the first failure; nothing after it runs."""
    for day in days:
        why = before(day)
        if why:
            return f"{day}: stopped before its first step: {why}"
        for name in STEPS:
            say(f"{day}  {name}")
            why = step(day, name)
            if why:
                return f"{day}: {name} failed: {why}"
    return None


def sh(cmd, cwd=ROOT, env=None):
    """Runs a command with its output shown; None, or why it failed."""
    code = subprocess.run(cmd, cwd=cwd, env={**os.environ, **(env or {})}).returncode
    return None if code == 0 else f"`{' '.join(cmd)}` exited with {code}"


def git(*args, root=ROOT):
    return subprocess.run(["git", *args], cwd=root, capture_output=True, text=True)


def publish(path, message, root=ROOT, push=True):
    """Commits `path` (under data/) and pushes. Refuses when anything staged is outside data/. Nothing to commit is
    not a failure: the step was done by an earlier run. A rejected push is rebased and tried once more."""
    if not path.startswith("data/"):
        return f"{path} is not under data/"
    if git("add", "--", path, root=root).returncode:
        return f"git add {path} failed"
    staged = git("diff", "--cached", "--name-only", root=root).stdout.split()
    outside = [f for f in staged if not f.startswith("data/")]
    if outside:
        return "files outside data/ are staged: " + " ".join(outside)
    if staged and git("commit", "-m", message, root=root).returncode:
        return "git commit failed"
    if not push:
        return None
    for attempt in range(2):
        p = git("push", root=root)
        if p.returncode == 0:
            return None
        if attempt == 0 and git("pull", "--rebase", root=root).returncode:
            break
    return "git push failed: " + p.stderr.strip()[-200:]


def records_complete(day):
    """Whether every registered protocol of the day has its row, so that the day needs no query."""
    path = ROOT / "data" / day / "rows.jsonl"
    have = {json.loads(l)["protocol"] for l in path.read_text().splitlines()} if path.exists() else set()
    entries = json.loads((ROOT / "registry/protocols.json").read_text())
    return all(e["id"] in have for e in entries if e["effective_from"] <= day)


def real_step(day, name, push=True):
    py = [sys.executable]
    if name == "records":
        return None if records_complete(day) else sh(py + ["indexer/rows.py", "--strict", day])
    if name == "index":     # an index file that already equals the records is kept: rebuilding it would refetch history
        from index import check
        return None if not check(day) else sh(py + ["indexer/index.py", day])
    if name == "check":
        return sh(py + ["indexer/index.py", "--check", day])
    if name == "publish files":
        return publish(f"data/{day}", f"data: revenue records and index of {day}", push=push)
    if name == "print":
        return sh(["pnpm", "--dir", "frontend", "ops:publish"], env={"REM_DAY": day})
    if name == "pointer":
        return sh(py + ["indexer/index.py", "--latest", day])
    if name == "publish pointer":
        return publish("data/latest.json", f"data: latest data day is {day}", push=push)
    if name == "keeper":
        return sh(["pnpm", "--dir", "frontend", "ops:keep"])
    raise ValueError(name)


def over_cap(day, cap, used=None):
    """Why the day must not start: the credits used in the billing period exceed the cap. A day whose records all
    exist runs no query and is not checked."""
    if records_complete(day):
        return None
    if used is None:
        from dune import used
    u = used()
    return f"{u:.0f} query credits used, cap {cap}" if u > cap else None


def test():
    import tempfile
    assert due("2026-12-01", "2026-12-05") == ["2026-12-02", "2026-12-03"]
    assert due("2026-12-03", "2026-12-05") == [] and due("2026-12-04", "2026-12-05") == []          # nothing due
    assert due("2026-11-30", "2026-12-07") == ["2026-12-01", "2026-12-02", "2026-12-03"]            # five due, three taken
    assert due("2026-12-01", "2026-12-05", first="2026-12-03") == ["2026-12-03"]                    # 12-02 given up
    assert due("2026-12-01", "2026-12-05", first="2026-11-20") == ["2026-12-02", "2026-12-03"]      # never earlier
    assert due("2026-12-30", "2027-01-03") == ["2026-12-31", "2027-01-01"]

    done = []
    ok = lambda day, name: done.append((day, name))
    assert run(["a", "b"], ok, say=lambda s: None) is None and done == [(d, s) for d in "ab" for s in STEPS]
    done.clear()
    stop = lambda day, name: done.append((day, name)) or ("guard" if (day, name) == ("a", "print") else None)
    assert run(["a", "b"], stop, say=lambda s: None) == "a: print failed: guard"
    assert done == [("a", s) for s in STEPS[:5]]                    # no pointer, no keeper, no later day
    done.clear()
    assert run(["a"], ok, before=lambda day: "9000 query credits used, cap 3600", say=lambda s: None).startswith("a: stopped before")
    assert done == []                                               # the cap stops the day before any step
    assert run([], ok, say=lambda s: None) is None and done == []

    with tempfile.TemporaryDirectory() as tmp:
        root, origin = Path(tmp) / "work", Path(tmp) / "origin.git"
        g = lambda *a: git(*a, root=root)
        subprocess.run(["git", "init", "-q", "--bare", "-b", "main", str(origin)], check=True)
        subprocess.run(["git", "init", "-q", "-b", "main", str(root)], check=True)
        for k, v in (("user.name", "t"), ("user.email", "t@example.invalid"), ("commit.gpgsign", "false")):
            g("config", k, v)
        g("remote", "add", "origin", str(origin))
        (root / "README").write_text("x\n")
        g("add", "README"), g("commit", "-m", "start"), g("push", "-u", "origin", "main")
        (root / "data/2026-12-01").mkdir(parents=True)
        (root / "data/2026-12-01/rows.jsonl").write_text("{}\n")
        (root / "code.py").write_text("stray\n")                    # unstaged files elsewhere do not matter
        assert publish("data/2026-12-01", "data: day", root=root) is None
        assert g("show", "--name-only", "--format=", "HEAD").stdout.split() == ["data/2026-12-01/rows.jsonl"]
        assert g("rev-parse", "HEAD").stdout == git("rev-parse", "main", root=origin).stdout        # pushed
        head = g("rev-parse", "HEAD").stdout
        assert publish("data/2026-12-01", "data: day", root=root) is None and g("rev-parse", "HEAD").stdout == head   # repeat
        (root / "data/latest.json").write_text('{"data_day": "2026-12-01"}\n')
        g("add", "code.py")                                         # staged outside data/: refused, nothing committed
        assert publish("data/latest.json", "data: pointer", root=root).startswith("files outside data/ are staged: code.py")
        assert g("rev-parse", "HEAD").stdout == head
        assert publish("frontend/src", "x", root=root) == "frontend/src is not under data/"
        g("reset", "-q")
        assert publish("data/latest.json", "data: pointer", root=root, push=False) is None          # --no-push
        assert g("rev-parse", "HEAD").stdout != git("rev-parse", "main", root=origin).stdout
    assert over_cap("2026-11-30", 3600, used=lambda: 9000) is None  # records exist: no query, no check
    assert over_cap("2099-01-01", 3600, used=lambda: 3601) == "3601 query credits used, cap 3600"
    assert over_cap("2099-01-01", 3600, used=lambda: 3600) is None
    print("daily: all checks passed")


if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).parent))
    args = sys.argv[1:]
    if "--test" in args:
        test()
        sys.exit()
    value = lambda flag, default=None: args[args.index(flag) + 1] if flag in args else default
    pointer = json.loads((ROOT / "data/latest.json").read_text())["data_day"]
    today = datetime.now(timezone.utc).date().isoformat()
    days = due(pointer, today, value("--from"), int(value("--max-days", 3)))
    print(f"pointer {pointer}, today {today} UTC, due: {' '.join(days) or 'nothing'}")
    if "--dry-run" in args:
        for d in days:
            print(f"{d}  would run: {', '.join(STEPS)}" + ("" if records_complete(d) else "  (records need queries)"))
        sys.exit()
    cap, push = float(value("--credit-cap", 3600)), "--no-push" not in args
    problem = run(days, lambda day, name: real_step(day, name, push), lambda day: over_cap(day, cap))
    if problem:
        sys.exit("daily run stopped. " + problem + "\nEverything before it is in place; the next run continues from this step."
                 "\nIf the day cannot be finished: an admin override for a guard refusal, `--from <later day>` to give the day up,"
                 " or `rows.py <day>` without --strict to accept unreachable queries as missing.")
    print("daily run finished")
