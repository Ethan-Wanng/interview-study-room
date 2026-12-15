from fastapi import APIRouter
from fastapi.responses import JSONResponse
from app.llm.vision import assess_damage, valid_image_url

router = APIRouter()

# 接口测试（新建 index.http 粘贴下方请求即可运行）：
# POST http://localhost:8080/api/support/vision-claim
# Content-Type: application/json
#
# {
#   "order_id": "ORD-1002",
#   "image_url": "https://cdn.example.com/earphone-crack.jpg",
#   "description": "外壳严重碎裂无法开机"
# }
@router.post("/api/support/vision-claim")
def vision_claim(body: dict):
    img = str(body.get("image_url", "")).strip()
    if not valid_image_url(img):
        return JSONResponse({"error": "非法图片地址，仅支持 https 或 data:image"}, status_code=400)
    return assess_damage(img, str(body.get("description", "")))
