const crypto = require("crypto");

function traceMiddleware(req, res, next) {
  const rid = req.header("X-Request-Id") || `req-${crypto.randomUUID().slice(0, 8)}`;
  const start = Date.now();
  res.setHeader("X-Request-Id", rid);
  res.on("finish", () => {
    console.log(`${rid} ${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - start}ms`);
  });
  next();
}

// 接口测试（新建 index.http 粘贴下方请求即可运行）：
// GET http://localhost:8080/api/unknown-endpoint
// X-Request-Id: req-demo-404
function apiNotFound(req, res) {
  res.status(404).json({ error: "接口不存在" });
}

function errorHandler(err, req, res, next) {
  console.error(err);
  res.status(500).json({ error: "服务器内部错误" });
}
module.exports = { traceMiddleware, apiNotFound, errorHandler };
