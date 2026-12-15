package handler

import (
	"ai-support/internal/rag"
	"encoding/json"
	"net/http"
	"strings"
)

func RegisterRagRoutes(mux *http.ServeMux) {
	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// GET http://localhost:8080/api/support/kb
	mux.HandleFunc("GET /api/support/kb", func(w http.ResponseWriter, r *http.Request) {
		WriteJSON(w, 200, rag.LoadKB())
	})

	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// POST http://localhost:8080/api/support/rag
	// Content-Type: application/json
	//
	// {
	//   "question": "买完耳机怎么开发票报销？"
	// }
	mux.HandleFunc("POST /api/support/rag", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Question string `json:"question"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		q := strings.TrimSpace(body.Question)
		if q == "" {
			WriteJSON(w, 400, map[string]string{"error": "问题不能为空"})
			return
		}
		hits := rag.Retrieve(q)
		if len(hits) == 0 {
			WriteJSON(w, 200, map[string]any{
				"reply":          "抱歉，商城知识库暂未收录该问题，已为您准备转接人工客服。",
				"sources":        []string{},
				"transfer_human": true,
			})
			return
		}
		sources := make([]string, 0, len(hits))
		for _, h := range hits {
			sources = append(sources, h.ID)
		}
		WriteJSON(w, 200, map[string]any{
			"reply":          "根据《" + hits[0].Title + "》：" + hits[0].Content,
			"sources":        sources,
			"transfer_human": false,
		})
	})

	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// POST http://localhost:8080/api/support/hybrid-search
	// Content-Type: application/json
	//
	// {
	//   "query": "耳机左耳没声音怎么处理",
	//   "min_score": 0.3
	// }
	mux.HandleFunc("POST /api/support/hybrid-search", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Query    string   `json:"query"`
			MinScore *float64 `json:"min_score"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		q := strings.TrimSpace(body.Query)
		if q == "" {
			WriteJSON(w, 400, map[string]string{"error": "查询词不能为空"})
			return
		}
		ms := 0.3
		if body.MinScore != nil {
			ms = *body.MinScore
		}
		res := rag.HybridSearch(q, ms)
		WriteJSON(w, 200, map[string]any{"results": res, "transfer_human": len(res) == 0})
	})
}
