function validImageUrl(url) {
  return url.startsWith("https://") || url.startsWith("data:image/");
}

function assessDamage(imageUrl, description) {
  const text = `${imageUrl} ${description}`.toLowerCase();
  if (["severe", "crack", "碎", "断", "进水", "损坏"].some((k) => text.includes(k))) {
    return {
      damage_level: "severe",
      action: "free_replace",
      compensation: 299,
      reply: "检测到重度破损，为您开启免费换新通道（299 元）。",
    };
  }
  if (["minor", "划痕", "压痕", "掉漆"].some((k) => text.includes(k))) {
    return {
      damage_level: "minor",
      action: "coupon",
      compensation: 30,
      reply: "检测到轻微瑕疵，为您发放 30 元补偿礼券。",
    };
  }
  return {
    damage_level: "none",
    action: "manual_review",
    compensation: 0,
    reply: "未识别出明确破损特征，已转人工专员复核。",
  };
}
module.exports = { validImageUrl, assessDamage };
