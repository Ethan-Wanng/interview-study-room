const express = require("express");
const { PROVIDERS } = require("../config");
const { replyInSession } = require("../services/chat");
const router = express.Router();

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// GET http://localhost:8080/api/health
router.get("/api/health", (req, res) => res.json({ status: "ok", service: "ai-support" }));

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// GET http://localhost:8080/api/providers
router.get("/api/providers", (req, res) => res.json(Object.entries(PROVIDERS).map(([id, v]) => ({ id, model: v.model }))));

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// POST http://localhost:8080/api/support/chat
// Content-Type: application/json
//
// {
//   "session_id": "s-1001",
//   "message": "我的订单是 ORD-1001，帮我记一下",
//   "provider": "deepseek",
//   "model": "deepseek-chat",
//   "api_key": ""
// }
router.post("/api/support/chat", async (req, res) => {
  const msg = String(req.body?.message ?? "").trim();
  const provider = String(req.body?.provider ?? "deepseek");
  if (!msg) return res.status(400).json({ error: "消息不能为空" });
  if (!PROVIDERS[provider]) return res.status(400).json({ error: "不支持的 AI 提供商" });
  const model = String(req.body?.model || PROVIDERS[provider].model);
  const sid = String(req.body?.session_id ?? "default");
  const apiKey = String(req.body?.api_key ?? "").trim();
  const reply = await replyInSession(sid, provider, model, msg, apiKey);
  res.json({ reply, provider, model });
});
module.exports = router;
