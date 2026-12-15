from fastapi import APIRouter
from fastapi.responses import JSONResponse
from app.workflow.exchange import get_workflow_state, step_exchange

router = APIRouter()

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# POST http://localhost:8080/api/support/workflow
# Content-Type: application/json
#
# {
#   "session_id": "wf-1001",
#   "message": "我的订单 ORD-1002 左耳杂音严重，帮我换货"
# }
@router.post("/api/support/workflow")
def run_workflow(body: dict):
    msg = str(body.get("message", "")).strip()
    if not msg:
        return JSONResponse({"error": "消息不能为空"}, status_code=400)
    sid = str(body.get("session_id", "default"))
    return step_exchange(sid, msg)

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# GET http://localhost:8080/api/support/workflow/wf-1001
@router.get("/api/support/workflow/{sid}")
def workflow_status(sid: str):
    return get_workflow_state(sid)
