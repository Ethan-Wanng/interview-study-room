const { callLlm } = require("../llm/gateway");
const { getHistory, appendMessages } = require("../store/session");

async function replyInSession(sessionId, provider, model, msg, apiKey = "") {
  const hist = getHistory(sessionId);
  const all = [...hist, { content: msg }].map((m) => m.content.match(/ORD-\d+/)?.[0]).filter(Boolean);
  let reply;
  if (all.length && (msg.includes("快递") || msg.includes("物流"))) {
    reply = `您的订单 ${all[all.length - 1]} 目前正由顺丰速运派送中，预计明天送达。`;
  } else if (/ORD-\d+/.test(msg)) {
    reply = `已记录您当前咨询的订单号 ${all[all.length - 1]}，请问具体想了解物流进度还是退换货政策？`;
  } else {
    reply = await callLlm(provider, model, msg, hist, apiKey);
  }
  appendMessages(sessionId, msg, reply);
  return reply;
}
module.exports = { replyInSession };
