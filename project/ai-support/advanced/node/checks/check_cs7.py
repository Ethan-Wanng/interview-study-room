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

s, d = post("/api/support/agent", {"user_id": "bob", "message": "帮我查一下 ORD-1001 的状态"})
check("查询订单 ORD-1001 触发 query_order 工具", s == 200 and d.get("tool_used") == "query_order")

s, d = post("/api/support/agent", {"user_id": "bob", "message": "我要把 ORD-1002 退货"})
check("签收 3 天的 ORD-1002 退货成功生成工单 RF-ORD-1002", s == 200 and d.get("allowed") is True and d.get("ticket_id") == "RF-ORD-1002")

s, d = post("/api/support/agent", {"user_id": "bob", "message": "我要把 ORD-1003 退货"})
check("签收 12 天的 ORD-1003 退货被工具规则拒绝", s == 200 and d.get("allowed") is False and d.get("ticket_id") is None)

s, d = post("/api/support/user-config", {"is_guest": True, "user_id": "guest", "provider": "openai", "api_key": "sk-123"})
check("游客模式尝试更换 API Key 被 403 拒绝", s == 403 and "error" in d)

s, _ = post("/api/support/user-config", {"is_guest": False, "user_id": "alice", "provider": "qwen", "api_key": "sk-alice-999", "daily_limit": 2})
s1, d_alice = post("/api/support/agent", {"user_id": "alice", "message": "查一下 ORD-1001"})
s2, d_bob = post("/api/support/agent", {"user_id": "bob", "message": "查一下 ORD-1001"})
check("用户 alice 绑定专属 Key 后仅 alice 生效，bob 仍用默认模型", s1 == 200 and d_alice.get("provider") == "qwen" and d_bob.get("provider") == "deepseek")

post("/api/support/agent", {"user_id": "alice", "message": "查一下 ORD-1002"})
s3, d_limit = post("/api/support/agent", {"user_id": "alice", "message": "查一下 ORD-1003"})
check("alice 超过自设每日上限（2 次）后第 3 次返回 429", s3 == 429 and "error" in d_limit)

print(f"\n通过 {passed} / 6")
