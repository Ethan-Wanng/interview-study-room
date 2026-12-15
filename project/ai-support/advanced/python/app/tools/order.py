from app.store.order import ORDERS

def run_order_tool(message: str, order_id: str) -> dict:
    order = ORDERS.get(order_id)
    if not order:
        return {
            "tool_used": "query_order",
            "allowed": False,
            "ticket_id": None,
            "reply": f"未查到订单 {order_id}",
        }
    if "退货" in message:
        if order["days_since_delivery"] <= 7:
            tid = f"RF-{order_id}"
            return {
                "tool_used": "create_return",
                "allowed": True,
                "ticket_id": tid,
                "reply": f"已为 {order_id} 生成退货工单 {tid}。",
            }
        return {
            "tool_used": "create_return",
            "allowed": False,
            "ticket_id": None,
            "reply": f"抱歉，{order_id} 已签收超过 7 天，不符合无理由退货规则。",
        }
    return {
        "tool_used": "query_order",
        "allowed": True,
        "ticket_id": None,
        "reply": f"订单 {order_id}（{order['item']}）当前状态：{order['status']}。",
    }
