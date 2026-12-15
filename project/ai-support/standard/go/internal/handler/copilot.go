package handler

import (
	"ai-support/internal/service"
	"encoding/json"
	"net/http"
)

func RegisterCopilotRoutes(mux *http.ServeMux) {
	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// POST http://localhost:8080/api/support/copilot/handoff
	// Content-Type: application/json
	//
	// {
	//   "messages": [
	//     { "role": "user", "content": "我的订单 ORD-1002 坏了，电话 13812345678，快联系我！" },
	//     { "role": "assistant", "content": "正在为您转接高级人工专员。" }
	//   ]
	// }
	mux.HandleFunc("POST /api/support/copilot/handoff", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Messages []map[string]any `json:"messages"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		if len(body.Messages) == 0 {
			WriteJSON(w, 400, map[string]string{"error": "消息列表不能为空"})
			return
		}
		WriteJSON(w, 200, service.BuildHandoff(body.Messages))
	})
}
