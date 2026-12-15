package middleware

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"log"
	"net/http"
	"time"
)

func writeErrJSON(w http.ResponseWriter, code int, msg string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(map[string]string{"error": msg})
}

type statusWriter struct {
	http.ResponseWriter
	code int
}

func (s *statusWriter) WriteHeader(c int) {
	s.code = c
	s.ResponseWriter.WriteHeader(c)
}

func (s *statusWriter) Flush() {
	if f, ok := s.ResponseWriter.(http.Flusher); ok {
		f.Flush()
	}
}

func nextID() string {
	b := make([]byte, 4)
	_, _ = rand.Read(b)
	return "req-" + hex.EncodeToString(b)
}

func TraceMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		rid := r.Header.Get("X-Request-Id")
		if rid == "" {
			rid = nextID()
		}
		w.Header().Set("X-Request-Id", rid)
		sw := &statusWriter{ResponseWriter: w, code: 200}
		start := time.Now()
		defer func() {
			if rec := recover(); rec != nil {
				log.Printf("%s PANIC %v", rid, rec)
				writeErrJSON(w, 500, "服务器内部错误")
			}
		}()
		next.ServeHTTP(sw, r)
		log.Printf("%s %s %s %d %s", rid, r.Method, r.URL.Path, sw.code, time.Since(start).Round(time.Millisecond))
	})
}

func RegisterAPIFallback(mux *http.ServeMux) {
	// 接口测试（新建 index.http 粘贴下方请求即可运行）：
	// GET http://localhost:8080/api/unknown-endpoint
	// X-Request-Id: req-demo-404
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		writeErrJSON(w, 404, "接口不存在")
	})
}
