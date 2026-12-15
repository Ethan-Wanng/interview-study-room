import json, sys, urllib.error, urllib.request

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080"
passed = 0

def check(name, ok):
    global passed
    print(("✓ " if ok else "✗ ") + name)
    passed += bool(ok)

def req(method, path, body=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    r = urllib.request.Request(BASE + path, data=data, headers={"Content-Type": "application/json"}, method=method)
    try:
        with urllib.request.urlopen(r, timeout=10) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode("utf-8") or "{}")

s1, d1 = req("POST", "/api/support/smart-chat", {"message": "请问满多少包邮？", "primary_provider": "deepseek", "simulate_primary_down": False})
check("首次询问公共政策“请问满多少包邮？”未命中缓存（cache_hit=False）", s1 == 200 and d1.get("cache_hit") is False and d1.get("provider_used") == "deepseek")

s2, d2 = req("POST", "/api/support/smart-chat", {"message": "请问满多少包邮", "primary_provider": "deepseek", "simulate_primary_down": False})
_, stats1 = req("GET", "/api/support/cache-stats")
check("再次询问“请问满多少包邮”命中缓存（cache_hit=True）且命中计数增加", s2 == 200 and d2.get("cache_hit") is True and d2.get("provider_used") == "cache" and stats1.get("hits", 0) >= 1)

req("POST", "/api/support/smart-chat", {"message": "帮我查一下订单 ORD-1002 的状态", "primary_provider": "deepseek"})
s3, d3 = req("POST", "/api/support/smart-chat", {"message": "帮我查一下订单 ORD-1002 的状态", "primary_provider": "deepseek"})
check("含订单号 ORD-1002 的个性化查询绝不写入或命中公共缓存", s3 == 200 and d3.get("cache_hit") is False)

s4, d4 = req("POST", "/api/support/smart-chat", {"message": "保修期多久", "primary_provider": "deepseek", "simulate_primary_down": True})
check("模拟主模型故障（simulate_primary_down=True）时自动降级到备用模型 qwen 且 fallback_used=True", s4 == 200 and d4.get("provider_used") == "qwen" and d4.get("fallback_used") is True)

s5, _ = req("POST", "/api/support/smart-chat", {"message": "   "})
check("空消息返回 400", s5 == 400)

print(f"\n通过 {passed} / 5")
