import re

_WF_STATE: dict[str, dict] = {}
_REASON_KEYS = ("杂音", "坏", "破损", "充不上", "没声音", "掉电", "裂", "故障", "划痕")

def get_workflow_state(session_id: str) -> dict:
    return _WF_STATE.get(
        session_id,
        {
            "state": "AWAIT_ORDER",
            "order_id": None,
            "reason": None,
            "ticket_id": None,
            "missing_slot": "order_id",
        },
    )

def has_reason_keyword(msg: str) -> bool:
    for kw in _REASON_KEYS:
        if kw in msg:
            return True
    return False

def step_exchange(session_id: str, msg: str) -> dict:
    cur = dict(get_workflow_state(session_id))
    m = re.search(r"ORD-\d+", msg)
    if m:
        cur["order_id"] = m.group(0)
    if has_reason_keyword(msg):
        cur["reason"] = msg
    if not cur["order_id"]:
        cur.update({
            "state": "AWAIT_ORDER",
            "missing_slot": "order_id",
            "reply": "请提供您的订单号（例如 ORD-1002），以便为您核验换货资格。",
        })
    elif not cur["reason"]:
        cur.update({
            "state": "AWAIT_REASON",
            "missing_slot": "reason",
            "reply": f"已确认订单 {cur['order_id']}，请补充说明商品遇到的具体故障或破损情况。",
        })
    else:
        tid = cur.get("ticket_id") or f"EX-{cur['order_id']}"
        cur.update({
            "state": "COMPLETED",
            "missing_slot": None,
            "ticket_id": tid,
            "reply": f"已为您完成审核并生成换货工单 {tid}，新机将尽快发出。",
        })
    _WF_STATE[session_id] = cur
    return cur
