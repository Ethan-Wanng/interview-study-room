const fs = require("fs");
const path = require("path");

function loadKb() {
  const filePath = path.join(process.cwd(), "data", "kb.json");
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function retrieve(question) {
  return loadKb()
    .map((doc) => ({
      doc,
      hits: doc.keywords.filter((kw) => question.includes(kw)).length,
    }))
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .map((x) => x.doc);
}
module.exports = { loadKb, retrieve };
