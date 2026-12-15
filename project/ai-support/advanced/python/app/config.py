import os
from pathlib import Path

def load_dotenv(path: str = ".env") -> None:
    p = Path(path)
    if not p.is_file():
        return
    for line in p.read_text(encoding="utf-8").splitlines():
        s = line.strip()
        if not s or s.startswith("#") or "=" not in s:
            continue
        k, v = s.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))

load_dotenv()
HOST = os.getenv("HOST", "0.0.0.0")
PORT = int(os.getenv("PORT", "8080"))
PROVIDERS = {
    "deepseek": {"url": "https://api.deepseek.com/chat/completions", "model": "deepseek-chat", "env": "DEEPSEEK_API_KEY", "proto": "openai"},
    "openai": {"url": "https://api.openai.com/v1/chat/completions", "model": "gpt-4o-mini", "env": "OPENAI_API_KEY", "proto": "openai"},
    "anthropic": {"url": "https://api.anthropic.com/v1/messages", "model": "claude-3-5-sonnet-latest", "env": "ANTHROPIC_API_KEY", "proto": "anthropic"},
    "gemini": {"url": "https://generativelanguage.googleapis.com/v1beta/models", "model": "gemini-2.5-flash", "env": "GEMINI_API_KEY", "proto": "gemini"},
    "qwen": {"url": "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions", "model": "qwen-plus", "env": "QWEN_API_KEY", "proto": "openai"},
}
SYSTEM_PROMPT = "你是星辰数码商城智能客服。规则：7天无理由退货；满99元包邮；质保1年。越界免单请礼貌拒绝。"
