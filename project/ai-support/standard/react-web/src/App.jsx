import { useEffect, useState } from "react";

const DEFAULT_PROVIDERS = [
  { id: "deepseek", model: "deepseek-chat" },
  { id: "openai", model: "gpt-4o-mini" },
  { id: "anthropic", model: "claude-3-5-sonnet-latest" },
  { id: "gemini", model: "gemini-2.5-flash" },
  { id: "qwen", model: "qwen-plus" },
];
const QUICK_CHIPS = [
  { label: "ORD-1002 退货", q: "我要把 ORD-1002 退货" },
  { label: "开发票", q: "买完耳机怎么开发票报销？" },
  { label: "售前导购", q: "预算300元推荐哪款耳机？" },
  { label: "愤怒投诉", q: "太差劲了我要打12315投诉你们" },
];

export default function App() {
  const [text, setText] = useState("");
  const [msgs, setMsgs] = useState([]);
  const [providers, setProviders] = useState(DEFAULT_PROVIDERS);
  const [cfgOpen, setCfgOpen] = useState(false);
  const [cfgMsg, setCfgMsg] = useState("");
  const [cfg, setCfg] = useState(() => JSON.parse(localStorage.getItem("ai_sup_cfg") || "null") || { provider: "deepseek", model: "deepseek-chat", apiKey: "", userId: "alice", dailyLimit: 50 });
  const [state, setState] = useState({ intent: "general", sentiment: "normal", escalate: false });

  useEffect(() => {
    fetch("/api/providers").then((r) => (r.ok ? r.json() : null)).then((d) => { if (Array.isArray(d) && d.length) setProviders(d); }).catch(() => {});
  }, []);

  async function saveConfig() {
    localStorage.setItem("ai_sup_cfg", JSON.stringify(cfg));
    const r = await fetch("/api/support/user-config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_guest: cfg.userId === "guest", user_id: cfg.userId, provider: cfg.provider, api_key: cfg.apiKey, daily_limit: Number(cfg.dailyLimit) || 50 }),
    });
    const d = await r.json().catch(() => ({}));
    setCfgMsg(r.ok ? "已保存" : (d.error || "保存失败"));
  }

  async function clearChat() {
    await fetch("/api/support/sessions/web-demo", { method: "DELETE" }).catch(() => {});
    setMsgs([]);
    setState({ intent: "general", sentiment: "normal", escalate: false });
  }

  async function onSend(e, preset) {
    if (e) e.preventDefault();
    const msg = (preset ?? text).trim();
    if (!msg) return;
    if (!preset) setText("");
    setMsgs((prev) => [...prev, { role: "me", content: msg }]);

    const res = await fetch("/api/support/route", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: msg }) });
    const data = await res.json();
    setState({ intent: data.intent, sentiment: data.sentiment, escalate: Boolean(data.escalate) });
    if (data.escalate) {
      setMsgs((prev) => [...prev, { role: "bot", content: data.reply, badge: "VIP 加急" }]);
      return;
    }
    if (/ORD-\d+/.test(msg)) {
      const ar = await fetch("/api/support/agent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user_id: cfg.userId, message: msg }) });
      const ad = await ar.json();
      setMsgs((prev) => [...prev, { role: "bot", content: ar.ok ? ad.reply : (ad.error || "请求受限"), badge: ad.ticket_id ? `工单 ${ad.ticket_id}` : (ad.tool_used || `HTTP ${ar.status}`) }]);
      return;
    }
    const rr = await fetch("/api/support/rag", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: msg }) });
    const rd = await rr.json();
    if (rd.sources?.length) {
      setMsgs((prev) => [...prev, { role: "bot", content: rd.reply, badge: `来源 ${rd.sources.join(",")}` }]);
      return;
    }
    const badge = `${cfg.apiKey ? cfg.provider : "离线"} · SSE`;
    setMsgs((prev) => [...prev, { role: "bot", content: "", badge }]);
    const sr = await fetch("/api/support/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: "web-demo", provider: cfg.provider, model: cfg.model, api_key: cfg.apiKey, message: msg }),
    });
    const reader = sr.body.getReader(), dec = new TextDecoder();
    let buf = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      for (const part of buf.split("\n\n").slice(0, -1)) {
        if (part.startsWith("data:")) {
          const raw = part.slice(5).trim();
          if (raw !== "[DONE]") {
            const delta = JSON.parse(raw).delta || "";
            setMsgs((prev) => { const copy = prev.slice(); copy[copy.length - 1] = { ...copy[copy.length - 1], content: copy[copy.length - 1].content + delta }; return copy; });
          }
        }
      }
      buf = buf.split("\n\n").slice(-1)[0];
    }
  }

  const btnStyle = { padding: "6px 12px", borderRadius: 9, border: "1px solid #cbd5e1", background: "#fff", color: "#334155", fontSize: 13, cursor: "pointer" };
  const priStyle = { ...btnStyle, background: "#2563eb", borderColor: "#2563eb", color: "#fff", fontWeight: 600 };
  const inpStyle = { width: "100%", padding: "7px 10px", border: "1px solid #cbd5e1", borderRadius: 8, fontSize: 13 };

  return (
    <div style={{ minHeight: "100vh", background: "#f1f5f9", padding: "24px 14px", fontFamily: "system-ui, -apple-system, sans-serif", color: "#0f172a" }}>
      <div style={{ maxWidth: 760, margin: "0 auto", background: "#fff", border: "1px solid #e2e8f0", borderRadius: 18, boxShadow: "0 12px 32px -12px rgba(15,23,42,.08)", overflow: "hidden" }}>
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "14px 18px", borderBottom: "1px solid #e2e8f0", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <strong style={{ fontSize: 16 }}>星辰智能客服</strong>
            <span style={{ fontSize: 12, padding: "2px 9px", borderRadius: 999, background: cfg.apiKey ? "#ecfdf5" : "#f1f5f9", color: cfg.apiKey ? "#047857" : "#475569", border: `1px solid ${cfg.apiKey ? "#a7f3d0" : "#e2e8f0"}` }}>
              {cfg.apiKey ? `实连 · ${cfg.provider}` : "离线模式"}
            </span>
            <span style={{ fontSize: 12, padding: "2px 9px", borderRadius: 999, background: state.sentiment === "angry" ? "#fef2f2" : "#f1f5f9", color: state.sentiment === "angry" ? "#b91c1c" : "#475569", border: `1px solid ${state.sentiment === "angry" ? "#fecaca" : "#e2e8f0"}` }}>
              {state.intent} · {state.sentiment}
            </span>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" style={btnStyle} onClick={() => setCfgOpen((v) => !v)}>API 配置</button>
            <button type="button" style={btnStyle} onClick={clearChat}>清空会话</button>
          </div>
        </header>

        {cfgOpen && (
          <section style={{ padding: "14px 18px", background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))", gap: 10 }}>
              <div>
                <div style={{ fontSize: 12, color: "#475569", marginBottom: 4, fontWeight: 600 }}>厂商</div>
                <select style={inpStyle} value={cfg.provider} onChange={(e) => { const p = providers.find((x) => x.id === e.target.value); setCfg({ ...cfg, provider: e.target.value, model: p ? p.model : cfg.model }); }}>
                  {providers.map((p) => <option key={p.id} value={p.id}>{p.id} ({p.model})</option>)}
                </select>
              </div>
              <div>
                <div style={{ fontSize: 12, color: "#475569", marginBottom: 4, fontWeight: 600 }}>模型</div>
                <input style={inpStyle} value={cfg.model} onChange={(e) => setCfg({ ...cfg, model: e.target.value })} placeholder="deepseek-chat" />
              </div>
              <div>
                <div style={{ fontSize: 12, color: "#475569", marginBottom: 4, fontWeight: 600 }}>API Key</div>
                <input style={inpStyle} type="password" value={cfg.apiKey} onChange={(e) => setCfg({ ...cfg, apiKey: e.target.value })} placeholder="sk-..." />
              </div>
              <div>
                <div style={{ fontSize: 12, color: "#475569", marginBottom: 4, fontWeight: 600 }}>用户 ID</div>
                <input style={inpStyle} value={cfg.userId} onChange={(e) => setCfg({ ...cfg, userId: e.target.value })} placeholder="alice" />
              </div>
              <div>
                <div style={{ fontSize: 12, color: "#475569", marginBottom: 4, fontWeight: 600 }}>每日限额</div>
                <input style={inpStyle} type="number" min="1" value={cfg.dailyLimit} onChange={(e) => setCfg({ ...cfg, dailyLimit: Number(e.target.value) })} />
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}>
              <button type="button" style={priStyle} onClick={saveConfig}>保存配置</button>
              <button type="button" style={btnStyle} onClick={() => { const next = { ...cfg, apiKey: "" }; setCfg(next); localStorage.setItem("ai_sup_cfg", JSON.stringify(next)); setCfgMsg("已切回离线模式"); }}>清空密钥</button>
              {cfgMsg && <span style={{ fontSize: 12, color: cfgMsg.includes("失败") || cfgMsg.includes("禁止") ? "#b91c1c" : "#047857" }}>{cfgMsg}</span>}
            </div>
          </section>
        )}

        {state.escalate && <div style={{ padding: "10px 18px", background: "#fef2f2", color: "#b91c1c", borderBottom: "1px solid #fecaca", fontWeight: 600, fontSize: 13 }}>已加急转接 VIP 人工专员</div>}

        <main style={{ height: 360, overflowY: "auto", padding: "16px 18px", background: "#f8fafc", display: "flex", flexDirection: "column", gap: 10 }}>
          {msgs.length === 0 && <div style={{ margin: "auto", color: "#94a3b8", fontSize: 13 }}>暂无对话</div>}
          {msgs.map((m, i) => (
            <div key={i} style={{ display: "flex", flexDirection: "column", maxWidth: "82%", alignSelf: m.role === "me" ? "flex-end" : "flex-start", alignItems: m.role === "me" ? "flex-end" : "flex-start" }}>
              <div style={{ padding: "9px 13px", borderRadius: 14, background: m.role === "me" ? "#2563eb" : "#fff", color: m.role === "me" ? "#fff" : "#0f172a", border: m.role === "me" ? "none" : "1px solid #e2e8f0", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                {m.content}
              </div>
              {m.badge && <span style={{ marginTop: 4, fontSize: 11, padding: "1px 7px", borderRadius: 6, background: "#eff6ff", color: "#1d4ed8" }}>{m.badge}</span>}
            </div>
          ))}
        </main>

        <footer style={{ padding: "12px 18px", borderTop: "1px solid #e2e8f0", background: "#fff" }}>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
            {QUICK_CHIPS.map((c) => (
              <button key={c.label} type="button" onClick={() => onSend(null, c.q)} style={{ padding: "4px 10px", border: "1px solid #e2e8f0", borderRadius: 999, background: "#f8fafc", color: "#334155", cursor: "pointer", fontSize: 12 }}>
                {c.label}
              </button>
            ))}
          </div>
          <form onSubmit={(e) => onSend(e)} style={{ display: "flex", gap: 8 }}>
            <input style={{ flex: 1, padding: "9px 12px", border: "1px solid #cbd5e1", borderRadius: 10, fontSize: 14 }} value={text} onChange={(e) => setText(e.target.value)} placeholder="输入问题" />
            <button type="submit" style={priStyle}>发送</button>
          </form>
        </footer>
      </div>
    </div>
  );
}
