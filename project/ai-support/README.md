# 智能 AI 客服实战（完整 14 关可运行源码 · 标准版 / 进阶版）

本目录提供课程《智能 AI 客服实战（14 关）》的完整可运行源码，按代码风格提供 **标准版** 与 **进阶版** 两套目录，功能接口完全一致，均已通过全部 14 关自动化验收（`checks/check_all.py`）：

| 版本 | 目录 | 写法特点 | 适用场景 |
| --- | --- | --- | --- |
| **标准版** | [`standard/`](./standard) | 独立辅助函数（如 `rank_by_field`、`count_hits`、`contains_any`）+ 显式循环，零超长一行推导式 | 零基础 / 新手跟练、逐行调试 |
| **进阶版** | [`advanced/`](./advanced) | Python 推导式 / 生成器 / `lambda` / `any/all` 与 Node.js 函数式链式调用，清爽紧凑 | 对照地道进阶写法与代码重构 |

两套目录下均包含完整四端工程：
- `python/`：Python 3.10+（FastAPI + Uvicorn）+ 原生 HTML 工作台 + `index.http` + 14 关验收脚本 + Dockerfile + CI
- `node/`：Node.js 18+（Express）+ 原生 HTML 工作台 + `index.http` + 14 关验收脚本 + Dockerfile + CI
- `go/`：Go 1.22+（标准库 `net/http`，零外部依赖）+ 原生 HTML 工作台 + `index.http` + 14 关验收脚本 + Dockerfile + CI
- `react-web/`：React + Vite 独立前端工作台（直连任一后端的 8080 端口，支持网页端配置 API Key）

## 快速开始

任选 `standard/` 或 `advanced/` 进入对应语言目录启动即可（默认零费用离线模式，无需 API Key 即可跑通全部 14 关验收）：

```bash
# 以标准版 Python 为例：
cd standard/python
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --port 8080
# 另一个终端一键回归全部 14 关：
python checks/check_all.py
```

详见 [`standard/README.md`](./standard/README.md) 与 [`advanced/README.md`](./advanced/README.md)。
