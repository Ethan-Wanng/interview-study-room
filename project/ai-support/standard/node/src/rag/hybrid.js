const fs = require("fs");
const path = require("path");

function loadHybridKb() {
  const filePath = path.join(process.cwd(), "data", "kb_hybrid.json");
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function rrfFuse(kwRanks, vecRanks, k = 60) {
  const scores = new Map();
  kwRanks.forEach((id, i) => scores.set(id, (scores.get(id) || 0) + 1 / (k + i + 1)));
  vecRanks.forEach((id, i) => scores.set(id, (scores.get(id) || 0) + 1 / (k + i + 1)));
  return [...scores.entries()].sort((a, b) => b[1] - a[1]);
}

function rankByField(docs, field, query) {
  const scored = [];
  for (const doc of docs) {
    let hits = 0;
    for (const word of doc[field]) {
      if (query.includes(word.toLowerCase())) hits += 1;
    }
    if (hits > 0) scored.push({ id: doc.id, hits });
  }
  scored.sort((a, b) => b.hits - a.hits);
  return scored.map((item) => item.id);
}

function hybridSearch(query, minScore = 0.3) {
  const q = String(query).toLowerCase();
  const docs = loadHybridKb();
  const byId = {};
  for (const d of docs) byId[d.id] = d;
  const kwRanks = rankByField(docs, "keywords", q);
  const vecRanks = rankByField(docs, "synonyms", q);
  const maxRrf = 2 / 61;
  const out = [];
  for (const [id, raw] of rrfFuse(kwRanks, vecRanks, 60)) {
    const score = Number(Math.min(1, raw / maxRrf).toFixed(2));
    if (score >= minScore) {
      const d = byId[id];
      out.push({
        id: d.id,
        title: d.title,
        score,
        content: d.content,
      });
    }
  }
  return out;
}
module.exports = { hybridSearch, rrfFuse };
