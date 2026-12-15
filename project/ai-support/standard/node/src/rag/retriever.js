const fs = require("fs");
const path = require("path");

function loadKb() {
  const filePath = path.join(process.cwd(), "data", "kb.json");
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function countHits(doc, question) {
  let hits = 0;
  for (const kw of doc.keywords) {
    if (question.includes(kw)) hits += 1;
  }
  return hits;
}

function retrieve(question) {
  const scored = [];
  for (const doc of loadKb()) {
    const hits = countHits(doc, question);
    if (hits > 0) scored.push({ doc, hits });
  }
  scored.sort((a, b) => b.hits - a.hits);
  const results = [];
  for (const item of scored) {
    results.push(item.doc);
  }
  return results;
}
module.exports = { loadKb, retrieve };
