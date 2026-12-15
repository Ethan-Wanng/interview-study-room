const express = require("express");
const { routeMessage } = require("../services/router");
const router = express.Router();

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// POST http://localhost:8080/api/support/route
// Content-Type: application/json
//
// {
//   "message": "太差劲了，我要打 12315 投诉你们！"
// }
router.post("/api/support/route", (req, res) => {
  const msg = String(req.body?.message ?? "").trim();
  if (!msg) return res.status(400).json({ error: "消息不能为空" });
  res.json(routeMessage(msg));
});
module.exports = router;
