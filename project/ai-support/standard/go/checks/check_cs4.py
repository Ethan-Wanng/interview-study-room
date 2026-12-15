import json, sys, urllib.request

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080"
passed = 0

def check(name, ok):
    global passed
    print(("✓ " if ok else "✗ ") + name)
    passed += bool(ok)

def post(path, body):
    r = urllib.request.Request(BASE + path, data=json.dumps(body).encode("utf-8"), headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(r, timeout=10) as resp:
        return resp.status, resp.headers.get("Content-Type", ""), resp.read().decode("utf-8")

s, _, b1 = post("/api/support/chat", {"session_id": "u1", "message": "你好，我的订单号是 ORD-1002"})
d1 = json.loads(b1)
check("第一轮告知订单号 ORD-1002", s == 200 and "ORD-1002" in d1.get("reply", ""))

s, _, b2 = post("/api/support/chat", {"session_id": "u1", "message": "它发的是什么快递？"})
d2 = json.loads(b2)
check("第二轮追问快递时自动关联 ORD-1002", s == 200 and "ORD-1002" in d2.get("reply", "") and "顺丰" in d2.get("reply", ""))

s, _, b3 = post("/api/support/chat", {"session_id": "u2", "message": "它发的是什么快递？"})
d3 = json.loads(b3)
check("不同 session_id 之间记忆互不串台", s == 200 and "ORD-1002" not in d3.get("reply", ""))

with urllib.request.urlopen(BASE + "/api/support/sessions/u1", timeout=5) as r:
    hist = json.loads(r.read().decode("utf-8")).get("messages", [])
check("会话历史记录包含 4 条消息", len(hist) == 4)

s, ctype, raw_sse = post("/api/support/stream", {"session_id": "u1", "message": "再帮我看下物流"})
chunks = []
for line in raw_sse.splitlines():
    if line.startswith("data:"):
        raw = line[5:].strip()
        if raw != "[DONE]":
            ev = json.loads(raw)
            if "delta" in ev:
                chunks.append(ev["delta"])
check("SSE 流式接口返回 text/event-stream 并拼出完整回复", "text/event-stream" in ctype and "ORD-1002" in "".join(chunks))

print(f"\n通过 {passed} / 5")
