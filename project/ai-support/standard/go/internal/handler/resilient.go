package handler

import (
	"ai-support/internal/cache"
	"ai-support/internal/config"
	"ai-support/internal/llm"
	"encoding/json"
	"net/http"
	"strings"
)

func RegisterResilientRoutes(mux *http.ServeMux) {
	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// POST http://localhost:8080/api/support/smart-chat
	// Content-Type: application/json
	//
	// {
	//   "message": "商城支持几天无理由退货？",
	//   "primary_provider": "deepseek",
	//   "simulate_primary_down": false
	// }
	mux.HandleFunc("POST /api/support/smart-chat", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Message             string `json:"message"`
			PrimaryProvider     string `json:"primary_provider"`
			SimulatePrimaryDown bool   `json:"simulate_primary_down"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		msg := strings.TrimSpace(body.Message)
		if msg == "" {
			WriteJSON(w, 400, map[string]string{"error": "消息不能为空"})
			return
		}
		primary := body.PrimaryProvider
		if primary == "" {
			primary = "deepseek"
		}
		used := primary
		if body.SimulatePrimaryDown {
			used = "qwen"
		}
		model := config.Providers[used].Model
		reply, hit := cache.LookupOrStore(msg, func() string { return llm.CallLLM(used, model, msg) })
		outUsed := used
		if hit {
			outUsed = "cache"
		}
		WriteJSON(w, 200, map[string]any{
			"reply":         reply,
			"cache_hit":     hit,
			"provider_used": outUsed,
			"fallback_used": !hit && body.SimulatePrimaryDown,
		})
	})

	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// GET http://localhost:8080/api/support/cache-stats
	mux.HandleFunc("GET /api/support/cache-stats", func(w http.ResponseWriter, r *http.Request) {
		WriteJSON(w, 200, cache.Stats())
	})
}
