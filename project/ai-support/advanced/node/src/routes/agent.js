const express = require("express");
const { USER_CFG } = require("../store/order");
const { runOrderTool } = require("../tools/order");
const router = express.Router();

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// POST http://localhost:8080/api/support/user-config
// Content-Type: application/json
//
// {
//   "is_guest": false,
//   "user_id": "alice",
//   "provider": "deepseek",
//   "api_key": "",
//   "daily_limit": 50
// }
router.post("/api/support/user-config", (req, res) => {
  if (req.body?.is_guest) return res.status(403).json({ error: "游客模式禁止更换 API Key" });
  const uid = String(req.body?.user_id ?? "").trim();
  if (!uid) return res.status(400).json({ error: "缺少 user_id" });
  USER_CFG.set(uid, { provider: req.body?.provider || "deepseek", api_key: req.body?.api_key || "", daily_limit: Number(req.body?.daily_limit ?? 50), used: 0 });
  res.json({ saved: true, user_id: uid, provider: USER_CFG.get(uid).provider });
});

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// POST http://localhost:8080/api/support/agent
// Content-Type: application/json
//
// {
//   "user_id": "alice",
//   "message": "我要把 ORD-1002 退货"
// }
router.post("/api/support/agent", (req, res) => {
  const uid = String(req.body?.user_id ?? "guest");
  const msg = String(req.body?.message ?? "").trim();
  if (!msg) return res.status(400).json({ error: "消息不能为空" });
  const cfg = USER_CFG.get(uid);
  const provider = cfg ? cfg.provider : "deepseek";
  if (cfg) {
    if (cfg.used >= cfg.daily_limit) return res.status(429).json({ error: "已超过今日自设调用上限" });
    cfg.used += 1;
  }
  const oid = msg.match(/ORD-\d+/)?.[0] || "";
  const out = oid ? runOrderTool(msg, oid) : { tool_used: null, allowed: true, ticket_id: null, reply: "请提供订单号。" };
  res.json({ ...out, provider, order_id: oid });
});
module.exports = router;
