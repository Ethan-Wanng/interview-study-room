import json, sys, urllib.error, urllib.request

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080"
passed = 0

def check(name, ok):
    global passed
    print(("✓ " if ok else "✗ ") + name)
    passed += bool(ok)

def req(method, path, body=None, headers=None):
    hdrs = {"Content-Type": "application/json"}
    if headers:
        hdrs.update(headers)
    data = json.dumps(body).encode("utf-8") if body is not None else None
    r = urllib.request.Request(BASE + path, data=data, headers=hdrs, method=method)
    try:
        with urllib.request.urlopen(r, timeout=10) as resp:
            return resp.status, dict(resp.headers), json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), json.loads(e.read().decode("utf-8") or "{}")

_, _, m0 = req("GET", "/api/support/metrics")
init_total = m0.get("total_requests", 0)
init_transfer = m0.get("transfer_human_count", 0)

s1, h1, d1 = req("POST", "/api/support/trace-chat", {"message": "请问怎么退货"}, {"X-Trace-Id": "trace-abc-99"})
resp_hdr_trace = h1.get("X-Trace-Id") or h1.get("x-trace-id")
check("自定义请求头 X-Trace-Id: trace-abc-99 在响应头和响应体中完整透传", s1 == 200 and resp_hdr_trace == "trace-abc-99" and d1.get("trace_id") == "trace-abc-99")

s2, _, d2 = req("POST", "/api/support/trace-chat", {"message": "满多少包邮"})
check("未传 X-Trace-Id 时服务端自动生成非空 trace_id", s2 == 200 and isinstance(d2.get("trace_id"), str) and len(d2["trace_id"]) > 0)

check("响应中包含正整数或非负耗时统计 latency_ms", isinstance(d1.get("latency_ms"), (int, float)) and d1["latency_ms"] >= 0)

req("POST", "/api/support/trace-chat", {"message": "你们老板明年打算收购哪家公司"})
s4, _, m1 = req("GET", "/api/support/metrics")
check("未知问题触发转人工后，/api/support/metrics 中的 transfer_human_count 准确累加", s4 == 200 and m1.get("transfer_human_count") == init_transfer + 1)

check("/api/support/metrics 汇总总请求数 total_requests 准确无误", m1.get("total_requests") == init_total + 3 and m1.get("status") == "healthy")

print(f"\n通过 {passed} / 5")
