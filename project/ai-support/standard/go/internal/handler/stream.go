package handler

import (
	"ai-support/internal/config"
	"ai-support/internal/service"
	"ai-support/internal/store"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
)

func RegisterStreamRoutes(mux *http.ServeMux) {
	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// POST http://localhost:8080/api/support/stream
	// Content-Type: application/json
	//
	// {
	//   "session_id": "s-1001",
	//   "message": "刚才那个订单发什么快递？",
	//   "provider": "deepseek",
	//   "model": "deepseek-chat",
	//   "api_key": ""
	// }
	mux.HandleFunc("POST /api/support/stream", func(w http.ResponseWriter, r *http.Request) {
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
		sid := body.SessionID
		if sid == "" {
			sid = "default"
		}
		provider := body.Provider
		if _, ok := config.Providers[provider]; !ok {
			provider = "deepseek"
		}
		model := body.Model
		if model == "" {
			model = config.Providers[provider].Model
		}
		fullReply := service.ReplyInSessionWithKey(sid, provider, model, body.APIKey, msg)
		w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
		w.Header().Set("Cache-Control", "no-cache")
		flusher, _ := w.(http.Flusher)
		runes := []rune(fullReply)
		for i := 0; i < len(runes); i += 4 {
			end := i + 4
			if end > len(runes) {
				end = len(runes)
			}
			b, _ := json.Marshal(map[string]string{"delta": string(runes[i:end])})
			fmt.Fprintf(w, "data: %s\n\n", string(b))
			if flusher != nil {
				flusher.Flush()
			}
		}
		fmt.Fprint(w, "data: [DONE]\n\n")
		if flusher != nil {
			flusher.Flush()
		}
	})

	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// GET http://localhost:8080/api/support/sessions/s-1001
	mux.HandleFunc("GET /api/support/sessions/{id}", func(w http.ResponseWriter, r *http.Request) {
		sid := r.PathValue("id")
		WriteJSON(w, 200, map[string]any{"session_id": sid, "messages": store.GetSession(sid)})
	})

	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// DELETE http://localhost:8080/api/support/sessions/s-1001
	mux.HandleFunc("DELETE /api/support/sessions/{id}", func(w http.ResponseWriter, r *http.Request) {
		store.ClearSession(r.PathValue("id"))
		WriteJSON(w, 200, map[string]bool{"deleted": true})
	})
}
