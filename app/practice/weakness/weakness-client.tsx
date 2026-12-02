'use client';
import '../../ai/ai.css';
import './weakness.css';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, RotateCcw, Target, Trophy } from 'lucide-react';
import SiteHeader from '../../components/site-header';
import { useI18n } from '../../components/i18n';
import { learnSubjects } from '../../learn/subjects';
import { noteLocalWrite } from '../../components/cloud-sync';
import QuestionCard, { type Item, type Result } from '../../ai/question-card';
import { aiQuizTypes, type AiLevel, type AiQuiz, type Exam } from '@/content/journey';
import type { JdResearchReport } from '@/lib/jd-research-types';

export type WeaknessJdTopic = {
 id: string;
 title: string;
 report: JdResearchReport;
};

type SubjectBundle = {
 levels: AiLevel[];
 exams: Exam[];
};

const SUBJECT_LOADERS: Record<string, () => Promise<SubjectBundle>> = {
 go: async () => {
  const [j, e] = await Promise.all([import('@/content/go-journey'), import('@/content/exams/go')]);
  return { levels: j.goLevels, exams: e.goExams };
 },
 rust: async () => {
  const [j, e] = await Promise.all([import('@/content/rust-journey'), import('@/content/exams/rust')]);
  return { levels: j.rustLevels, exams: e.rustExams };
 },
 python: async () => {
  const [j, e] = await Promise.all([import('@/content/python-journey'), import('@/content/exams/python')]);
  return { levels: j.pythonLevels, exams: e.pythonExams };
 },
 ai: async () => {
  const [j, e] = await Promise.all([import('@/content/ai-journey'), import('@/content/exams/ai')]);
  return { levels: j.aiLevels, exams: e.aiExams };
 },
 backend: async () => {
  const [j, e] = await Promise.all([import('@/content/backend-journey'), import('@/content/exams/backend')]);
  return { levels: j.backendLevels, exams: e.backendExams };
 },
 frontend: async () => {
  const [j, e] = await Promise.all([import('@/content/frontend-journey'), import('@/content/exams/frontend')]);
  return { levels: j.frontendLevels, exams: e.frontendExams };
 },
 english: async () => {
  const [j, e] = await Promise.all([import('@/content/english-journey'), import('@/content/exams/english')]);
  return { levels: j.englishLevels, exams: e.englishExams };
 },
 project: async () => {
  const j = await import('@/content/project-journey');
  return { levels: j.projectLevels, exams: [] };
 },
 'ai-support': async () => {
  const j = await import('@/content/ai-support-journey');
  return { levels: j.aiSupportLevels, exams: [] };
 },
};

type WeakEntry = {
 uid: string;
 sourceKind: 'subject' | 'jd';
 subjectId: string;
 subjectName: string;
 subjectIcon: string;
 storageKey: string;
 chapterTitle: string;
 sourceHref: string;
 quiz: AiQuiz;
 jdTopicId?: string;
};

type StoredMistakeMap = Record<string, string[]>;

function readSubjectMistakeIds(storageKey: string, username: string): string[] {
 if (typeof window === 'undefined') return [];
 try {
  const raw = window.localStorage.getItem(storageKey + (username || 'guest'));
  if (!raw) return [];
  const p = JSON.parse(raw) as { mistakes?: unknown };
  return Array.isArray(p.mistakes) ? p.mistakes.filter((x): x is string => typeof x === 'string') : [];
 } catch {
  return [];
 }
}

