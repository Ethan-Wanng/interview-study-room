import logging
import time
import uuid
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
log = logging.getLogger("ai-support")

def attach_trace_middleware(app: FastAPI):
    @app.middleware("http")
    async def trace_middleware(request: Request, call_next):
        rid = request.headers.get("X-Request-Id") or f"req-{uuid.uuid4().hex[:8]}"
        start = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            log.exception("%s %s unhandled error", rid, request.url.path)
            response = JSONResponse({"error": "服务器内部错误"}, status_code=500)
        response.headers["X-Request-Id"] = rid
        log.info("%s %s %s %s %.1fms", rid, request.method, request.url.path, response.status_code, (time.perf_counter() - start) * 1000)
        return response

def register_api_fallback(app: FastAPI):

    # 接口测试（新建 index.http 粘贴下方请求即可运行）：
    # GET http://localhost:8080/api/unknown-endpoint
    # X-Request-Id: req-demo-404
    @app.api_route("/api/{rest:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
    def api_not_found(rest: str):
        return JSONResponse({"error": "接口不存在"}, status_code=404)
