from fastapi import APIRouter
from fastapi.responses import JSONResponse
from app.services.copilot import build_handoff

router = APIRouter()

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# POST http://localhost:8080/api/support/copilot/handoff
# Content-Type: application/json
#
# {
#   "messages": [
#     { "role": "user", "content": "我的订单 ORD-1002 坏了，电话 13812345678，快联系我！" },
#     { "role": "assistant", "content": "正在为您转接高级人工专员。" }
#   ]
# }
@router.post("/api/support/copilot/handoff")
def copilot_handoff(body: dict):
    msgs = body.get("messages") or []
    if not isinstance(msgs, list) or len(msgs) == 0:
        return JSONResponse({"error": "消息列表不能为空"}, status_code=400)
    return build_handoff(msgs)
