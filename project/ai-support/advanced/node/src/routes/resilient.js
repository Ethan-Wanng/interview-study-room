const express = require("express");
const { PROVIDERS } = require("../config");
const { lookupOrStore, getStats } = require("../cache/semantic");
const { callLlm } = require("../llm/gateway");
const router = express.Router();

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// POST http://localhost:8080/api/support/smart-chat
// Content-Type: application/json
//
// {
//   "message": "商城支持几天无理由退货？",
//   "primary_provider": "deepseek",
//   "simulate_primary_down": false
// }
router.post("/api/support/smart-chat", async (req, res) => {
  const msg = String(req.body?.message ?? "").trim();
  if (!msg) return res.status(400).json({ error: "消息不能为空" });
  const primary = String(req.body?.primary_provider ?? "deepseek");
  const down = Boolean(req.body?.simulate_primary_down);
  let providerUsed = down ? "qwen" : primary;
  let fallbackUsed = down;
  const { reply, hit } = await lookupOrStore(msg, async () => {
    try {
      const model = PROVIDERS[providerUsed]?.model || PROVIDERS.deepseek.model;
      return await callLlm(providerUsed, model, msg);
    } catch {
      providerUsed = "qwen";
      fallbackUsed = true;
      return await callLlm("qwen", PROVIDERS.qwen.model, msg);
    }
  });
  res.json({ reply, cache_hit: hit, provider_used: hit ? "cache" : providerUsed, fallback_used: hit ? false : fallbackUsed });
});

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// GET http://localhost:8080/api/support/cache-stats
router.get("/api/support/cache-stats", (req, res) => res.json(getStats()));
module.exports = router;
