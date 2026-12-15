import json, sys, urllib.error, urllib.request

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080"
passed = 0

def check(name, ok):
    global passed
    print(("✓ " if ok else "✗ ") + name)
    passed += bool(ok)

def req(method, path, body=None, headers=None):
    hdrs = {"Content-Type": "application/json"} if body is not None else {}
    if headers:
        hdrs.update(headers)
    data = json.dumps(body).encode("utf-8") if body is not None else None
    r = urllib.request.Request(BASE + path, data=data, headers=hdrs, method=method)
    try:
        with urllib.request.urlopen(r, timeout=10) as resp:
            return resp.status, dict(resp.headers), json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), json.loads(e.read().decode("utf-8") or "{}")

s1, h1, d1 = req("GET", "/api/health")
rid1 = h1.get("X-Request-Id") or h1.get("x-request-id") or ""
check("第 2 关健康检查回归正常且自动生成 X-Request-Id", s1 == 200 and d1.get("service") == "ai-support" and len(rid1) > 0)

s2, h2, _ = req("GET", "/api/health")
rid2 = h2.get("X-Request-Id") or h2.get("x-request-id") or ""
check("每次请求的 X-Request-Id 互不相同", bool(rid1) and bool(rid2) and rid1 != rid2)

s3, h3, _ = req("POST", "/api/support/chat", {"message": "退货"}, {"X-Request-Id": "req-client-77"})
rid3 = h3.get("X-Request-Id") or h3.get("x-request-id")
check("透传客户端自定义的 X-Request-Id: req-client-77", s3 == 200 and rid3 == "req-client-77")

s4, _, d4 = req("GET", "/api/support/not-exist")
check("未知 GET /api/* 接口返回 404 与 error 字段", s4 == 404 and "error" in d4)

s5, _, d5 = req("POST", "/api/unknown/action", {"x": 1})
check("未知 POST /api/* 接口返回 404 与 error 字段", s5 == 404 and "error" in d5)

s6, _, d6 = req("POST", "/api/support/chat", {"message": "   "})
check("旧接口空消息 400 校验依然完好", s6 == 400 and "error" in d6)

print(f"\n通过 {passed} / 6")
