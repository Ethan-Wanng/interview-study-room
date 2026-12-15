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

function hybridSearch(query, minScore = 0.3) {
  const q = String(query).toLowerCase();
  const docs = loadHybridKb();
  const byId = Object.fromEntries(docs.map((d) => [d.id, d]));
  const kwRanks = docs
    .map((d) => ({
      id: d.id,
      c: d.keywords.filter((k) => q.includes(k.toLowerCase())).length,
    }))
    .filter((x) => x.c > 0)
    .sort((a, b) => b.c - a.c)
    .map((x) => x.id);
  const vecRanks = docs
    .map((d) => ({
      id: d.id,
      c: d.synonyms.filter((s) => q.includes(s.toLowerCase())).length,
    }))
    .filter((x) => x.c > 0)
    .sort((a, b) => b.c - a.c)
    .map((x) => x.id);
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
