import time, uuid
from fastapi import APIRouter, Request, Response
from fastapi.responses import JSONResponse
from app.middleware.metrics import record_request, snapshot
from app.rag.retriever import retrieve

router = APIRouter()

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# GET http://localhost:8080/api/support/metrics
@router.get("/api/support/metrics")
def get_metrics():
    return snapshot()

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# POST http://localhost:8080/api/support/trace-chat
# Content-Type: application/json
# X-Trace-Id: trace-demo-001
#
# {
#   "message": "买完耳机怎么开发票报销？"
# }
@router.post("/api/support/trace-chat")
def trace_chat(body: dict, request: Request, response: Response):
    msg = str(body.get("message", "")).strip()
    if not msg:
        return JSONResponse({"error": "消息不能为空"}, status_code=400)
    t0 = time.perf_counter()
    tid = request.headers.get("X-Trace-Id") or f"trace-{uuid.uuid4().hex[:8]}"
    hits = retrieve(msg)
    transferred = len(hits) == 0
    reply = f"根据《{hits[0]['title']}》：{hits[0]['content']}" if hits else "抱歉暂未查到相关政策，已转接人工客服。"
    record_request(transferred)
    response.headers["X-Trace-Id"] = tid
    return {
        "reply": reply,
        "trace_id": tid,
        "transfer_human": transferred,
        "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
    }
