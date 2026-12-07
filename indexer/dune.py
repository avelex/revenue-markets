"""Dune API client (stdlib only). Reads DUNE_API_KEY from the environment or from .env in the repo root."""
import http.client
import json
import os
import re
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).parent.parent
API = "https://api.dune.com/api/v1"


class Rejected(RuntimeError):
    """The service ran the query, or read the request, and reported it as failed: the row is marked missing."""


class Unavailable(RuntimeError):
    """The service could not be reached or did not finish, and every cause that is not known to be a rejection:
    no row is written, so that a later run creates it (spec: revenue-indexer)."""


def key():
    if os.environ.get("DUNE_API_KEY"):
        return os.environ["DUNE_API_KEY"]
    m = re.search(r"^\s*(?:export\s+)?DUNE_API_KEY\s*=\s*[\"']?([^\s\"']+)", (ROOT / ".env").read_text(), re.M)
    if not m:
        raise SystemExit("DUNE_API_KEY is not set")
    return m.group(1)


def call(method, path, body=None):
    req = urllib.request.Request(API + path, method=method, data=None if body is None else json.dumps(body).encode(),
                                 headers={"X-Dune-API-Key": key(), "Content-Type": "application/json", "User-Agent": "revenue-markets"})
    for attempt in range(4):
        try:
            return json.load(urllib.request.urlopen(req, timeout=120))
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < 3:    # refused before it started, so repeating a POST is safe too
                time.sleep(20)
                continue
            kind = Rejected if e.code == 400 else Unavailable    # 400: the service read the request and refused it
            raise kind(f"{method} {path}: HTTP {e.code} {e.read().decode()[:300]}") from None
        except (OSError, http.client.HTTPException) as e:
            if method != "GET" or attempt == 3:    # a repeated POST would start, and charge for, a second run
                raise Unavailable(f"{method} {path}: {e!r}") from None
            time.sleep(2 ** attempt)


def run_sql(sql, performance="medium", timeout=900):
    """Execute SQL text; returns (rows, credits). Raises Rejected when the service reports the execution as failed,
    Unavailable when it cannot be reached or does not complete in time."""
    ex = call("POST", "/sql/execute", {"sql": sql, "performance": performance})["execution_id"]
    end = time.time() + timeout
    while time.time() < end:
        st = call("GET", f"/execution/{ex}/status")
        if st["state"] == "QUERY_STATE_COMPLETED":
            break
        if st["state"] in ("QUERY_STATE_FAILED", "QUERY_STATE_CANCELLED", "QUERY_STATE_EXPIRED"):
            raise Rejected(f"{st['state']}: {st.get('error')}")
        time.sleep(3)
    else:
        raise Unavailable("timed out waiting for " + ex)
    return fetch_rows(lambda offset: page(ex, offset)), st.get("execution_cost_credits")


def page(ex, offset):
    """Raw text of one page of a completed result. A cut connection returns the part that arrived."""
    req = urllib.request.Request(f"{API}/execution/{ex}/results?limit=5000&offset={offset}",
                                 headers={"X-Dune-API-Key": key(), "User-Agent": "revenue-markets"})
    data = b""
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            while chunk := resp.read(65536):
                data += chunk
    except urllib.error.HTTPError as e:
        if e.code != 429 and e.code < 500:
            raise Unavailable(f"results of {ex}: HTTP {e.code} {e.read().decode()[:300]}") from None
    except http.client.IncompleteRead as e:
        data += e.partial
    except (OSError, http.client.HTTPException):
        pass
    return data.decode(errors="ignore")


def whole_rows(text):
    """The complete rows at the start of a cut page."""
    out, dec = [], json.JSONDecoder()
    m = re.search(r'"rows"\s*:\s*\[\s*', text)
    pos = m.end() if m else len(text)
    while text[pos:pos + 1] == "{":
        try:
            row, pos = dec.raw_decode(text, pos)
        except ValueError:
            break
        out.append(row)
        pos = re.compile(r"\s*,?\s*").match(text, pos).end()
    return out


def fetch_rows(get, tries=6, wait=5):
    """All rows of a result; get(offset) -> page text. Exported bytes are billed, so the rows that arrived before a
    connection was cut are kept and the next request starts after them. Nothing is executed again."""
    rows, failed = [], 0
    while True:
        text = get(len(rows))
        try:
            res = json.loads(text)
        except ValueError:
            got = whole_rows(text)
            rows += got
            failed = 0 if got else failed + 1
            if failed == tries:
                raise Unavailable(f"results cut off {tries} times in a row without a row")
            time.sleep(wait)
            continue
        rows += res["result"]["rows"]
        failed = 0
        if not res.get("next_offset"):
            return rows


def used():
    """Credits used in the current billing period."""
    return max(p["credits_used"] for p in call("POST", "/usage", {})["billing_periods"])


def test():
    data = [{"i": i, "s": 'a"]},{'} for i in range(25)]
    full = lambda off: json.dumps({"result": {"rows": data[off:off + 10]}} | ({"next_offset": off + 10} if off + 10 < 25 else {}))
    asked = []

    def cut(off):
        asked.append(off)
        return full(off)[:120] if len(asked) % 2 else full(off)     # every other download is cut inside a row
    assert fetch_rows(cut, wait=0) == data and len(set(asked)) == len(asked)    # no row is requested twice
    assert fetch_rows(full, wait=0) == data
    try:
        fetch_rows(lambda off: "", wait=0)
        raise SystemExit("a dead connection was accepted")
    except Unavailable:
        pass
    classes()
    print("dune: all checks passed")


def classes():
    """Which failure is a rejection and which leaves the service unreachable, with the network replaced."""
    import io
    global key, time
    real = urllib.request.urlopen, key, time
    answers, posts = [], []

    class Quiet:
        time, sleep = staticmethod(lambda: clock[0]), staticmethod(lambda s: clock.__setitem__(0, clock[0] + s))

    def fake(req, timeout=0):
        posts.append(req.get_method())
        a = answers.pop(0)
        if isinstance(a, BaseException):
            raise a
        return io.BytesIO(json.dumps(a).encode())
    http_error = lambda code: urllib.error.HTTPError("u", code, "x", {}, io.BytesIO(b"body"))
    clock = [0]
    urllib.request.urlopen, key, time = fake, (lambda: "k"), Quiet
    try:
        for first, want in ((http_error(400), Rejected), (http_error(503), Unavailable), (http_error(402), Unavailable),
                            (OSError("down"), Unavailable)):
            answers[:], posts[:] = [first], []
            got = None
            try:
                run_sql("select 1")
            except RuntimeError as e:
                got = type(e)
            assert got is want and posts == ["POST"], (first, got, posts)      # the execution is never sent twice
        answers[:] = [{"execution_id": "x"}, {"state": "QUERY_STATE_FAILED", "error": "syntax"}]
        try:
            run_sql("select 1")
            raise SystemExit("a failed execution was accepted")
        except Rejected:
            pass
        answers[:] = [{"execution_id": "x"}] + [{"state": "QUERY_STATE_EXECUTING"}] * 400
        try:
            run_sql("select 1", timeout=30)
            raise SystemExit("an execution that never completes was accepted")
        except Unavailable:
            pass
        answers[:] = [http_error(429)] * 4                                       # refused before it started, four times
        try:
            run_sql("select 1")
            raise SystemExit("a refused execution was accepted")
        except Unavailable:
            pass
    finally:
        urllib.request.urlopen, key, time = real


if __name__ == "__main__":
    test()
