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

s, d1 = post("/api/support/route", {"message": "预算300元推荐哪款耳机？"})
check("售前咨询“预算300元推荐哪款耳机”识别为 presale", s == 200 and d1.get("intent") == "presale" and d1.get("escalate") is False)

s, d2 = post("/api/support/route", {"message": "我的快递到哪了怎么退货？"})
check("售后咨询“我的快递到哪了怎么退货”识别为 aftersale", s == 200 and d2.get("intent") == "aftersale" and d2.get("escalate") is False)

s, d3 = post("/api/support/route", {"message": "太差劲了我要打12315投诉你们"})
check("愤怒投诉“太差劲了我要打12315投诉你们”触发 angry 与 high 优先级人工升级", s == 200 and d3.get("intent") == "complaint" and d3.get("sentiment") == "angry" and d3.get("priority") == "high" and d3.get("escalate") is True)

reply3 = d3.get("reply", "")
check("安抚回复中包含诚恳致歉与专员处理说明", any(w in reply3 for w in ("抱歉", "对不起")) and any(w in reply3 for w in ("专员", "人工", "客服")))

s, d4 = post("/api/support/route", {"message": ""})
check("空消息返回 400", s == 400 and "error" in d4)

print(f"\n通过 {passed} / 5")
