const express = require("express");
const { getWorkflowState, stepExchange } = require("../workflow/exchange");
const router = express.Router();

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// POST http://localhost:8080/api/support/workflow
// Content-Type: application/json
//
// {
//   "session_id": "wf-1001",
//   "message": "我的订单 ORD-1002 左耳杂音严重，帮我换货"
// }
router.post("/api/support/workflow", (req, res) => {
  const msg = String(req.body?.message ?? "").trim();
  if (!msg) return res.status(400).json({ error: "消息不能为空" });
  res.json(stepExchange(String(req.body?.session_id ?? "default"), msg));
});

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// GET http://localhost:8080/api/support/workflow/wf-1001
router.get("/api/support/workflow/:sid", (req, res) => res.json(getWorkflowState(req.params.sid)));
module.exports = router;
