const express = require("express");
const { loadKb, retrieve } = require("../rag/retriever");
const { hybridSearch } = require("../rag/hybrid");
const router = express.Router();

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// GET http://localhost:8080/api/support/kb
router.get("/api/support/kb", (req, res) => res.json(loadKb()));

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// POST http://localhost:8080/api/support/rag
// Content-Type: application/json
//
// {
//   "question": "买完耳机怎么开发票报销？"
// }
router.post("/api/support/rag", (req, res) => {
  const q = String(req.body?.question ?? "").trim();
  if (!q) return res.status(400).json({ error: "问题不能为空" });
  const hits = retrieve(q);
  if (!hits.length) {
    return res.json({ reply: "抱歉，商城知识库暂未收录该问题，已为您准备转接人工客服。", sources: [], transfer_human: true });
  }
  return res.json({ reply: `根据《${hits[0].title}》：${hits[0].content}`, sources: hits.map((d) => d.id), transfer_human: false });
});

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// POST http://localhost:8080/api/support/hybrid-search
// Content-Type: application/json
//
// {
//   "query": "耳机左耳没声音怎么处理",
//   "min_score": 0.3
// }
router.post("/api/support/hybrid-search", (req, res) => {
  const query = String(req.body?.query ?? "").trim();
  if (!query) return res.status(400).json({ error: "查询词不能为空" });
  const minScore = Number(req.body?.min_score ?? 0.3);
  const results = hybridSearch(query, minScore);
  res.json({ results, transfer_human: results.length === 0 });
});
module.exports = router;