function readJdMistakes(username: string, jdTopics: WeaknessJdTopic[]): WeakEntry[] {
 if (typeof window === 'undefined' || !jdTopics.length) return [];
 try {
  const passedRaw = window.localStorage.getItem('jd-special-journey:v1:' + (username || 'guest'));
  const passedSet = new Set<string>(
   passedRaw ? ((JSON.parse(passedRaw) as { passed?: string[] }).passed ?? []) : [],
  );
  const sessRaw = window.localStorage.getItem('jd-special-session:v1:' + (username || 'guest'));
  if (!sessRaw) return [];
  const sess = JSON.parse(sessRaw) as { results?: Record<string, Result> };
  const results = sess.results ?? {};
  const topicMap = new Map(jdTopics.map(t => [t.id, t]));
  const out: WeakEntry[] = [];

  for (const [k, res] of Object.entries(results)) {
   if (!res || res.correct) continue;
   const m = k.match(/^([^:]+):s(\d+):(.+)$/);
   if (!m) continue;
   const [, topicId, stepStr, quizId] = m;
   const topic = topicMap.get(topicId);
   const stepIdx = Number(stepStr);
   const step = topic?.report.roadmap?.[stepIdx];
   const quiz = step?.quizzes?.find(q => q.id === quizId);
   if (!topic || !step || !quiz) continue;
   if (passedSet.has(`${topicId}:${quizId}`)) continue;
   out.push({
    uid: `jd:${k}`,
    sourceKind: 'jd',
    subjectId: `jd:${topicId}`,
    subjectName: topic.title,
    subjectIcon: '🧭',
    storageKey: 'jd-special-journey:v1:',
    chapterTitle: quiz.dimension || step.title,
    sourceHref: `/learn/jd-special?id=${encodeURIComponent(topicId)}&step=${stepIdx}`,
    quiz,
    jdTopicId: topicId,
   });
  }
  return out;
 } catch {
  return [];
 }
}

function removeMistakeFromSubject(storageKey: string, username: string, quizId: string): void {
 if (typeof window === 'undefined') return;
 const fullKey = storageKey + (username || 'guest');
 try {
  const raw = window.localStorage.getItem(fullKey);
  if (!raw) return;
  const parsed = JSON.parse(raw) as { mistakes?: string[]; [k: string]: unknown };
  const prev = Array.isArray(parsed.mistakes) ? parsed.mistakes : [];
  const next = prev.filter(id => id !== quizId);
  if (next.length === prev.length) return;
  window.localStorage.setItem(fullKey, JSON.stringify({ ...parsed, mistakes: next }));
  noteLocalWrite(fullKey);
  window.dispatchEvent(new Event('ai-journey-change'));
 } catch {}
}

function markJdMistakePassed(username: string, topicId: string, quizId: string): void {
 if (typeof window === 'undefined') return;
 const fullKey = 'jd-special-journey:v1:' + (username || 'guest');
 try {
  const raw = window.localStorage.getItem(fullKey);
  const parsed = raw ? (JSON.parse(raw) as { passed?: string[]; best?: Record<string, number> }) : { passed: [], best: {} };
  const set = new Set(Array.isArray(parsed.passed) ? parsed.passed : []);
  set.add(`${topicId}:${quizId}`);
  window.localStorage.setItem(fullKey, JSON.stringify({ ...parsed, passed: [...set] }));
  window.dispatchEvent(new StorageEvent('storage', { key: fullKey }));
 } catch {}
}

function toItem(entry: WeakEntry): Item {
 const q = entry.quiz;
 const order = 'options' in q ? q.options.map((_, i) => i) : [];
 return { id: q.id, level: entry.subjectId, quiz: q, order };
}

