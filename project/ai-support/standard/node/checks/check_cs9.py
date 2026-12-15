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

s1, d1 = post("/api/support/workflow", {"session_id": "wf-1", "message": "你好，我想申请售后换货"})
check("未提供订单号时停留在 AWAIT_ORDER 并追问 order_id", s1 == 200 and d1.get("state") == "AWAIT_ORDER" and d1.get("missing_slot") == "order_id")

s2, d2 = post("/api/support/workflow", {"session_id": "wf-1", "message": "我的订单号是 ORD-1002"})
check("提供 ORD-1002 后进入 AWAIT_REASON 并追问故障原因", s2 == 200 and d2.get("state") == "AWAIT_REASON" and d2.get("order_id") == "ORD-1002" and d2.get("missing_slot") == "reason")

s3, d3 = post("/api/support/workflow", {"session_id": "wf-1", "message": "左耳有杂音坏了"})
check("补充“左耳有杂音坏了”后流转到 COMPLETED 并生成换货单 EX-ORD-1002", s3 == 200 and d3.get("state") == "COMPLETED" and d3.get("ticket_id") == "EX-ORD-1002")

s4, d4 = post("/api/support/workflow", {"session_id": "wf-1", "message": "再确认一下换货"})
check("重复提交相同诉求保持幂等，工单号仍为 EX-ORD-1002", s4 == 200 and d4.get("state") == "COMPLETED" and d4.get("ticket_id") == "EX-ORD-1002")

s5, d5 = post("/api/support/workflow", {"session_id": "wf-fast", "message": "订单 ORD-1003 收到时外包装破损了，帮我换货"})
check("一句话同时包含订单号与故障原因时一步直达 COMPLETED", s5 == 200 and d5.get("state") == "COMPLETED" and d5.get("ticket_id") == "EX-ORD-1003")

print(f"\n通过 {passed} / 5")
