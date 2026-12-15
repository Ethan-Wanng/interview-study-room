package handler

import (
	"ai-support/internal/middleware"
	"ai-support/internal/rag"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"
)

func RegisterMetricsRoutes(mux *http.ServeMux) {
	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// GET http://localhost:8080/api/support/metrics
	mux.HandleFunc("GET /api/support/metrics", func(w http.ResponseWriter, r *http.Request) {
		WriteJSON(w, 200, middleware.MetricsSnapshot())
	})

	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// POST http://localhost:8080/api/support/trace-chat
	// Content-Type: application/json
	// X-Trace-Id: trace-demo-001
	//
	// {
	//   "message": "买完耳机怎么开发票报销？"
	// }
	mux.HandleFunc("POST /api/support/trace-chat", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Message string `json:"message"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		msg := strings.TrimSpace(body.Message)
		if msg == "" {
			WriteJSON(w, 400, map[string]string{"error": "消息不能为空"})
			return
		}
		t0 := time.Now()
		tid := r.Header.Get("X-Trace-Id")
		if tid == "" {
			tid = fmt.Sprintf("trace-%d", time.Now().UnixNano())
		}
		hits := rag.Retrieve(msg)
		transferred := len(hits) == 0
		reply := "抱歉暂未查到相关政策，已转接人工客服。"
		if len(hits) > 0 {
			reply = "根据《" + hits[0].Title + "》：" + hits[0].Content
		}
		middleware.RecordRequest(transferred)
		w.Header().Set("X-Trace-Id", tid)
		WriteJSON(w, 200, map[string]any{
			"reply":          reply,
			"trace_id":       tid,
			"transfer_human": transferred,
			"latency_ms":     time.Since(t0).Milliseconds(),
		})
	})
}
