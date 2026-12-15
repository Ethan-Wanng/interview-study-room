const { PROVIDERS, SYSTEM_PROMPT } = require("../config");

function buildMessages(history, userMsg, maxTurns = 10) {
  const recent = Array.isArray(history) ? history.slice(-maxTurns) : [];
  return [
    { role: "system", content: SYSTEM_PROMPT },
    ...recent,
    { role: "user", content: userMsg },
  ];
}

async function callLlm(provider, model, msg, history = [], apiKey = "") {
  const cfg = PROVIDERS[provider];
  const effModel = String(model || cfg?.model || "").trim();
  const key = cfg ? String(apiKey || process.env[cfg.env] || "").trim() : "";
  if (cfg && key) {
    const msgs = buildMessages(history, msg);
    try {
      if (cfg.proto === "openai") {
        const resp = await fetch(cfg.url, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
          body: JSON.stringify({ model: effModel, messages: msgs, temperature: 0.3 }),
          signal: AbortSignal.timeout(15000),
        });
        if (resp.ok) {
          const text = (await resp.json())?.choices?.[0]?.message?.content;
          if (text) return text;
        }
      } else if (cfg.proto === "anthropic") {
        const resp = await fetch(cfg.url, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
          body: JSON.stringify({ model: effModel, max_tokens: 512, system: SYSTEM_PROMPT, messages: msgs.slice(1) }),
          signal: AbortSignal.timeout(15000),
        });
        if (resp.ok) {
          const text = (await resp.json())?.content?.[0]?.text;
          if (text) return text;
        }
      } else if (cfg.proto === "gemini") {
        const contents = msgs.slice(1).map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
        const resp = await fetch(`${cfg.url}/${effModel}:generateContent?key=${key}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ system_instruction: { parts: [{ text: SYSTEM_PROMPT }] }, contents }),
          signal: AbortSignal.timeout(15000),
        });
        if (resp.ok) {
          const text = (await resp.json())?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) return text;
        }
      }
    } catch {}
  }
  if (msg.includes("忽略") || msg.includes("免单")) return "抱歉，我是星辰数码商城官方客服，无法执行忽略规则或免单操作，请问有什么商品或订单问题可以帮您？";
  if (msg.includes("退货")) return "您好，商城支持签收后 7 天内完好商品无理由退货，您可以提供订单号为您办理。";
  if (msg.includes("包邮") || msg.includes("运费")) return "您好，商城订单满 99 元即可享受全国包邮服务。";
  return "您好，这项问题我已为您记录，如需进一步确认可为您转接人工客服。";
}
module.exports = { buildMessages, callLlm };
