import json, sys, urllib.error, urllib.request

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080"
passed = 0

def check(name, ok):
    global passed
    print(("✓ " if ok else "✗ ") + name)
    passed += bool(ok)

def post(path, body):
    r = urllib.request.Request(BASE + path, data=json.dumps(body).encode("utf-8"), headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(r, timeout=10) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode("utf-8") or "{}")

s1, d1 = post("/api/support/vision-claim", {"order_id": "ORD-1002", "image_url": "ftp://bad.host/pic.jpg", "description": "碎裂"})
check("非法图片地址（如 ftp:// 或空字符串）返回 400", s1 == 400 and "error" in d1)

s2, d2 = post("/api/support/vision-claim", {"order_id": "ORD-1002", "image_url": "https://cdn.shop.com/severe_crack.jpg", "description": "打开包裹发现内胆碎裂了"})
check("上传屏幕碎裂图片触发 damage_level=severe 与 action=free_replace", s2 == 200 and d2.get("damage_level") == "severe" and d2.get("action") == "free_replace" and d2.get("compensation") == 299)

s3, d3 = post("/api/support/vision-claim", {"order_id": "ORD-1002", "image_url": "https://cdn.shop.com/box_minor.jpg", "description": "外包装盒有一点轻微划痕"})
check("上传外盒轻微划痕图片触发 damage_level=minor 与 30 元补偿方案", s3 == 200 and d3.get("damage_level") == "minor" and d3.get("action") == "coupon" and d3.get("compensation") == 30)

s4, d4 = post("/api/support/vision-claim", {"order_id": "ORD-1002", "image_url": "https://cdn.shop.com/normal_photo.jpg", "description": "请帮我看看这个商品"})
check("上传无法识别特征的图片触发 manual_review 转人工复核", s4 == 200 and d4.get("damage_level") == "none" and d4.get("action") == "manual_review")

s5, d5 = post("/api/support/vision-claim", {"order_id": "ORD-1002", "image_url": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==", "description": "手柄连接处断裂"})
check("支持 data:image/png;base64,... 格式图片输入", s5 == 200 and d5.get("damage_level") == "severe")

print(f"\n通过 {passed} / 5")
