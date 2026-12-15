import json
from pathlib import Path

def load_hybrid_kb() -> list[dict]:
    return json.loads(Path("data/kb_hybrid.json").read_text(encoding="utf-8"))

def get_score(item: tuple[str, float]) -> float:
    return item[1]

def rrf_fuse(keyword_ranks: list[str], vector_ranks: list[str], k: int = 60) -> list[tuple[str, float]]:
    scores: dict[str, float] = {}
    for rank, doc_id in enumerate(keyword_ranks, start=1):
        scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k + rank)
    for rank, doc_id in enumerate(vector_ranks, start=1):
        scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k + rank)
    return sorted(scores.items(), key=get_score, reverse=True)

def rank_by_field(docs: list[dict], field: str, query: str) -> list[str]:
    scored = []
    for doc in docs:
        hits = 0
        for word in doc[field]:
            if word.lower() in query:
                hits += 1
        if hits > 0:
            scored.append((hits, doc["id"]))
    scored.sort(reverse=True)
    return [doc_id for _, doc_id in scored]

def hybrid_search(query: str, min_score: float = 0.3) -> list[dict]:
    q = query.lower()
    docs = load_hybrid_kb()
    by_id = {}
    for d in docs:
        by_id[d["id"]] = d
    kw_ranks = rank_by_field(docs, "keywords", q)
    vec_ranks = rank_by_field(docs, "synonyms", q)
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
