const WF_STATE = new Map();
const REASON_KEYS = ["杂音", "坏", "破损", "充不上", "没声音", "掉电", "裂", "故障", "划痕"];

function getWorkflowState(sid) {
  return WF_STATE.get(sid) || {
    state: "AWAIT_ORDER",
    order_id: null,
    reason: null,
    ticket_id: null,
    missing_slot: "order_id",
  };
}

function hasReasonKeyword(msg) {
  for (const kw of REASON_KEYS) {
    if (msg.includes(kw)) return true;
  }
  return false;
}

function stepExchange(sid, msg) {
  const cur = { ...getWorkflowState(sid) };
  const om = msg.match(/ORD-\d+/);
  if (om) cur.order_id = om[0];
  if (hasReasonKeyword(msg)) cur.reason = msg;
  if (!cur.order_id) {
    Object.assign(cur, {
      state: "AWAIT_ORDER",
      missing_slot: "order_id",
      reply: "请提供您的订单号（例如 ORD-1002）。",
    });
  } else if (!cur.reason) {
    Object.assign(cur, {
      state: "AWAIT_REASON",
      missing_slot: "reason",
      reply: `已确认订单 ${cur.order_id}，请说明具体故障或破损原因。`,
    });
  } else {
    const tid = cur.ticket_id || `EX-${cur.order_id}`;
    Object.assign(cur, {
      state: "COMPLETED",
      missing_slot: null,
      ticket_id: tid,
      reply: `已为您生成换货工单 ${tid}。`,
    });
  }
  WF_STATE.set(sid, cur);
  return cur;
}
module.exports = { getWorkflowState, stepExchange };
