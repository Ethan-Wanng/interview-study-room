def valid_image_url(url: str) -> bool:
    return url.startswith("https://") or url.startswith("data:image/")

def contains_any(text: str, keywords: tuple[str, ...]) -> bool:
    for kw in keywords:
        if kw in text:
            return True
    return False

def assess_damage(image_url: str, description: str) -> dict:
    text = f"{image_url} {description}".lower()
    if contains_any(text, ("severe", "crack", "碎", "断", "进水", "损坏")):
        return {
            "damage_level": "severe",
            "action": "free_replace",
            "compensation": 299,
            "reply": "检测到商品重度破损，已为您核准免费极速换新（保障额度 299 元）。",
        }
    if contains_any(text, ("minor", "划痕", "压痕", "掉漆")):
        return {
            "damage_level": "minor",
            "action": "coupon",
            "compensation": 30,
            "reply": "识别为外包装或表面轻微瑕疵，为您奉上 30 元无门槛补偿礼券。",
        }
    return {
        "damage_level": "none",
        "action": "manual_review",
        "compensation": 0,
        "reply": "暂未从照片确认明确破损特征，已转交人工专员进一步复核。",
    }
