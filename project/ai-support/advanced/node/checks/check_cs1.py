import json
from pathlib import Path

ROOT = Path(".")
passed = 0

def check(name, ok):
    global passed
    print(("✓ " if ok else "✗ ") + name)
    passed += bool(ok)

check(".gitignore 与 .env.example 已就位", (ROOT / ".gitignore").is_file() and (ROOT / ".env.example").is_file())

if (ROOT / "go.mod").is_file():
    base = ROOT / "internal"
    layers = ["config", "middleware", "handler", "service", "llm", "rag", "tools", "workflow", "guard", "cache", "eval", "store"]
    static_dir = ROOT / "web"
    pkg_ok = (ROOT / "cmd" / "server").is_dir()
elif (ROOT / "package.json").is_file():
    base = ROOT / "src"
    layers = ["middleware", "routes", "services", "llm", "rag", "tools", "workflow", "guard", "cache", "eval", "store"]
    static_dir = ROOT / "public"
    pkg_ok = True
else:
    base = ROOT / "app"
    layers = ["middleware", "routers", "services", "llm", "rag", "tools", "workflow", "guard", "cache", "eval", "store"]
    static_dir = ROOT / "web"
    pkg_ok = (base / "__init__.py").is_file() and all((base / d / "__init__.py").is_file() for d in layers)

check("四层工程子目录结构完整", all((base / d).is_dir() for d in layers) and pkg_ok)
check("checks、data 与静态页目录已创建", (ROOT / "checks").is_dir() and (ROOT / "data").is_dir() and static_dir.is_dir())

kb_path = ROOT / "data" / "kb.json"
kb = json.loads(kb_path.read_text(encoding="utf-8")) if kb_path.is_file() else []
kb_ids = {d.get("id") for d in kb if isinstance(d, dict) and d.get("keywords") and d.get("content")}
check("data/kb.json 包含 4 条知识文档", isinstance(kb, list) and len(kb) == 4 and {"kb-return", "kb-shipping", "kb-warranty", "kb-invoice"} == kb_ids)

print(f"\n通过 {passed} / 4")
