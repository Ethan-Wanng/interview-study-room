package handler

import (
	"ai-support/internal/workflow"
	"encoding/json"
	"net/http"
	"strings"
)

func RegisterWorkflowRoutes(mux *http.ServeMux) {
	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// POST http://localhost:8080/api/support/workflow
	// Content-Type: application/json
	//
	// {
	//   "session_id": "wf-1001",
	//   "message": "我的订单 ORD-1002 左耳杂音严重，帮我换货"
	// }
	mux.HandleFunc("POST /api/support/workflow", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			SessionID string `json:"session_id"`
			Message   string `json:"message"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		msg := strings.TrimSpace(body.Message)
		if msg == "" {
			WriteJSON(w, 400, map[string]string{"error": "消息不能为空"})
			return
		}
		sid := body.SessionID
		if sid == "" {
			sid = "default"
		}
		WriteJSON(w, 200, workflow.StepExchange(sid, msg))
	})

	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// GET http://localhost:8080/api/support/workflow/wf-1001
	mux.HandleFunc("GET /api/support/workflow/{id}", func(w http.ResponseWriter, r *http.Request) {
		WriteJSON(w, 200, workflow.GetWorkflowState(r.PathValue("id")))
	})
}
