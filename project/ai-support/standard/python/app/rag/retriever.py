import json
from pathlib import Path

def load_kb() -> list[dict]:
    return json.loads(Path("data/kb.json").read_text(encoding="utf-8"))

def count_hits(doc: dict, question: str) -> int:
    hits = 0
    for kw in doc["keywords"]:
        if kw in question:
            hits += 1
    return hits

def get_hits(item: tuple[int, dict]) -> int:
    return item[0]

def retrieve(question: str) -> list[dict]:
    scored = []
    for doc in load_kb():
        hits = count_hits(doc, question)
        if hits > 0:
            scored.append((hits, doc))
    scored.sort(key=get_hits, reverse=True)
    results = []
    for _, doc in scored:
        results.append(doc)
    return results
