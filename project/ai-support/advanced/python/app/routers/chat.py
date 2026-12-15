from fastapi import APIRouter
from fastapi.responses import JSONResponse
from app.config import PROVIDERS
from app.services.chat import reply_in_session

router = APIRouter()

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# GET http://localhost:8080/api/health
@router.get("/api/health")
def health():
    return {"status": "ok", "service": "ai-support"}

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# GET http://localhost:8080/api/providers
@router.get("/api/providers")
def list_providers():
    return [{"id": k, "model": v["model"]} for k, v in PROVIDERS.items()]

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# POST http://localhost:8080/api/support/chat
# Content-Type: application/json
#
# {
#   "session_id": "s-1001",
#   "message": "我的订单是 ORD-1001，帮我记一下",
#   "provider": "deepseek",
#   "model": "deepseek-chat",
#   "api_key": ""
# }
@router.post("/api/support/chat")
def chat(body: dict):
    msg = str(body.get("message", "")).strip()
    if not msg:
        return JSONResponse({"error": "消息不能为空"}, status_code=400)
    provider = str(body.get("provider", "deepseek"))
    if provider not in PROVIDERS:
        return JSONResponse({"error": "不支持的 AI 提供商"}, status_code=400)
    model = str(body.get("model") or PROVIDERS[provider]["model"])
    sid = str(body.get("session_id", "default"))
    api_key = str(body.get("api_key", "")).strip()
    return {
        "reply": reply_in_session(sid, provider, model, msg, api_key=api_key),
        "provider": provider,
        "model": model,
    }
