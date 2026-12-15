const { ORDERS } = require("../store/order");

function runOrderTool(msg, orderId) {
  const ord = ORDERS[orderId];
  if (!ord) {
    return {
      tool_used: "query_order",
      allowed: false,
      ticket_id: null,
      reply: `未查到订单 ${orderId}`,
    };
  }
  if (msg.includes("退货")) {
    if (ord.days_since_delivery <= 7) {
      const tid = `RF-${orderId}`;
      return {
        tool_used: "create_return",
        allowed: true,
        ticket_id: tid,
        reply: `已为 ${orderId} 生成退货工单 ${tid}。`,
      };
    }
    return {
      tool_used: "create_return",
      allowed: false,
      ticket_id: null,
      reply: `抱歉，${orderId} 已签收超过 7 天，无法自助退货。`,
    };
  }
  return {
    tool_used: "query_order",
    allowed: true,
    ticket_id: null,
    reply: `订单 ${orderId}（${ord.item}）状态：${ord.status}。`,
  };
}
module.exports = { runOrderTool };
