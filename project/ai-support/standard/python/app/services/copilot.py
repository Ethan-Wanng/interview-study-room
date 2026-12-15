import re
from app.guard.pii import mask_pii

def build_handoff(messages: list[dict]) -> dict:
    pii_masked = False
    lines = []
    order_id = None
    for m in messages:
        raw = str(m.get("content", ""))
        om = re.search(r"ORD-\d+", raw)
        if om:
            order_id = om.group(0)
        safe, hit = mask_pii(raw)
        pii_masked = pii_masked or hit
        lines.append(f"{m.get('role', 'user')}: {safe}")
    summary = " | ".join(lines)
    oid_label = order_id or "当前订单"
    return {
        "masked_summary": summary,
        "pii_masked": pii_masked,
        "order_id": order_id,
        "suggested_replies": [
            f"您好，我是高级人工专员，已收到您关于 {oid_label} 的完整反馈，无需重复说明。",
            f"我们正在为您优先加急排查 {oid_label} 的问题，预计 10 分钟内同步处理方案。",
        ],
    }
