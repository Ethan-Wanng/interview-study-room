'use client';
import '../../ai/ai.css';
import '../interview.css';
import './debug-lab.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
 AlertTriangle,
 ArrowLeft,
 Bot,
 CheckCircle2,
 Eye,
 EyeOff,
 Lightbulb,
 Loader2,
 Play,
 RotateCcw,
 Square,
 XCircle,
} from 'lucide-react';
import SiteHeader from '../../components/site-header';
import { useI18n } from '../../components/i18n';
import { codeEditing } from '../../ai/code-input';
import AiDock, { type DockRequest } from '../../ai/ai-dock';
import { runPlaygroundCode, type PlaygroundRunResult } from '@/lib/playground-runner';
import { noteLocalWrite } from '../../components/cloud-sync';
import { DEBUG_INCIDENTS, type DebugIncident } from '@/content/debug-incidents';

type SavedDebugState = {
 passed: string[];
 best: Record<string, number>;
 codes?: Record<string, string>;
};

const STORAGE_PREFIX = 'debug-lab-journey:v1:';

function readSaved(username: string): SavedDebugState {
 if (typeof window === 'undefined') return { passed: [], best: {}, codes: {} };
 try {
  const raw = window.localStorage.getItem(STORAGE_PREFIX + (username || 'guest'));
  if (!raw) return { passed: [], best: {}, codes: {} };
  const p = JSON.parse(raw) as Partial<SavedDebugState>;
  return {
   passed: Array.isArray(p.passed) ? p.passed.filter((x): x is string => typeof x === 'string') : [],
   best: p.best && typeof p.best === 'object' ? p.best : {},
   codes: p.codes && typeof p.codes === 'object' ? p.codes : {},
  };
 } catch {
  return { passed: [], best: {}, codes: {} };
 }
}

function writeSaved(username: string, next: SavedDebugState): void {
 if (typeof window === 'undefined') return;
 const key = STORAGE_PREFIX + (username || 'guest');
 try {
  window.localStorage.setItem(key, JSON.stringify(next));
  noteLocalWrite(key);
 } catch {}
}

type ParsedCase = { pass: boolean; label: string };

function parseVerifyCases(stdout: string): ParsedCase[] {
 const out: ParsedCase[] = [];
 const re = /\[(PASS|FAIL)\]\s+([^\r\n|]+)/g;
 let m: RegExpExecArray | null;
 while ((m = re.exec(stdout)) !== null) {
  out.push({
   pass: m[1] === 'PASS',
   label: m[2].trim(),
  });
 }
 return out;
}

