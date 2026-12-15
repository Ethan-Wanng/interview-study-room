const express = require("express");
const { buildHandoff } = require("../services/copilot");
const router = express.Router();

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// POST http://localhost:8080/api/support/copilot/handoff
// Content-Type: application/json
//
// {
//   "messages": [
//     { "role": "user", "content": "我的订单 ORD-1002 坏了，电话 13812345678，快联系我！" },
//     { "role": "assistant", "content": "正在为您转接高级人工专员。" }
//   ]
// }
router.post("/api/support/copilot/handoff", (req, res) => {
  const msgs = req.body?.messages;
  if (!Array.isArray(msgs) || !msgs.length) return res.status(400).json({ error: "消息列表不能为空" });
  res.json(buildHandoff(msgs));
});
module.exports = router;
