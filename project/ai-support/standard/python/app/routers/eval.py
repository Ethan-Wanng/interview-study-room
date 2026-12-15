from fastapi import APIRouter
from fastapi.responses import JSONResponse
from app.eval.runner import load_default_cases, run_eval

router = APIRouter()

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# GET http://localhost:8080/api/support/eval/cases
@router.get("/api/support/eval/cases")
def get_eval_cases():
    return load_default_cases()

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# POST http://localhost:8080/api/support/eval
# Content-Type: application/json
#
# {
#   "use_default": true
# }
@router.post("/api/support/eval")
def evaluate_cases(body: dict):
    cases = load_default_cases() if body.get("use_default") else (body.get("cases") or [])
    if not isinstance(cases, list) or len(cases) == 0:
        return JSONResponse({"error": "评测用例不能为空"}, status_code=400)
    return run_eval(cases)
