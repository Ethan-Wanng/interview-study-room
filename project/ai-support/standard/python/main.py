import uvicorn
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from app.config import HOST, PORT
from app.middleware.trace import attach_trace_middleware, register_api_fallback
from app.routers import agent, chat, copilot, eval as eval_router, metrics, rag, resilient, route, stream, vision, workflow

app = FastAPI()
attach_trace_middleware(app)
for r in (chat, stream, rag, agent, route, workflow, vision, copilot, eval_router, resilient, metrics):
    app.include_router(r.router)
register_api_fallback(app)
app.mount("/", StaticFiles(directory="web", html=True), name="web")

if __name__ == "__main__":
    uvicorn.run(app, host=HOST, port=PORT)
