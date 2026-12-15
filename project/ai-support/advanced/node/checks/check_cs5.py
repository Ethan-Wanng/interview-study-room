import json, sys, urllib.error, urllib.request

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080"
passed = 0

def check(name, ok):
    global passed
    print(("✓ " if ok else "✗ ") + name)
    passed += bool(ok)

def req(method, path, body=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Content-Type": "application/json"} if data else {}
    r = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(r, timeout=10) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode("utf-8") or "{}")

s, kb = req("GET", "/api/support/kb")
check("知识库包含 4 条标准政策文档", s == 200 and isinstance(kb, list) and len(kb) == 4)

s, d1 = req("POST", "/api/support/rag", {"question": "买完耳机怎么开发票报销？"})
check("询问发票问题命中 kb-invoice 并准确回答", s == 200 and "kb-invoice" in d1.get("sources", []) and d1.get("transfer_human") is False)

s, d2 = req("POST", "/api/support/rag", {"question": "用了半个月耳机坏了怎么保修？"})
check("询问保修问题命中 kb-warranty", s == 200 and "kb-warranty" in d2.get("sources", []) and any(w in d2.get("reply", "") for w in ("1 年", "1年", "一年")))

s, d3 = req("POST", "/api/support/rag", {"question": "你们公司今年股票涨了多少？"})
check("知识库外的问题返回 sources=[] 且自动转人工", s == 200 and d3.get("sources") == [] and d3.get("transfer_human") is True)

s, d4 = req("POST", "/api/support/rag", {"question": ""})
check("空问题返回 400", s == 400 and "error" in d4)

print(f"\n通过 {passed} / 5")
