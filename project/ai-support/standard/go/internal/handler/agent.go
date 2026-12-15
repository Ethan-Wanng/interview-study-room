package handler

import (
	"ai-support/internal/store"
	"ai-support/internal/tools"
	"encoding/json"
	"net/http"
	"regexp"
	"strings"
)

var agentOrderRe = regexp.MustCompile(`ORD-\d+`)

func RegisterAgentRoutes(mux *http.ServeMux) {
	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// POST http://localhost:8080/api/support/user-config
	// Content-Type: application/json
	//
	// {
	//   "is_guest": false,
	//   "user_id": "alice",
	//   "provider": "deepseek",
	//   "api_key": "",
	//   "daily_limit": 50
	// }
	mux.HandleFunc("POST /api/support/user-config", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			IsGuest    bool   `json:"is_guest"`
			UserID     string `json:"user_id"`
			Provider   string `json:"provider"`
			APIKey     string `json:"api_key"`
			DailyLimit int    `json:"daily_limit"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		if body.IsGuest {
			WriteJSON(w, 403, map[string]string{"error": "游客模式禁止更换 API Key"})
			return
		}
		uid := strings.TrimSpace(body.UserID)
		if uid == "" {
			WriteJSON(w, 400, map[string]string{"error": "缺少 user_id"})
			return
		}
		if body.Provider == "" {
			body.Provider = "deepseek"
		}
		if body.DailyLimit <= 0 {
			body.DailyLimit = 50
		}
		store.OrderMu.Lock()
		store.UserConfigs[uid] = &store.UserCfg{Provider: body.Provider, APIKey: strings.TrimSpace(body.APIKey), DailyLimit: body.DailyLimit}
		store.OrderMu.Unlock()
		WriteJSON(w, 200, map[string]any{"saved": true, "user_id": uid, "provider": body.Provider})
	})

	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// POST http://localhost:8080/api/support/agent
	// Content-Type: application/json
	//
	// {
	//   "user_id": "alice",
	//   "message": "我要把 ORD-1002 退货"
	// }
	mux.HandleFunc("POST /api/support/agent", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			UserID  string `json:"user_id"`
			Message string `json:"message"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		msg := strings.TrimSpace(body.Message)
		if msg == "" {
			WriteJSON(w, 400, map[string]string{"error": "消息不能为空"})
			return
		}
		provider := "deepseek"
		store.OrderMu.Lock()
		if cfg := store.UserConfigs[body.UserID]; cfg != nil {
			if cfg.Used >= cfg.DailyLimit {
				store.OrderMu.Unlock()
				WriteJSON(w, 429, map[string]string{"error": "已超过今日自设调用上限"})
				return
			}
			cfg.Used++
			provider = cfg.Provider
		}
		store.OrderMu.Unlock()
		oid := agentOrderRe.FindString(msg)
		out := map[string]any{"tool_used": nil, "allowed": true, "ticket_id": nil, "reply": "请提供订单号。"}
		if oid != "" {
			out = tools.RunOrderTool(msg, oid)
		}
		out["provider"] = provider
		out["order_id"] = oid
		WriteJSON(w, 200, out)
	})
}
