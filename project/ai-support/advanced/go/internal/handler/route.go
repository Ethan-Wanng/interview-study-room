package handler

import (
	"ai-support/internal/service"
	"encoding/json"
	"net/http"
	"strings"
)

func RegisterRouteEndpoints(mux *http.ServeMux) {
	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// POST http://localhost:8080/api/support/route
	// Content-Type: application/json
	//
	// {
	//   "message": "太差劲了，我要打 12315 投诉你们！"
	// }
	mux.HandleFunc("POST /api/support/route", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Message string `json:"message"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		msg := strings.TrimSpace(body.Message)
		if msg == "" {
			WriteJSON(w, 400, map[string]string{"error": "消息不能为空"})
			return
		}
		WriteJSON(w, 200, service.RouteMessage(msg))
	})
}
