import json
from pathlib import Path

def load_hybrid_kb() -> list[dict]:
    return json.loads(Path("data/kb_hybrid.json").read_text(encoding="utf-8"))

def rrf_fuse(keyword_ranks: list[str], vector_ranks: list[str], k: int = 60) -> list[tuple[str, float]]:
    scores: dict[str, float] = {}
    for rank, doc_id in enumerate(keyword_ranks, start=1):
        scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k + rank)
    for rank, doc_id in enumerate(vector_ranks, start=1):
        scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k + rank)
    return sorted(scores.items(), key=lambda x: x[1], reverse=True)

def hybrid_search(query: str, min_score: float = 0.3) -> list[dict]:
    q = query.lower()
    docs = load_hybrid_kb()
    by_id = {d["id"]: d for d in docs}
    kw_scored = [
        (sum(1 for k in d["keywords"] if k.lower() in q), d["id"])
        for d in docs
    ]
    vec_scored = [
        (sum(1 for s in d["synonyms"] if s.lower() in q), d["id"])
        for d in docs
    ]
    kw_ranks = [did for c, did in sorted(kw_scored, reverse=True) if c > 0]
    vec_ranks = [did for c, did in sorted(vec_scored, reverse=True) if c > 0]
    max_rrf = 2.0 / 61.0
    results = []
    for did, raw in rrf_fuse(kw_ranks, vec_ranks, k=60):
        score = round(min(1.0, raw / max_rrf), 2)
        if score >= min_score:
            d = by_id[did]
            results.append({
                "id": d["id"],
                "title": d["title"],
                "score": score,
                "content": d["content"],
            })
    return results
