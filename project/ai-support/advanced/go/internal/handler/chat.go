package handler

import (
	"ai-support/internal/config"
	"ai-support/internal/service"
	"encoding/json"
	"net/http"
	"strings"
)

func WriteJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func RegisterChatRoutes(mux *http.ServeMux) {
	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// GET http://localhost:8080/api/health
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		WriteJSON(w, 200, map[string]string{"status": "ok", "service": "ai-support"})
	})

	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// GET http://localhost:8080/api/providers
	mux.HandleFunc("GET /api/providers", func(w http.ResponseWriter, r *http.Request) {
		list := make([]map[string]string, 0, len(config.Providers))
		for id, info := range config.Providers {
			list = append(list, map[string]string{"id": id, "model": info.Model})
		}
		WriteJSON(w, 200, list)
	})

	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// POST http://localhost:8080/api/support/chat
	// Content-Type: application/json
	//
	// {
	//   "session_id": "s-1001",
	//   "message": "我的订单是 ORD-1001，帮我记一下",
	//   "provider": "deepseek",
	//   "model": "deepseek-chat",
	//   "api_key": ""
	// }
	mux.HandleFunc("POST /api/support/chat", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			SessionID string `json:"session_id"`
			Message   string `json:"message"`
			Provider  string `json:"provider"`
			Model     string `json:"model"`
			APIKey    string `json:"api_key"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		msg := strings.TrimSpace(body.Message)
		if msg == "" {
			WriteJSON(w, 400, map[string]string{"error": "消息不能为空"})
			return
		}
		provider := body.Provider
		if provider == "" {
			provider = "deepseek"
		}
		info, ok := config.Providers[provider]
		if !ok {
			WriteJSON(w, 400, map[string]string{"error": "不支持的 AI 提供商"})
			return
		}
		model := body.Model
		if model == "" {
			model = info.Model
		}
		sid := body.SessionID
		if sid == "" {
			sid = "default"
		}
		WriteJSON(w, 200, map[string]string{"reply": service.ReplyInSessionWithKey(sid, provider, model, body.APIKey, msg), "provider": provider, "model": model})
	})
}
