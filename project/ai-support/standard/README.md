# 智能 AI 客服实战 · 标准版源码（Standard）

采用清晰直观的中级标准写法：独立命名辅助函数（如 `count_hits`、`rank_by_field`、`contains_any`）、显式 `for` 循环与多行结构化返回，零嵌套推导式，适合新手与跟练对照，已通过全部 14 关自动化回归验收。

## 目录结构

- `python/`：Python 3.10+（FastAPI + Uvicorn）+ 原生 HTML 工作台 + 14 关验收脚本 + Dockerfile + CI
- `node/`：Node.js 18+（Express）+ 原生 HTML 工作台 + 14 关验收脚本 + Dockerfile + CI
- `go/`：Go 1.22+（标准库 `net/http`，零第三方依赖）+ 原生 HTML 工作台 + 14 关验收脚本 + Dockerfile + CI
- `react-web/`：React + Vite 独立前端工作台（通过 `/api` 代理直连任一后端的 8080 端口）

## 快速启动与 14 关一键验收

> 无需配置任何 API Key 即可启动并跑通全部 14 关自动验收；每个后端目录下均附带 `index.http`，可在 PyCharm / IntelliJ / GoLand / WebStorm 或 VS Code（REST Client）中一键测试全部接口。

### 1. Python 版
```bash
cd python
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --port 8080
# 新开终端运行全量 14 关验收：
python checks/check_all.py
```

### 2. Node.js 版
```bash
cd node
npm install
node app.js
# 新开终端运行全量 14 关验收：
python checks/check_all.py
```

### 3. Go 版（零外部依赖）
```bash
cd go
go run ./cmd/server
# 新开终端运行全量 14 关验收：
python checks/check_all.py
```

### 4. React 前端工作台（可选）
保持任一后端在 `http://localhost:8080` 运行，新开终端：
```bash
cd react-web
npm install
npm run dev
```
