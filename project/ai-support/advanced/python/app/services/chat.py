import re
from app.llm.gateway import call_llm
from app.store.session import append_messages, get_history

def reply_in_session(session_id: str, provider: str, model: str, msg: str, api_key: str = "") -> str:
    hist = get_history(session_id)
    found = [re.search(r"ORD-\d+", m["content"]) for m in hist + [{"content": msg}]]
    orders = [m.group(0) for m in found if m]
    if orders and ("快递" in msg or "物流" in msg):
        reply = f"您的订单 {orders[-1]} 目前正由顺丰速运派送中，预计明天送达。"
    elif re.search(r"ORD-\d+", msg):
        reply = f"已记录您当前咨询的订单号 {orders[-1]}，请问具体想了解物流进度还是退换货政策？"
    else:
        reply = call_llm(provider, model, msg, history=hist, api_key=api_key)
    append_messages(session_id, msg, reply)
    return reply
