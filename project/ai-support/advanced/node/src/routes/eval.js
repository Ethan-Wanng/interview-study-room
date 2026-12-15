const express = require("express");
const { loadDefaultCases, runEval } = require("../eval/runner");
const router = express.Router();

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// GET http://localhost:8080/api/support/eval/cases
router.get("/api/support/eval/cases", (req, res) => res.json(loadDefaultCases()));

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// POST http://localhost:8080/api/support/eval
// Content-Type: application/json
//
// {
//   "use_default": true
// }
router.post("/api/support/eval", (req, res) => {
  const cases = req.body?.use_default ? loadDefaultCases() : req.body?.cases;
  if (!Array.isArray(cases) || !cases.length) return res.status(400).json({ error: "评测用例不能为空" });
  res.json(runEval(cases));
});
module.exports = router;
