import json
from fastapi import APIRouter
from fastapi.responses import JSONResponse, StreamingResponse
from app.config import PROVIDERS
from app.services.chat import reply_in_session
from app.store.session import clear_session, get_history

router = APIRouter()

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# POST http://localhost:8080/api/support/stream
# Content-Type: application/json
#
# {
#   "session_id": "s-1001",
#   "message": "刚才那个订单发什么快递？",
#   "provider": "deepseek",
#   "model": "deepseek-chat",
#   "api_key": ""
# }
@router.post("/api/support/stream")
def stream_chat(body: dict):
    msg = str(body.get("message", "")).strip()
    if not msg:
        return JSONResponse({"error": "消息不能为空"}, status_code=400)
    sid = str(body.get("session_id", "default"))
    provider = str(body.get("provider", "deepseek"))
    model = str(body.get("model") or PROVIDERS.get(provider, PROVIDERS["deepseek"])["model"])
    api_key = str(body.get("api_key", "")).strip()
    full_reply = reply_in_session(sid, provider, model, msg, api_key=api_key)
    def gen():
        for i in range(0, len(full_reply), 4):
            yield f"data: {json.dumps({'delta': full_reply[i:i+4]}, ensure_ascii=False)}\n\n"
        yield "data: [DONE]\n\n"
    return StreamingResponse(gen(), media_type="text/event-stream")

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# GET http://localhost:8080/api/support/sessions/s-1001
@router.get("/api/support/sessions/{sid}")
def session_detail(sid: str):
    return {"session_id": sid, "messages": get_history(sid)}

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# DELETE http://localhost:8080/api/support/sessions/s-1001
@router.delete("/api/support/sessions/{sid}")
def session_delete(sid: str):
    clear_session(sid)
    return {"deleted": True}
