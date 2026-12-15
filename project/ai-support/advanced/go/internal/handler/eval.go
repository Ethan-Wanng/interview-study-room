package handler

import (
	"ai-support/internal/eval"
	"encoding/json"
	"net/http"
)

func RegisterEvalRoutes(mux *http.ServeMux) {
	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// GET http://localhost:8080/api/support/eval/cases
	mux.HandleFunc("GET /api/support/eval/cases", func(w http.ResponseWriter, r *http.Request) {
		WriteJSON(w, 200, eval.LoadDefaultCases())
	})

	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// POST http://localhost:8080/api/support/eval
	// Content-Type: application/json
	//
	// {
	//   "use_default": true
	// }
	mux.HandleFunc("POST /api/support/eval", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			UseDefault bool        `json:"use_default"`
			Cases      []eval.Case `json:"cases"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		cases := body.Cases
		if body.UseDefault {
			cases = eval.LoadDefaultCases()
		}
		if len(cases) == 0 {
			WriteJSON(w, 400, map[string]string{"error": "评测用例不能为空"})
			return
		}
		WriteJSON(w, 200, eval.RunEval(cases))
	})
}