export default function WeaknessClient({
 username,
 jdTopics,
}: {
 username: string;
 jdTopics: WeaknessJdTopic[];
}) {
 const { locale } = useI18n();
 const L = (zh: string, en: string) => (locale === 'en' ? en : zh);
 const en = locale === 'en';

 const [loading, setLoading] = useState(true);
 const [entries, setEntries] = useState<WeakEntry[]>([]);
 const [subjectFilter, setSubjectFilter] = useState<string>('all');
 const [typeFilter, setTypeFilter] = useState<string>('all');
 const [clearedCount, setClearedCount] = useState(0);

 const [drillState, setDrillState] = useState<{
  entries: WeakEntry[];
  items: Item[];
  index: number;
  results: (Result | null)[];
  done: boolean;
 } | null>(null);

 const scanAll = async () => {
  setLoading(true);
  try {
   const bySubject: StoredMistakeMap = {};
   for (const s of learnSubjects) {
    const ids = readSubjectMistakeIds(s.storageKey, username);
    if (ids.length) bySubject[s.id] = ids;
   }

   const activeSubjectIds = Object.keys(bySubject);
   const loaded = await Promise.all(
    activeSubjectIds.map(async id => {
     const loader = SUBJECT_LOADERS[id];
     if (!loader) return [id, null] as const;
     return [id, await loader()] as const;
    }),
   );

   const resolved: WeakEntry[] = [];
   const seenIds = new Set<string>();
   for (const [id, bundle] of loaded) {
    const subj = learnSubjects.find(s => s.id === id);
    const mistakeIds = bySubject[id] ?? [];
    if (!subj || !bundle || !mistakeIds.length) continue;

    const lookup = new Map<string, { quiz: AiQuiz; chapterTitle: string; href: string }>();
    for (const lv of bundle.levels) {
     for (const q of lv.quiz) {
      lookup.set(q.id, {
       quiz: q,
       chapterTitle: lv.title,
       href: `${subj.href}?level=${encodeURIComponent(lv.id)}`,
      });
     }
    }
    for (const ex of bundle.exams) {
     for (const q of ex.quiz) {
      if (!lookup.has(q.id)) {
       lookup.set(q.id, {
        quiz: q,
        chapterTitle: ex.title,
        href: `${subj.href}?exam=${encodeURIComponent(ex.id)}`,
       });
      }
     }
    }

    for (const qid of mistakeIds) {
     const hit = lookup.get(qid);
     if (!hit) continue;
     const uid = `${id}:${qid}`;
     if (seenIds.has(uid)) continue;
     seenIds.add(uid);
     resolved.push({
      uid,
      sourceKind: 'subject',
      subjectId: subj.id,
      subjectName: en ? subj.name[1] : subj.name[0],
      subjectIcon: subj.icon,
      storageKey: subj.storageKey,
      chapterTitle: hit.chapterTitle,
      sourceHref: hit.href,
      quiz: hit.quiz,
     });
    }
   }

   const jdEntries = readJdMistakes(username, jdTopics);
   setEntries([...resolved, ...jdEntries]);
  } finally {
   setLoading(false);
  }
 };

 useEffect(() => {
  void scanAll();
  const onSync = () => void scanAll();
  window.addEventListener('ai-journey-change', onSync);
  return () => window.removeEventListener('ai-journey-change', onSync);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [username, en]);

 const subjectStats = useMemo(() => {
  const map = new Map<string, { id: string; name: string; icon: string; count: number }>();
  for (const e of entries) {
   const cur = map.get(e.subjectId);
   if (cur) cur.count++;
   else map.set(e.subjectId, { id: e.subjectId, name: e.subjectName, icon: e.subjectIcon, count: 1 });
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
 }, [entries]);

 const chapterStats = useMemo(() => {
  const map = new Map<string, { key: string; subjectId: string; icon: string; subjectName: string; title: string; href: string; count: number }>();
  for (const e of entries) {
   if (subjectFilter !== 'all' && e.subjectId !== subjectFilter) continue;
   const key = `${e.subjectId}::${e.chapterTitle}`;
   const cur = map.get(key);
   if (cur) cur.count++;
   else {
    map.set(key, {
     key,
     subjectId: e.subjectId,
     icon: e.subjectIcon,
     subjectName: e.subjectName,
     title: e.chapterTitle,
     href: e.sourceHref,
     count: 1,
    });
   }
  }
  return [...map.values()].sort((a, b) => b.count - a.count).slice(0, 8);
 }, [entries, subjectFilter]);

 const filteredEntries = useMemo(
  () =>
   entries.filter(e => {
    if (subjectFilter !== 'all' && e.subjectId !== subjectFilter) return false;
    const t = e.quiz.type ?? 'single';
    if (typeFilter !== 'all' && t !== typeFilter) return false;
    return true;
   }),
  [entries, subjectFilter, typeFilter],
 );

 const availableTypes = useMemo(() => {
  const set = new Set<string>();
  for (const e of entries) set.add(e.quiz.type ?? 'single');
  return [...set];
 }, [entries]);

 const startDrill = () => {
  if (!filteredEntries.length) return;
  const list = [...filteredEntries];
  setDrillState({
   entries: list,
   items: list.map(toItem),
   index: 0,
   results: list.map(() => null),
   done: false,
  });
 };

 if (drillState && !drillState.done) {
  const curEntry = drillState.entries[drillState.index];
  const curItem = drillState.items[drillState.index];
  const curResult = drillState.results[drillState.index];
  const last = drillState.index === drillState.items.length - 1;
  return (
   <div className="ai-shell">
    <SiteHeader active="practice" username={username} />
    <main className="ai-main wk-main">
     <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
      <button type="button" className="ai-back" style={{ border: 0, background: 'transparent', cursor: 'pointer', padding: 0 }} onClick={() => setDrillState(null)}>
       <ArrowLeft size={16} />
       <span>{L('返回错题画像', 'Back to Radar')}</span>
      </button>
      <span className="jdr-cache-tag">
       {drillState.index + 1} / {drillState.items.length}
      </span>
     </div>
     <QuestionCard
      key={curEntry.uid}
      item={curItem}
      label={`${curEntry.subjectIcon} ${curEntry.subjectName} · ${curEntry.chapterTitle}`}
      result={curResult}
      last={last}
      onPrev={drillState.index > 0 ? () => setDrillState(s => (s ? { ...s, index: s.index - 1 } : s)) : undefined}
      onNext={() =>
       setDrillState(s => {
        if (!s) return s;
        if (s.index + 1 >= s.items.length) return { ...s, done: true };
        return { ...s, index: s.index + 1 };
       })
      }
      onAnswer={res => {
       setDrillState(s => {
        if (!s) return s;
        const nextResults = [...s.results];
        nextResults[s.index] = res;
        return { ...s, results: nextResults };
       });
       if (res.correct) {
        if (curEntry.sourceKind === 'subject') {
         removeMistakeFromSubject(curEntry.storageKey, username, curEntry.quiz.id);
        } else if (curEntry.jdTopicId) {
         markJdMistakePassed(username, curEntry.jdTopicId, curEntry.quiz.id);
        }
        setEntries(prev => prev.filter(x => x.uid !== curEntry.uid));
        setClearedCount(c => c + 1);
       }
      }}
     />
    </main>
   </div>
  );
 }

 if (drillState && drillState.done) {
  const rightCnt = drillState.results.filter(r => r?.correct).length;
  return (
   <div className="ai-shell">
    <SiteHeader active="practice" username={username} />
    <main className="ai-main wk-main">
     <section className="ai-card wk-empty">
      <Trophy size={32} style={{ color: 'var(--primary)' }} />
      <h2>{L(`本次清剿 ${rightCnt} / ${drillState.items.length} 题`, `Cleared ${rightCnt} / ${drillState.items.length}`)}</h2>
      <div style={{ display: 'flex', gap: 10 }}>
       <button type="button" className="button primary" onClick={() => setDrillState(null)}>
        <span>{L('返回画像', 'Back to Radar')}</span>
       </button>
      </div>
     </section>
    </main>
   </div>
  );
 }

 const maxSubj = subjectStats[0]?.count || 1;
 const maxChap = chapterStats[0]?.count || 1;

 return (
  <div className="ai-shell">
   <SiteHeader active="practice" username={username} />
   <main className="ai-main wk-main">
    <a href="/practice" className="ai-back">
     <ArrowLeft size={16} />
     <span>{L('返回训练', 'Back to Practice')}</span>
    </a>

    <section className="ai-card wk-head">
     <div>
      <span className="eyebrow">WEAKNESS RADAR</span>
      <h1>{L('薄弱考点画像与错题清剿', 'Weakness Radar & Mistake Drill')}</h1>
     </div>
     <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <button type="button" className="button secondary" onClick={() => void scanAll()}>
       <RotateCcw size={14} />
       <span>{L('刷新', 'Refresh')}</span>
      </button>
      <button
       type="button"
       className="button primary"
       disabled={loading || filteredEntries.length === 0}
       onClick={startDrill}
      >
       <Target size={15} />
       <span>{L(`清剿错题 (${filteredEntries.length})`, `Drill Mistakes (${filteredEntries.length})`)}</span>
      </button>
     </div>
    </section>

    <section className="wk-stats">
     <div className="ai-card wk-stat">
      <span>{L('待清剿错题', 'Active Mistakes')}</span>
      <strong>{entries.length}</strong>
     </div>
     <div className="ai-card wk-stat">
      <span>{L('涉及学科 / 专题', 'Subjects')}</span>
      <strong>{subjectStats.length}</strong>
     </div>
     <div className="ai-card wk-stat">
      <span>{L('最高频薄弱点', 'Top Weakness')}</span>
      <strong style={{ fontSize: 16 }}>{chapterStats[0]?.title || '—'}</strong>
     </div>
     <div className="ai-card wk-stat">
      <span>{L('本次已清剿', 'Cleared Now')}</span>
      <strong style={{ color: '#16a34a' }}>{clearedCount}</strong>
     </div>
    </section>

    {loading ? (
     <div className="ai-card wk-empty">
      <Loader2 size={24} className="ai-spin" />
     </div>
    ) : entries.length === 0 ? (
     <section className="ai-card wk-empty">
      <CheckCircle2 size={30} style={{ color: '#16a34a' }} />
      <h2>{L('暂无待清剿错题', 'No active mistakes')}</h2>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
       <a href="/practice/lazy" className="button primary">
        <span>{L('去随机测验', 'Random Quiz')}</span>
        <ArrowRight size={15} />
       </a>
       <a href="/interview/debug-lab" className="button secondary">
        <span>{L('线上排障沙盒', 'Debug Sandbox')}</span>
       </a>
      </div>
     </section>
    ) : (
     <>
      <section className="wk-grid">
       <div className="ai-card wk-card">
        <h2>{L('学科分布', 'By Subject')}</h2>
        <div className="wk-rows">
         {subjectStats.map(s => {
          const on = subjectFilter === s.id;
          return (
           <div
            key={s.id}
            role="button"
            tabIndex={0}
            className={'wk-row' + (on ? ' on' : '')}
            onClick={() => setSubjectFilter(on ? 'all' : s.id)}
            onKeyDown={e => {
             if (e.key === 'Enter' || e.key === ' ') setSubjectFilter(on ? 'all' : s.id);
            }}
           >
            <div className="wk-row-top">
             <span>{s.icon} {s.name}</span>
             <span className="wk-row-cnt">{s.count}</span>
            </div>
            <div className="wk-bar">
             <div style={{ width: `${Math.round((s.count / maxSubj) * 100)}%` }} />
            </div>
           </div>
          );
         })}
        </div>
       </div>

       <div className="ai-card wk-card">
        <h2>{L('高频薄弱章节', 'Top Weak Chapters')}</h2>
        <div className="wk-rows">
         {chapterStats.map(c => (
          <div key={c.key} className="wk-row" style={{ cursor: 'default' }}>
           <div className="wk-row-top">
            <span>{c.icon} {c.title}</span>
            <div className="wk-row-meta">
             <span className="wk-row-cnt">{c.count}</span>
             <a href={c.href} className="jdr-link-pill" style={{ padding: '2px 8px', fontSize: 11.5 }}>
              <span>{L('复习', 'Review')}</span>
             </a>
            </div>
           </div>
           <div className="wk-bar">
            <div style={{ width: `${Math.round((c.count / maxChap) * 100)}%` }} />
           </div>
          </div>
         ))}
        </div>
       </div>
      </section>

      <section className="ai-card wk-filter-bar">
       <div className="wk-pills">
        <button
         type="button"
         className={'wk-pill' + (subjectFilter === 'all' ? ' on' : '')}
         onClick={() => setSubjectFilter('all')}
        >
         {L('全部学科', 'All Subjects')}
        </button>
        {subjectStats.map(s => (
         <button
          key={s.id}
          type="button"
          className={'wk-pill' + (subjectFilter === s.id ? ' on' : '')}
          onClick={() => setSubjectFilter(subjectFilter === s.id ? 'all' : s.id)}
         >
          {s.icon} {s.name} ({s.count})
         </button>
        ))}
       </div>
       <div className="wk-pills">
        <button
         type="button"
         className={'wk-pill' + (typeFilter === 'all' ? ' on' : '')}
         onClick={() => setTypeFilter('all')}
        >
         {L('全部题型', 'All Types')}
        </button>
        {availableTypes.map(t => (
         <button
          key={t}
          type="button"
          className={'wk-pill' + (typeFilter === t ? ' on' : '')}
          onClick={() => setTypeFilter(typeFilter === t ? 'all' : t)}
         >
          {aiQuizTypes[t as keyof typeof aiQuizTypes] || t}
         </button>
        ))}
       </div>
      </section>
     </>
    )}
   </main>
  </div>
 );
}
