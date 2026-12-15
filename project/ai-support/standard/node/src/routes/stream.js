const express = require("express");
const { PROVIDERS } = require("../config");
const { replyInSession } = require("../services/chat");
const { getHistory, clearSession } = require("../store/session");
const router = express.Router();

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// POST http://localhost:8080/api/support/stream
// Content-Type: application/json
//
// {
//   "session_id": "s-1001",
//   "message": "刚才那个订单发什么快递？",
//   "provider": "deepseek",
//   "model": "deepseek-chat",
//   "api_key": ""
// }
router.post("/api/support/stream", async (req, res) => {
  const msg = String(req.body?.message ?? "").trim();
  if (!msg) return res.status(400).json({ error: "消息不能为空" });
  const sid = String(req.body?.session_id ?? "default");
  const provider = String(req.body?.provider ?? "deepseek");
  const model = String(req.body?.model || PROVIDERS[provider]?.model || "deepseek-chat");
  const apiKey = String(req.body?.api_key ?? "").trim();
  const fullReply = await replyInSession(sid, provider, model, msg, apiKey);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  for (let i = 0; i < fullReply.length; i += 4) {
    res.write(`data: ${JSON.stringify({ delta: fullReply.slice(i, i + 4) })}\n\n`);
  }
  res.end("data: [DONE]\n\n");
});

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// GET http://localhost:8080/api/support/sessions/s-1001
router.get("/api/support/sessions/:sid", (req, res) => res.json({ session_id: req.params.sid, messages: getHistory(req.params.sid) }));

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// DELETE http://localhost:8080/api/support/sessions/s-1001
router.delete("/api/support/sessions/:sid", (req, res) => { clearSession(req.params.sid); res.json({ deleted: true }); });
module.exports = router;
