from fastapi import APIRouter
from fastapi.responses import JSONResponse
from app.services.router import route_message

router = APIRouter()

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# POST http://localhost:8080/api/support/route
# Content-Type: application/json
#
# {
#   "message": "太差劲了，我要打 12315 投诉你们！"
# }
@router.post("/api/support/route")
def api_route(body: dict):
    msg = str(body.get("message", "")).strip()
    if not msg:
        return JSONResponse({"error": "消息不能为空"}, status_code=400)
    return route_message(msg)
