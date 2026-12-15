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

msgs = [
    {"role": "user", "content": "你好，我的订单 ORD-1002 收到后一直充不上电"},
    {"role": "assistant", "content": "抱歉给您带来不便，请问方便留一下您的联系电话吗？"},
    {"role": "user", "content": "可以，打我手机 13812345678，尽快帮我转人工处理"},
]
s, d = post("/api/support/copilot/handoff", {"session_id": "cp-1", "messages": msgs})
summary = str(d.get("masked_summary", ""))

check("对话中的手机号 13812345678 被自动脱敏为 138****5678 且原文不泄露", s == 200 and "138****5678" in summary and "13812345678" not in summary)
check("pii_masked 字段准确标记为 True", s == 200 and d.get("pii_masked") is True)
check("自动从多轮历史中提取出订单号 ORD-1002", s == 200 and d.get("order_id") == "ORD-1002")
check("生成不少于 2 条坐席推荐回复草稿 suggested_replies", s == 200 and isinstance(d.get("suggested_replies"), list) and len(d.get("suggested_replies")) >= 2)

s_err, _ = post("/api/support/copilot/handoff", {"session_id": "cp-empty", "messages": []})
check("空消息列表返回 400", s_err == 400)

print(f"\n通过 {passed} / 5")
