const express = require("express");
const { validImageUrl, assessDamage } = require("../llm/vision");
const router = express.Router();

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// POST http://localhost:8080/api/support/vision-claim
// Content-Type: application/json
//
// {
//   "order_id": "ORD-1002",
//   "image_url": "https://cdn.example.com/earphone-crack.jpg",
//   "description": "外壳严重碎裂无法开机"
// }
router.post("/api/support/vision-claim", (req, res) => {
  const img = String(req.body?.image_url ?? "").trim();
  if (!validImageUrl(img)) return res.status(400).json({ error: "非法图片地址" });
  res.json(assessDamage(img, String(req.body?.description ?? "")));
});
module.exports = router;
