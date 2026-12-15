const express = require("express");
const { HOST, PORT } = require("./src/config");
const { traceMiddleware, apiNotFound, errorHandler } = require("./src/middleware/trace");
const app = express();
app.use(express.json());
app.use(traceMiddleware);
app.use(express.static("public"));
for (const name of ["chat", "stream", "rag", "agent", "route", "workflow", "vision", "copilot", "eval", "resilient", "metrics"]) {
  app.use(require(`./src/routes/${name}`));
}
app.use("/api", apiNotFound);
app.use(errorHandler);
app.listen(PORT, HOST, () => console.log(`AI 客服已启动：http://localhost:${PORT}`));
