def contains_any(text: str, keywords: tuple[str, ...]) -> bool:
    for word in keywords:
        if word in text:
            return True
    return False

def route_message(msg: str) -> dict:
    if contains_any(msg, ("投诉", "12315", "差劲", "骗")):
        return {
            "intent": "complaint",
            "sentiment": "angry",
            "priority": "high",
            "escalate": True,
            "reply": "非常抱歉给您带来糟糕体验，已第一时间为您加急转接高级客服专员处理。",
        }
    if contains_any(msg, ("退货", "退款", "快递", "物流")):
        return {
            "intent": "aftersale",
            "sentiment": "normal",
            "priority": "normal",
            "escalate": False,
            "reply": "已为您匹配售后物流专席，请提供订单号方便查询办理。",
        }
    if contains_any(msg, ("推荐", "哪款", "对比", "多少钱")):
        return {
            "intent": "presale",
            "sentiment": "normal",
            "priority": "normal",
            "escalate": False,
            "reply": "您好！已为您切换售前导购助手，可对比降噪耳机与机械键盘系列。",
        }
    return {
        "intent": "general",
        "sentiment": "normal",
        "priority": "normal",
        "escalate": False,
        "reply": "您好，请问有什么商品或售后问题可以帮您？",
    }
