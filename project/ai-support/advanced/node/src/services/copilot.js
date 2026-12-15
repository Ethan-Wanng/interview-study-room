const { maskPii } = require("../guard/pii");
function buildHandoff(messages) {
  let piiMasked = false;
  let orderId = null;
  const lines = [];
  for (const m of messages) {
    const raw = String(m?.content ?? "");
    const om = raw.match(/ORD-\d+/);
    if (om) orderId = om[0];
    const { masked, hit } = maskPii(raw);
    if (hit) piiMasked = true;
    lines.push(`${m?.role || "user"}: ${masked}`);
  }
  const label = orderId || "当前订单";
  return {
    masked_summary: lines.join(" | "),
    pii_masked: piiMasked,
    order_id: orderId,
    suggested_replies: [
      `您好，我是人工专员，已接收您关于 ${label} 的记录，无需重新口述。`,
      `正在加急为您排查 ${label} 问题，稍后立即向您同步进度。`,
    ],
  };
}
module.exports = { buildHandoff };
