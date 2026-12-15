import json
from pathlib import Path

def load_kb() -> list[dict]:
    return json.loads(Path("data/kb.json").read_text(encoding="utf-8"))

def retrieve(question: str) -> list[dict]:
    scored = []
    for doc in load_kb():
        hits = sum(1 for kw in doc["keywords"] if kw in question)
        if hits > 0:
            scored.append((hits, doc))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [doc for _, doc in scored]
