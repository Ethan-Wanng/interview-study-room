package handler

import (
	"ai-support/internal/llm"
	"encoding/json"
	"net/http"
	"strings"
)

func RegisterVisionRoutes(mux *http.ServeMux) {
	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// POST http://localhost:8080/api/support/vision-claim
	// Content-Type: application/json
	//
	// {
	//   "order_id": "ORD-1002",
	//   "image_url": "https://cdn.example.com/earphone-crack.jpg",
	//   "description": "外壳严重碎裂无法开机"
	// }
	mux.HandleFunc("POST /api/support/vision-claim", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			ImageURL    string `json:"image_url"`
			Description string `json:"description"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		img := strings.TrimSpace(body.ImageURL)
		if !llm.ValidImageURL(img) {
			WriteJSON(w, 400, map[string]string{"error": "非法图片地址"})
			return
		}
		WriteJSON(w, 200, llm.AssessDamage(img, body.Description))
	})
}
