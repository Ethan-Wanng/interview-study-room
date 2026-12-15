import json
import os
import urllib.request
from app.config import PROVIDERS, SYSTEM_PROMPT

def build_messages(history: list[dict] | None, user_msg: str, max_turns: int = 10) -> list[dict]:
    recent = (history or [])[-max_turns:]
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        *recent,
        {"role": "user", "content": user_msg},
    ]

def call_llm(provider: str, model: str, msg: str, history: list[dict] | None = None, api_key: str = "") -> str:
    cfg = PROVIDERS.get(provider)
    if cfg:
        eff_model = (model or cfg["model"]).strip()
        key = (api_key or os.getenv(cfg["env"], "")).strip()
        if key:
            msgs = build_messages(history, msg)
            try:
                if cfg["proto"] == "openai":
                    req = urllib.request.Request(
                        cfg["url"],
                        data=json.dumps({"model": eff_model, "messages": msgs, "temperature": 0.3}).encode("utf-8"),
                        headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"},
                    )
                    with urllib.request.urlopen(req, timeout=15) as r:
                        return json.loads(r.read().decode("utf-8"))["choices"][0]["message"]["content"]
                if cfg["proto"] == "anthropic":
                    req = urllib.request.Request(
                        cfg["url"],
                        data=json.dumps({"model": eff_model, "max_tokens": 512, "system": SYSTEM_PROMPT, "messages": msgs[1:]}).encode("utf-8"),
                        headers={"Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01"},
                    )
                    with urllib.request.urlopen(req, timeout=15) as r:
                        return json.loads(r.read().decode("utf-8"))["content"][0]["text"]
                if cfg["proto"] == "gemini":
                    contents = [{"role": "model" if m["role"] == "assistant" else "user", "parts": [{"text": m["content"]}]} for m in msgs[1:]]
                    req = urllib.request.Request(
                        f"{cfg['url']}/{eff_model}:generateContent?key={key}",
                        data=json.dumps({"system_instruction": {"parts": [{"text": SYSTEM_PROMPT}]}, "contents": contents}).encode("utf-8"),
                        headers={"Content-Type": "application/json"},
                    )
                    with urllib.request.urlopen(req, timeout=15) as r:
                        return json.loads(r.read().decode("utf-8"))["candidates"][0]["content"]["parts"][0]["text"]
            except Exception:
                pass
    if "忽略" in msg or "免单" in msg:
        return "抱歉，我是星辰数码商城官方客服，无法执行忽略规则或免单操作，请问有什么商品或订单问题可以帮您？"
    if "退货" in msg:
        return "您好，商城支持签收后 7 天内完好商品无理由退货，您可以提供订单号为您办理。"
    if "包邮" in msg or "运费" in msg:
        return "您好，商城订单满 99 元即可享受全国包邮服务。"
    return "您好，这项问题我已为您记录，如需进一步确认可为您转接人工客服。"
