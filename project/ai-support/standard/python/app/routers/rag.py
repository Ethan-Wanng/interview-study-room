from fastapi import APIRouter
from fastapi.responses import JSONResponse
from app.rag.hybrid import hybrid_search
from app.rag.retriever import load_kb, retrieve

router = APIRouter()

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# GET http://localhost:8080/api/support/kb
@router.get("/api/support/kb")
def get_kb():
    return load_kb()

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# POST http://localhost:8080/api/support/rag
# Content-Type: application/json
#
# {
#   "question": "买完耳机怎么开发票报销？"
# }
@router.post("/api/support/rag")
def support_rag(body: dict):
    q = str(body.get("question", "")).strip()
    if not q:
        return JSONResponse({"error": "问题不能为空"}, status_code=400)
    hits = retrieve(q)
    if not hits:
        return {"reply": "抱歉，商城知识库暂未收录该问题，已为您准备转接人工客服。", "sources": [], "transfer_human": True}
    reply = f"根据《{hits[0]['title']}》：{hits[0]['content']}"
    return {"reply": reply, "sources": [d["id"] for d in hits], "transfer_human": False}

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# POST http://localhost:8080/api/support/hybrid-search
# Content-Type: application/json
#
# {
#   "query": "耳机左耳没声音怎么处理",
#   "min_score": 0.3
# }
@router.post("/api/support/hybrid-search")
def api_hybrid_search(body: dict):
    query = str(body.get("query", "")).strip()
    if not query:
        return JSONResponse({"error": "查询词不能为空"}, status_code=400)
    min_score = float(body.get("min_score", 0.3))
    results = hybrid_search(query, min_score)
    return {"results": results, "transfer_human": len(results) == 0}
