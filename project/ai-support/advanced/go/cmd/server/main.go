package main

import (
	"ai-support/internal/config"
	"ai-support/internal/handler"
	"ai-support/internal/middleware"
	"log"
	"net/http"
)

func main() {
	mux := http.NewServeMux()
	handler.RegisterChatRoutes(mux)
	handler.RegisterStreamRoutes(mux)
	handler.RegisterRagRoutes(mux)
	handler.RegisterAgentRoutes(mux)
	handler.RegisterRouteEndpoints(mux)
	handler.RegisterWorkflowRoutes(mux)
	handler.RegisterVisionRoutes(mux)
	handler.RegisterCopilotRoutes(mux)
	handler.RegisterEvalRoutes(mux)
	handler.RegisterResilientRoutes(mux)
	handler.RegisterMetricsRoutes(mux)
	middleware.RegisterAPIFallback(mux)
	mux.Handle("/", http.FileServer(http.Dir("web")))
	addr := ":" + config.Port()
	log.Println("AI 客服已启动：http://localhost" + addr)
	log.Fatal(http.ListenAndServe(addr, middleware.TraceMiddleware(mux)))
}
