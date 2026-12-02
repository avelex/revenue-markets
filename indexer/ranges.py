"""Range form of the rules: one query per rule returning, per day, revenue in USD, native amounts and counts (no lists).

Used for verification and for the index history. Exported bytes are billed, so nothing else is fetched.
"""
import re
import sys

from dune import run_sql, used
from rows import ROOT

# ponytail: no price list here, so listed staking tokens read zero; add it if a range run is needed for them
TAIL = """
, px AS (
  SELECT CAST(timestamp AS date) AS day, contract_address_varchar AS mint, max_by(price, timestamp) AS price,
         max_by(decimals, timestamp) AS decimals
  FROM prices.minute
  WHERE blockchain = 'solana' AND timestamp >= TIMESTAMP '{from} 00:00:00 UTC'
    AND timestamp < TIMESTAMP '{to} 00:00:00 UTC' + INTERVAL '1' DAY AND hour(timestamp) = 23
  GROUP BY 1, 2
)
SELECT CAST(t.day AS varchar) AS day, SUM(CAST(t.raw AS double) / pow(10, p.decimals) * p.price) AS usd,
       COUNT(DISTINCT IF(p.price IS NULL, NULL, t.mint)) AS assets, COUNT(DISTINCT IF(p.price IS NULL, t.mint)) AS unpriced,
       COUNT(DISTINCT IF(p.price IS NULL, NULL, t.tx_id)) AS txs
FROM tx t LEFT JOIN px p ON p.day = CAST(t.day AS date) AND p.mint = t.mint
GROUP BY 1 ORDER BY 1
"""


def to_range(body, first, last):
    b = body.replace("block_month = date_trunc('month', DATE '{{day}}')",
                     f"block_month BETWEEN date_trunc('month', DATE '{first}') AND date_trunc('month', DATE '{last}')")
    b = re.sub(r"(\w*block_date\w*) = DATE '\{\{day\}\}'", rf"\1 BETWEEN DATE '{first}' AND DATE '{last}'", b)
    b = b.replace("< TIMESTAMP '{{day}} 00:00:00' + INTERVAL '1' DAY", f"< TIMESTAMP '{last} 00:00:00' + INTERVAL '1' DAY")
    b = b.replace(">= TIMESTAMP '{{day}} 00:00:00'", f">= TIMESTAMP '{first} 00:00:00'")
    if "{{day}}" in b:
        raise ValueError("day filter not in the standard form: " + b[b.index("{{day}}") - 60:][:100])
    return b


def range_sql(pid, first, last):
    return to_range((ROOT / f"rules/{pid}.sql").read_text(), first, last) + TAIL.replace("{from}", first).replace("{to}", last)


def budget(cap):
    u = used()
    if u > cap:
        sys.exit(f"stopped: {u:.0f} credits used, cap {cap}")
    return u
