from fastapi import APIRouter
from fastapi.responses import JSONResponse
from app.cache.semantic import lookup_or_store, stats
from app.config import PROVIDERS
from app.llm.gateway import call_llm

router = APIRouter()

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# POST http://localhost:8080/api/support/smart-chat
# Content-Type: application/json
#
# {
#   "message": "商城支持几天无理由退货？",
#   "primary_provider": "deepseek",
#   "simulate_primary_down": false
# }
@router.post("/api/support/smart-chat")
def smart_chat(body: dict):
    msg = str(body.get("message", "")).strip()
    if not msg:
        return JSONResponse({"error": "消息不能为空"}, status_code=400)
    primary = str(body.get("primary_provider", "deepseek"))
    down = bool(body.get("simulate_primary_down", False))
    provider_used = "qwen" if down else primary
    fallback_used = down
    def compute():
        nonlocal provider_used, fallback_used
        try:
            model = PROVIDERS.get(provider_used, PROVIDERS["deepseek"])["model"]
            return call_llm(provider_used, model, msg)
        except Exception:
            provider_used = "qwen"
            fallback_used = True
            return call_llm("qwen", PROVIDERS["qwen"]["model"], msg)
    reply, hit = lookup_or_store(msg, compute)
    return {
        "reply": reply,
        "cache_hit": hit,
        "provider_used": "cache" if hit else provider_used,
        "fallback_used": False if hit else fallback_used,
    }

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# GET http://localhost:8080/api/support/cache-stats
@router.get("/api/support/cache-stats")
def cache_stats():
    return stats()
