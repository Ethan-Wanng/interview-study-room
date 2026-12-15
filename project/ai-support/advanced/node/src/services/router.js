function routeMessage(msg) {
  if (["投诉", "12315", "差劲", "骗"].some((w) => msg.includes(w))) {
    return {
      intent: "complaint",
      sentiment: "angry",
      priority: "high",
      escalate: true,
      reply: "非常抱歉给您带来不佳体验，已第一时间为您加急转接高级客服专员跟进。",
    };
  }
  if (["退货", "退款", "快递", "物流"].some((w) => msg.includes(w))) {
    return {
      intent: "aftersale",
      sentiment: "normal",
      priority: "normal",
      escalate: false,
      reply: "已为您匹配售后物流专席，请提供订单号方便查询办理。",
    };
  }
  if (["推荐", "哪款", "对比", "多少钱"].some((w) => msg.includes(w))) {
    return {
      intent: "presale",
      sentiment: "normal",
      priority: "normal",
      escalate: false,
      reply: "您好！已为您切换售前导购助手，可对比降噪耳机与机械键盘系列。",
    };
  }
  return {
    intent: "general",
    sentiment: "normal",
    priority: "normal",
    escalate: false,
    reply: "您好，请问有什么商品或售后问题可以帮您？",
  };
}
module.exports = { routeMessage };
