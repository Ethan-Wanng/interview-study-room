import re
from fastapi import APIRouter
from fastapi.responses import JSONResponse
from app.store.order import USER_CFG
from app.tools.order import run_order_tool

router = APIRouter()

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# POST http://localhost:8080/api/support/user-config
# Content-Type: application/json
#
# {
#   "is_guest": false,
#   "user_id": "alice",
#   "provider": "deepseek",
#   "api_key": "",
#   "daily_limit": 50
# }
@router.post("/api/support/user-config")
def save_user_config(body: dict):
    if body.get("is_guest"):
        return JSONResponse({"error": "游客模式禁止更换 API Key"}, status_code=403)
    uid = str(body.get("user_id", "")).strip()
    if not uid:
        return JSONResponse({"error": "缺少 user_id"}, status_code=400)
    USER_CFG[uid] = {"provider": body.get("provider", "deepseek"), "api_key": body.get("api_key", ""), "daily_limit": int(body.get("daily_limit", 50)), "used": 0}
    return {"saved": True, "user_id": uid, "provider": USER_CFG[uid]["provider"]}

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# POST http://localhost:8080/api/support/agent
# Content-Type: application/json
#
# {
#   "user_id": "alice",
#   "message": "我要把 ORD-1002 退货"
# }
@router.post("/api/support/agent")
def agent_chat(body: dict):
    uid = str(body.get("user_id", "guest"))
    msg = str(body.get("message", "")).strip()
    if not msg:
        return JSONResponse({"error": "消息不能为空"}, status_code=400)
    cfg = USER_CFG.get(uid)
    provider = cfg["provider"] if cfg else "deepseek"
    if cfg:
        if cfg["used"] >= cfg["daily_limit"]:
            return JSONResponse({"error": "已超过今日自设调用上限"}, status_code=429)
        cfg["used"] += 1
    m = re.search(r"ORD-\d+", msg)
    oid = m.group(0) if m else ""
    res = run_order_tool(msg, oid) if oid else {"tool_used": None, "allowed": True, "ticket_id": None, "reply": "请提供订单号以便为您查询或办理退货。"}
    return {**res, "provider": provider, "order_id": oid}