export default function DebugLabClient({ username }: { username: string }) {
 const { locale } = useI18n();
 const L = (zh: string, en: string) => (locale === 'en' ? en : zh);
 const en = locale === 'en';

 const [saved, setSaved] = useState<SavedDebugState>({ passed: [], best: {}, codes: {} });
 const [activeId, setActiveId] = useState(DEBUG_INCIDENTS[0].id);
 const [drafts, setDrafts] = useState<Record<string, string>>({});
 const [running, setRunning] = useState(false);
 const [result, setResult] = useState<PlaygroundRunResult | null>(null);
 const [runErr, setRunErr] = useState('');
 const [hintLevel, setHintLevel] = useState(0);
 const [showRootCause, setShowRootCause] = useState(false);
 const [tutorReq, setTutorReq] = useState<DockRequest | undefined>(undefined);

 const taRef = useRef<HTMLTextAreaElement | null>(null);
 const gutterRef = useRef<HTMLPreElement | null>(null);
 const abortRef = useRef<AbortController | null>(null);

 useEffect(() => {
  const s = readSaved(username);
  setSaved(s);
  if (s.codes) setDrafts(s.codes);
 }, [username]);

 useEffect(() => () => abortRef.current?.abort(), []);

 const incident: DebugIncident = useMemo(
  () => DEBUG_INCIDENTS.find(x => x.id === activeId) ?? DEBUG_INCIDENTS[0],
  [activeId],
 );

 const code = drafts[incident.id] ?? incident.starterCode;
 const passedSet = useMemo(() => new Set(saved.passed), [saved.passed]);
 const isPassed = passedSet.has(incident.id);
 const cases = useMemo(() => (result ? parseVerifyCases(result.stdout) : []), [result]);

 const lineNumbers = useMemo(() => {
  const n = Math.max(1, code.split('\n').length);
  return Array.from({ length: n }, (_, i) => String(i + 1)).join('\n');
 }, [code]);

 const syncScroll = () => {
  if (taRef.current && gutterRef.current) {
   gutterRef.current.scrollTop = taRef.current.scrollTop;
  }
 };

 const setCode = (next: string) => {
  setDrafts(prev => {
   const updated = { ...prev, [incident.id]: next };
   writeSaved(username, { ...saved, codes: updated });
   return updated;
  });
 };

 const selectIncident = (id: string) => {
  abortRef.current?.abort();
  setRunning(false);
  setActiveId(id);
  setResult(null);
  setRunErr('');
  setHintLevel(0);
  setShowRootCause(false);
 };

 const resetCode = () => {
  abortRef.current?.abort();
  setRunning(false);
  setResult(null);
  setRunErr('');
  setCode(incident.starterCode);
 };

 const stopRun = () => {
  abortRef.current?.abort();
  abortRef.current = null;
  setRunning(false);
 };

 const runVerify = async () => {
  if (running) return;
  abortRef.current?.abort();
  const ctl = new AbortController();
  abortRef.current = ctl;
  setRunning(true);
  setResult(null);
  setRunErr('');

  try {
   const fullCode = incident.buildVerifyCode(code);
   const res = await runPlaygroundCode(incident.lang, fullCode, { signal: ctl.signal });
   if (ctl.signal.aborted) return;
   setResult(res);
   const parsed = parseVerifyCases(res.stdout);
   const allPassed =
    res.ok &&
    parsed.length > 0 &&
    parsed.every(c => c.pass) &&
    !res.compileErrors;
   if (allPassed) {
    setShowRootCause(true);
    if (!passedSet.has(incident.id)) {
     const nextSaved: SavedDebugState = {
      passed: [...saved.passed, incident.id],
      best: { ...saved.best, [incident.id]: 1 },
      codes: { ...drafts, [incident.id]: code },
     };
     setSaved(nextSaved);
     writeSaved(username, nextSaved);
    }
   }
  } catch (e) {
   if (!ctl.signal.aborted) {
    setRunErr(e instanceof Error ? e.message : L('验证执行失败', 'Verification failed'));
   }
  } finally {
   if (abortRef.current === ctl) abortRef.current = null;
   setRunning(false);
  }
 };

 const applyAiCode = (nextCode: string, runAfter = false) => {
  const clean = nextCode.replace(/\r\n/g, '\n').trim();
  if (!clean) return;
  setCode(clean);
  if (runAfter) void runVerify();
 };

 const hintsList = en ? incident.hints[1] : incident.hints[0];
 const symptomsList = en ? incident.symptoms[1] : incident.symptoms[0];
 const errSummary = [runErr, result?.compileErrors, result?.stderr].filter(Boolean).join('\n');

 return (
  <div className="ai-shell">
   <SiteHeader active="interview" username={username} />
   <main className="ai-main dbl-main">
    <a href="/interview" className="ai-back">
     <ArrowLeft size={16} />
     <span>{L('返回面试', 'Back to Interview')}</span>
    </a>

    <section className="ai-card dbl-head">
     <div>
      <span className="eyebrow">INCIDENT DEBUG LAB</span>
      <h1>{L('线上故障排障沙盒', 'Incident Debug Sandbox')}</h1>
     </div>
     <div className="dbl-head-right">
      <span className="jdr-cache-tag">
       {L(`已修复 ${saved.passed.length}/${DEBUG_INCIDENTS.length}`, `Solved ${saved.passed.length}/${DEBUG_INCIDENTS.length}`)}
      </span>
     </div>
    </section>

    <div className="dbl-list" role="tablist">
     {DEBUG_INCIDENTS.map(item => {
      const ok = passedSet.has(item.id);
      const on = item.id === incident.id;
      return (
       <button
        key={item.id}
        type="button"
        role="tab"
        aria-selected={on}
        className={'dbl-pill' + (on ? ' on' : '') + (ok ? ' done' : '')}
        onClick={() => selectIncident(item.id)}
       >
        {ok && <CheckCircle2 size={14} style={{ color: '#16a34a' }} />}
        <span className="dbl-lang">{item.lang === 'sql' ? 'mysql' : item.lang}</span>
        <span>{en ? item.title[1] : item.title[0]}</span>
       </button>
      );
     })}
    </div>

    <section className="ai-card dbl-toolbar">
     <div className="dbl-toolbar-top">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
       <span className={'jdr-diff ' + incident.difficulty}>{incident.difficulty}</span>
       <h2>{en ? incident.title[1] : incident.title[0]}</h2>
      </div>
      <div className="dbl-actions">
       {running ? (
        <button type="button" className="button secondary" onClick={stopRun}>
         <Square size={14} fill="currentColor" />
         <span>{L('停止', 'Stop')}</span>
        </button>
       ) : (
        <button type="button" className="button primary" onClick={() => void runVerify()}>
         <Play size={15} />
         <span>{L('运行验证', 'Verify Fix')}</span>
        </button>
       )}
       <button
        type="button"
        className="button secondary"
        disabled={hintLevel >= hintsList.length}
        onClick={() => setHintLevel(n => Math.min(hintsList.length, n + 1))}
       >
        <Lightbulb size={15} />
        <span>{L(`提示 (${hintLevel}/${hintsList.length})`, `Hint (${hintLevel}/${hintsList.length})`)}</span>
       </button>
       <button type="button" className="button secondary" onClick={() => setShowRootCause(v => !v)}>
        {showRootCause ? <EyeOff size={15} /> : <Eye size={15} />}
        <span>{showRootCause ? L('收起根因', 'Hide Cause') : L('查看根因', 'Root Cause')}</span>
       </button>
       <button type="button" className="button secondary" onClick={resetCode}>
        <RotateCcw size={15} />
        <span>{L('重置', 'Reset')}</span>
       </button>
       <button
        type="button"
        className="button secondary"
        onClick={() =>
         setTutorReq({
          text: L(
           `排查故障「${incident.title[0]}」，结合当前验证输出提示定位思路，先不要直接替我写出完整答案。`,
           `Help me debug "${incident.title[1]}" using the verification output without giving away the full code yet.`,
          ),
          n: Date.now(),
         })
        }
       >
        <Bot size={15} />
        <span>{L('AI 面试官', 'AI Tutor')}</span>
       </button>
      </div>
     </div>

     <div className="dbl-symptoms">
      {symptomsList.map((s, i) => (
       <span key={i} className="dbl-sym-chip">
        <AlertTriangle size={12} />
        <span>{s}</span>
       </span>
      ))}
      {incident.tags.map(t => (
       <span key={t} className="jdr-qtag">{t}</span>
      ))}
     </div>

     {hintLevel > 0 && (
      <div className="dbl-info-box">
       <strong>{L('排查提示', 'Hints')}</strong>
       {hintsList.slice(0, hintLevel).map((h, i) => (
        <span key={i}>{i + 1}. {h}</span>
       ))}
      </div>
     )}

     {showRootCause && (
      <div className="dbl-info-box">
       <strong>{L('根因剖析', 'Root Cause')}</strong>
       <span>{en ? incident.rootCause[1] : incident.rootCause[0]}</span>
       <div>
        <button
         type="button"
         className="ai-note-pill"
         onClick={() => setCode(incident.referenceCode)}
        >
         <span>{L('载入参考修复', 'Load Reference Fix')}</span>
        </button>
       </div>
      </div>
     )}
    </section>

    <section className="dbl-grid">
     <div className="ai-card dbl-editor-card">
      <div className="dbl-editor-head">
       <span>{incident.lang.toUpperCase()}</span>
       <span>{isPassed ? L('已通过验证', 'Verified') : L('待修复', 'Pending')}</span>
      </div>
      <div className="dbl-editor-wrap">
       <pre ref={gutterRef} className="dbl-gutter" aria-hidden="true">{lineNumbers}</pre>
       <textarea
        ref={el => {
         taRef.current = el;
         codeEditing(el);
        }}
        className="dbl-textarea"
        value={code}
        spellCheck={false}
        aria-label={en ? incident.title[1] : incident.title[0]}
        onScroll={syncScroll}
        onChange={e => setCode(e.target.value)}
       />
      </div>
     </div>

     <div className="ai-card dbl-out-card" aria-live="polite">
      <div className="dbl-out-head">
       <strong>{L('验证用例输出', 'Verification Output')}</strong>
       {running ? (
        <Loader2 size={15} className="ai-spin" />
       ) : result ? (
        <span className={'jdr-diff ' + (result.ok && cases.length && cases.every(c => c.pass) ? '基础' : '高阶')}>
         {result.ok && cases.length && cases.every(c => c.pass)
          ? L(`通过 · ${result.durationMs}ms`, `Passed · ${result.durationMs}ms`)
          : L(`未通过 · ${result.durationMs}ms`, `Failed · ${result.durationMs}ms`)}
        </span>
       ) : null}
      </div>

      {cases.length > 0 && (
       <div className="dbl-cases">
        {cases.map((c, idx) => (
         <div key={idx} className={'dbl-case ' + (c.pass ? 'pass' : 'fail')}>
          {c.pass ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
          <span>{c.label}</span>
         </div>
        ))}
       </div>
      )}

      {runErr && <pre className="dbl-pre err">{runErr}</pre>}
      {result?.compileErrors && <pre className="dbl-pre err">{result.compileErrors}</pre>}
      {result?.stdout && <pre className="dbl-pre">{result.stdout}</pre>}
      {result?.stderr && <pre className="dbl-pre err">{result.stderr}</pre>}
      {!running && !result && !runErr && (
       <div style={{ margin: 'auto', color: 'var(--quiet)', fontSize: 13.5 }}>
        {L('未运行', 'Not run')}
       </div>
      )}
     </div>
    </section>
   </main>

   <AiDock
    context={{
     kind: 'playground',
     playground: {
      lang: incident.lang,
      code,
      output: result?.stdout || '',
      error: errSummary,
     },
    }}
    request={tutorReq}
    chatKey={`debug-lab:${incident.id}`}
    onApplyPlaygroundCode={applyAiCode}
    prompts={[
     L('只指出我当前代码里的并发/边界 Bug，不直接给完整代码', 'Point out the bug in my code without giving the full solution'),
     L('为什么这个生产故障会出现？', 'Why does this production bug happen?'),
    ]}
   />
  </div>
 );
}
