"""Merkle root over the revenue rows of a window (spec: oracle-print, "Merkle tree construction").

Flat binary tree, SHA-256. Leaf = H(0x00 || row bytes), node = H(0x01 || left || right). Leaves are ordered
by day, then protocol id as bytes. A node without a sibling is carried up unchanged.
Run: python3 indexer/merkle.py   (self-check)
"""
from hashlib import sha256


def root(rows):
    """rows: iterable of (day "YYYY-MM-DD", protocol id, published row bytes). Returns the 32-byte root."""
    rows = sorted(rows, key=lambda r: (r[0], r[1].encode()))
    if not rows:
        raise ValueError("no rows")
    keys = [(r[0], r[1]) for r in rows]
    if len(set(keys)) != len(keys):
        raise ValueError("two rows for the same protocol and day")
    level = [sha256(b"\x00" + r[2]).digest() for r in rows]
    while len(level) > 1:
        level = [sha256(b"\x01" + level[i] + level[i + 1]).digest() if i + 1 < len(level) else level[i]
                 for i in range(0, len(level), 2)]
    return level[0]


def demo():
    h = lambda p, b: sha256(p + b).digest()
    a, b, c = b'{"id":"4449","sector":"LAUNCH"}', b'{"id":"5936","sector":"DEX"}', b'{"id":"10","sector":"MEV"}'
    A, B, C = ("2026-11-28", "4449", a), ("2026-11-28", "5936", b), ("2026-11-29", "10", c)
    la, lb, lc = (h(b"\x00", x) for x in (a, b, c))
    ab = h(b"\x01", la + lb)
    assert root([A, B]) == ab == root([B, A])                 # two rows; input order does not matter
    assert root([A, B, C]) == h(b"\x01", ab + lc)             # three rows: third carried up, not duplicated
    assert root([A, B, C]) != h(b"\x01", ab + h(b"\x01", lc + lc))
    changed = ("2026-11-28", "4449", a.replace(b"LAUNCH", b"APPS"))
    assert root([changed, B]) != root([A, B])                 # sector is inside the leaf
    # ids sort as byte strings, not numbers: "10" before "9"
    assert root([("2026-11-28", "9", a), ("2026-11-28", "10", b)]) == h(b"\x01", lb + la)
    for bad in ([], [A, A]):
        try:
            root(bad)
        except ValueError:
            continue
        raise AssertionError("accepted an invalid row set")
    print("merkle: all checks passed")


if __name__ == "__main__":
    demo()
