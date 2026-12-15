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

s, d1 = post("/api/support/hybrid-search", {"query": "耳麦左耳没声音怎么回事"})
ids1 = [r["id"] for r in d1.get("results", [])]
check("同义词提问“耳麦左耳没声音怎么回事”成功召回 kb-audio", s == 200 and "kb-audio" in ids1 and d1.get("transfer_human") is False)

s, d2 = post("/api/support/hybrid-search", {"query": "升级时提示 ERR-502 怎么办"})
res2 = d2.get("results", [])
check("精确故障码“升级时提示 ERR-502”命中 kb-err502 并排在第 1 位", s == 200 and len(res2) > 0 and res2[0]["id"] == "kb-err502")

s, d3 = post("/api/support/hybrid-search", {"query": "刚买就降价了能退差价吗"})
ids3 = [r["id"] for r in d3.get("results", [])]
check("保价咨询“刚买就降价了能退差价吗”命中 kb-price", s == 200 and "kb-price" in ids3)

s, d4 = post("/api/support/hybrid-search", {"query": "今天天气怎么样", "min_score": 0.3})
check("无关提问“今天天气怎么样”被阈值截断并触发转人工", s == 200 and d4.get("results") == [] and d4.get("transfer_human") is True)

s, d5 = post("/api/support/hybrid-search", {"query": "   "})
check("空查询返回 400", s == 400 and "error" in d5)

print(f"\n通过 {passed} / 5")
