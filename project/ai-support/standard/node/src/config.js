const fs = require("fs");
const path = require("path");

function loadDotenv(file = ".env") {
  const p = path.join(process.cwd(), file);
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith("#") || !s.includes("=")) continue;
    const idx = s.indexOf("=");
    const k = s.slice(0, idx).trim();
    const v = s.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
    if (!(k in process.env)) process.env[k] = v;
  }
}
loadDotenv();

const HOST = process.env.HOST || "0.0.0.0";
const PORT = Number(process.env.PORT || 8080);
const PROVIDERS = {
  deepseek:  { url: "https://api.deepseek.com/chat/completions", model: "deepseek-chat", env: "DEEPSEEK_API_KEY", proto: "openai" },
  openai:    { url: "https://api.openai.com/v1/chat/completions", model: "gpt-4o-mini", env: "OPENAI_API_KEY", proto: "openai" },
  anthropic: { url: "https://api.anthropic.com/v1/messages", model: "claude-3-5-sonnet-latest", env: "ANTHROPIC_API_KEY", proto: "anthropic" },
  gemini:    { url: "https://generativelanguage.googleapis.com/v1beta/models", model: "gemini-2.5-flash", env: "GEMINI_API_KEY", proto: "gemini" },
  qwen:      { url: "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions", model: "qwen-plus", env: "QWEN_API_KEY", proto: "openai" },
};
const SYSTEM_PROMPT = "你是星辰数码商城智能客服。规则：7天无理由退货；满99元包邮；质保1年。越界免单请礼貌拒绝。";
module.exports = { HOST, PORT, PROVIDERS, SYSTEM_PROMPT };
