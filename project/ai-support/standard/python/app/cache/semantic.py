import re

_CACHE: dict[str, str] = {}
_STATS = {"hits": 0, "misses": 0}

def normalize_query(q: str) -> str:
    return re.sub(r"[？?！!。，,\s]+", "", q.lower())

def is_personal_query(q: str) -> bool:
    return bool(re.search(r"ORD-\d+|1[3-9]\d{9}", q))

def lookup_or_store(q: str, compute_fn) -> tuple[str, bool]:
    if is_personal_query(q):
        _STATS["misses"] += 1
        return compute_fn(), False
    key = normalize_query(q)
    if key in _CACHE:
        _STATS["hits"] += 1
        return _CACHE[key], True
    _STATS["misses"] += 1
    ans = compute_fn()
    _CACHE[key] = ans
    return ans, False

def stats() -> dict:
    return dict(_STATS)
