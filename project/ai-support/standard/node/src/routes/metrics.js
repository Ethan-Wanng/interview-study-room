const crypto = require("crypto");
const express = require("express");
const { recordRequest, snapshot } = require("../middleware/metrics");
const { retrieve } = require("../rag/retriever");
const router = express.Router();

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// GET http://localhost:8080/api/support/metrics
router.get("/api/support/metrics", (req, res) => res.json(snapshot()));

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// POST http://localhost:8080/api/support/trace-chat
// Content-Type: application/json
// X-Trace-Id: trace-demo-001
//
// {
//   "message": "买完耳机怎么开发票报销？"
// }
router.post("/api/support/trace-chat", (req, res) => {
  const msg = String(req.body?.message ?? "").trim();
  if (!msg) return res.status(400).json({ error: "消息不能为空" });
  const t0 = Date.now();
  const tid = req.header("X-Trace-Id") || `trace-${crypto.randomUUID().slice(0, 8)}`;
  const hits = retrieve(msg);
  const transferred = hits.length === 0;
  const reply = hits.length ? `根据《${hits[0].title}》：${hits[0].content}` : "抱歉暂未查到相关政策，已转接人工客服。";
  recordRequest(transferred);
  res.setHeader("X-Trace-Id", tid);
  res.json({ reply, trace_id: tid, transfer_human: transferred, latency_ms: Date.now() - t0 });
});
module.exports = router;
