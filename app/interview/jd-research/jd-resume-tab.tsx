'use client';
import { useRef, useState } from 'react';
import {
 ArrowUpRight,
 Briefcase,
 Check,
 Copy,
 FileDown,
 FileText,
 Loader2,
 Pencil,
 RotateCcw,
 Sparkles,
 Square,
 Upload,
 X,
} from 'lucide-react';
import AddToNoteButton from '../../components/add-to-note';
import type { JdResearchReport } from '@/lib/jd-research-types';

const METRIC_TODO_RE = /(\[待填[^\]\n]*\]|【待填[^】\n]*】)/g;
const isMetricTodoToken = (s: string) =>
 (s.startsWith('[待填') && s.endsWith(']')) || (s.startsWith('【待填') && s.endsWith('】'));

type EditingSlotState = {
 projIdx: number;
 field: 'actions' | 'results';
 itemIdx: number;
 token: string;
 draft: string;
} | null;

export function JdResumeTab({
 L,
 member,
 activeId,
 report,
 copiedKey,
 onCopy,
 resumeMarkdown,
 onDownloadMd,
 exportingResumePdf,
 onExportPdf,
 generatingResume,
 rewritingProjIdx,
 resumeElapsed,
 resumeModel,
 resumeThoughts,
 resumeTail,
 resumeErr,
 userResumeText,
 setUserResumeText,
 resumeFileBusy,
 showResumeComposer,
 setShowResumeComposer,
 onExtractResumeFile,
 onStopResume,
 onGenerateResume,
 onRewriteProject,
 onSwitchSlot,
 onFillMetricSlot,
 fmtDuration,
}: {
 L: (zh: string, en: string) => string;
 member: boolean;
 activeId: string;
 report: JdResearchReport;
 copiedKey: string;
 onCopy: (key: string, text: string) => void;
 resumeMarkdown: string;
 onDownloadMd: () => void;
 exportingResumePdf: boolean;
 onExportPdf: () => void;
 generatingResume: boolean;
 rewritingProjIdx: number | null;
 resumeElapsed: number;
 resumeModel: string;
 resumeThoughts: string;
 resumeTail: string;
 resumeErr: string;
 userResumeText: string;
 setUserResumeText: (v: string) => void;
 resumeFileBusy: boolean;
 showResumeComposer: boolean;
 setShowResumeComposer: (v: boolean) => void;
 onExtractResumeFile: (file: File) => void;
 onStopResume: () => void;
 onGenerateResume: (opts?: { bypassCache?: boolean; userResume?: string }) => void;
 onRewriteProject: (projIdx: number, projectNote?: string) => void;
 onSwitchSlot: (mode: 'rewrite' | 'template') => void;
 onFillMetricSlot: (
  projIdx: number,
  field: 'actions' | 'results',
  itemIdx: number,
  token: string,
  value: string,
 ) => void;
 fmtDuration: (ms: number, en: boolean) => string;
}) {
 const resumeFileInputRef = useRef<HTMLInputElement | null>(null);
 const [editingSlot, setEditingSlot] = useState<EditingSlotState>(null);
 const [rewriteDraftProj, setRewriteDraftProj] = useState<{ idx: number; note: string } | null>(null);

 const activeResume = report.resume;
 const hasBothSlots = Boolean(report.tailoredResume && report.templateResume);

 const renderMetricBullet = (projIdx: number, field: 'actions' | 'results', itemIdx: number, line: string) => {
  const parts = line.split(METRIC_TODO_RE);
  return parts.map((p, idx) => {
   if (!isMetricTodoToken(p)) {
    return <span key={idx}>{p}</span>;
   }
   const isEditing =
    editingSlot &&
    editingSlot.projIdx === projIdx &&
    editingSlot.field === field &&
    editingSlot.itemIdx === itemIdx &&
    editingSlot.token === p;
   if (isEditing) {
    return (
     <form
      key={idx}
      className="jdr-metric-inline-edit"
      onSubmit={e => {
       e.preventDefault();
       const val = editingSlot.draft.trim();
       if (!val) return;
       onFillMetricSlot(projIdx, field, itemIdx, p, val);
       setEditingSlot(null);
      }}
     >
      <input
       className="jdr-metric-input"
       value={editingSlot.draft}
       autoFocus
       maxLength={120}
       placeholder={L('填入真实数据', 'Enter metric')}
       aria-label={L('填入真实数据', 'Enter metric')}
       onChange={e => setEditingSlot(prev => (prev ? { ...prev, draft: e.target.value } : null))}
       onKeyDown={e => {
        if (e.key === 'Escape') setEditingSlot(null);
       }}
      />
      <button type="submit" className="jdr-icon-btn primary" disabled={!editingSlot.draft.trim()} aria-label={L('保存', 'Save')}>
       <Check size={12} />
      </button>
      <button type="button" className="jdr-icon-btn" onClick={() => setEditingSlot(null)} aria-label={L('取消', 'Cancel')}>
       <X size={12} />
      </button>
     </form>
    );
   }
   return (
    <button
     key={idx}
     type="button"
     className="jdr-metric-slot"
     onClick={() => setEditingSlot({ projIdx, field, itemIdx, token: p, draft: '' })}
    >
     <span>{p}</span>
     <Pencil size={11} />
    </button>
   );
  });
 };

 return (
  <section className="jdr-panel">
   {generatingResume ? (
    <div className="ai-card arch-reply-card">
     <div className="arch-running">
      <div className="jdr-stream-meta">
       <span className="arch-running-left">
        <Loader2 size={16} className="ai-spin" />
        <span>
         {rewritingProjIdx !== null
          ? L(
             `项目重写 · ${fmtDuration(resumeElapsed * 1000, false)}`,
             `Rewriting Project · ${fmtDuration(resumeElapsed * 1000, true)}`,
            )
          : L(
             `简历诊断与生成 · ${fmtDuration(resumeElapsed * 1000, false)}`,
             `Generating Resume · ${fmtDuration(resumeElapsed * 1000, true)}`,
            )}
        </span>
       </span>
       {resumeModel && <span className="jdr-model-pill">{resumeModel}</span>}
      </div>
      <div className="jdr-run-btns">
       <button type="button" className="button secondary arch-stop-btn" onClick={onStopResume}>
        <Square size={12} fill="currentColor" />
        <span>{L('停止', 'Stop')}</span>
       </button>
      </div>
     </div>

     {resumeThoughts && (
      <div className="arch-thoughts">
       <div className="arch-thoughts-btn" style={{ cursor: 'default' }}>
        <span>{L('思考过程', 'Reasoning')}</span>
       </div>
       <pre className="arch-thoughts-body">{resumeThoughts}</pre>
      </div>
     )}

     {resumeTail && (
      <div className="jdr-stream-tail" aria-live="off">
       <span className="jdr-tail-tag">{L('实时输出流', 'Live Stream')}</span>
       <code>{resumeTail} ▋</code>
      </div>
     )}
    </div>
   ) : !activeResume || showResumeComposer ? (
    <div className="ai-card jdr-resume-composer">
     <div className="jdr-resume-comp-head">
      <h3>{L('真实简历诊断改写', 'Resume Diagnosis & Rewrite')}</h3>
      <div className="jdr-run-btns">
       <input
        ref={resumeFileInputRef}
        type="file"
        accept=".pdf,.docx,.txt,.md"
        style={{ display: 'none' }}
        onChange={e => {
         const file = e.target.files?.[0];
         e.target.value = '';
         if (file) onExtractResumeFile(file);
        }}
       />
       <button
        type="button"
        className="button secondary arch-new-btn"
        disabled={resumeFileBusy}
        onClick={() => resumeFileInputRef.current?.click()}
       >
        {resumeFileBusy ? <Loader2 size={14} className="ai-spin" /> : <Upload size={14} />}
        <span>{resumeFileBusy ? L('解析中…', 'Parsing…') : L('上传简历', 'Upload')}</span>
       </button>
       {activeResume && (
        <button type="button" className="button secondary arch-new-btn" onClick={() => setShowResumeComposer(false)}>
         <span>{L('取消', 'Cancel')}</span>
        </button>
       )}
      </div>
     </div>
     <textarea
      className="jdr-resume-textarea"
      rows={7}
      value={userResumeText}
      disabled={resumeFileBusy}
      placeholder={L('粘贴真实简历（支持上传 PDF / DOCX / TXT / MD）', 'Paste your resume (or upload PDF / DOCX / TXT / MD)')}
      onChange={e => setUserResumeText(e.target.value)}
     />
     {resumeErr && (
      <p className="ai-grade-error" style={{ margin: 0 }}>
       {resumeErr}
      </p>
     )}
     {member && activeId && (
      <div className="jdr-run-btns">
       <button
        type="button"
        className="button primary"
        disabled={resumeFileBusy || userResumeText.trim().length < 30}
        onClick={() => onGenerateResume({ bypassCache: true, userResume: userResumeText })}
       >
        <Sparkles size={15} />
        <span>{L('诊断改写', 'Diagnose & Rewrite')}</span>
       </button>
       <button
        type="button"
        className="button secondary"
        disabled={resumeFileBusy}
        onClick={() => onGenerateResume({ bypassCache: Boolean(report.templateResume) })}
       >
        <Briefcase size={15} />
        <span>{L('生成参考模板', 'Reference Template')}</span>
       </button>
      </div>
     )}
    </div>
   ) : (
    <>
     <div className="ai-card jdr-qbar">
      <div className="jdr-qbar-left">
       <strong className="jdr-resume-role">{activeResume.targetRole}</strong>
       {hasBothSlots ? (
        <div className="jdr-slot-switch" role="tablist" aria-label={L('简历版本切换', 'Resume slot switch')}>
         <button
          type="button"
          role="tab"
          aria-selected={activeResume.mode === 'rewrite'}
          className={activeResume.mode === 'rewrite' ? 'on' : ''}
          onClick={() => onSwitchSlot('rewrite')}
         >
          {L('真实改写', 'Rewritten')}
         </button>
         <button
          type="button"
          role="tab"
          aria-selected={activeResume.mode !== 'rewrite'}
          className={activeResume.mode !== 'rewrite' ? 'on' : ''}
          onClick={() => onSwitchSlot('template')}
         >
          {L('参考模板', 'Template')}
         </button>
        </div>
       ) : (
        <span className="jdr-style-tag">
         {activeResume.mode === 'rewrite' ? L('真实改写', 'Rewritten') : L('参考模板', 'Template')}
        </span>
       )}
       {typeof activeResume.matchScore === 'number' && (
        <span className="jdr-cache-tag">{L(`匹配度 ${activeResume.matchScore}%`, `Match ${activeResume.matchScore}%`)}</span>
       )}
      </div>
      <div className="jdr-qbar-right">
       {member && activeId && (
        <button type="button" className="button primary arch-new-btn" onClick={() => setShowResumeComposer(true)}>
         <Upload size={14} />
         <span>{L('上传/改写简历', 'Rewrite Mine')}</span>
        </button>
       )}
       <button type="button" className="ai-note-pill" onClick={() => onCopy('resume-all', resumeMarkdown)}>
        {copiedKey === 'resume-all' ? <Check size={13} /> : <Copy size={13} />}
        <span>{copiedKey === 'resume-all' ? L('已复制', 'Copied') : L('复制 MD', 'Copy MD')}</span>
       </button>
       <button type="button" className="ai-note-pill" onClick={onDownloadMd}>
        <FileDown size={13} />
        <span>{L('下载 MD', 'MD')}</span>
       </button>
       <button type="button" className="ai-note-pill" disabled={exportingResumePdf} onClick={onExportPdf}>
        {exportingResumePdf ? <Loader2 size={13} className="ai-spin" /> : <FileText size={13} />}
        <span>{exportingResumePdf ? L('导出中…', 'Exporting…') : L('导出 PDF', 'PDF')}</span>
       </button>
       <AddToNoteButton
        compact
        title={`${activeResume.targetRole} · ${activeResume.mode === 'rewrite' ? L('简历诊断', 'Resume Diagnosis') : L('参考简历', 'Reference Resume')}`.slice(0, 64)}
        questionOnly={resumeMarkdown}
        questionAndAnswer={resumeMarkdown}
        source={{
         kind: 'interview',
         label: `${L('简历', 'Resume')} · ${activeResume.targetRole.slice(0, 20)}`,
         href: activeId ? `/interview/jd-research?id=${encodeURIComponent(activeId)}&tab=resume` : '/interview/jd-research',
        }}
       />
       {member && activeId && (
        <button
         type="button"
         className="button secondary arch-new-btn"
         onClick={() =>
          onGenerateResume({
           bypassCache: true,
           ...(activeResume.mode === 'rewrite' && userResumeText.trim().length >= 30 ? { userResume: userResumeText } : {}),
          })
         }
        >
         <RotateCcw size={14} />
         <span>{L('重新生成', 'Regenerate')}</span>
        </button>
       )}
      </div>
     </div>

     {resumeErr && (
      <p className="ai-grade-error" style={{ margin: 0 }}>
       {resumeErr}
      </p>
     )}

     {activeResume.gaps && activeResume.gaps.length > 0 && (
      <div className="ai-card jdr-resume-card">
       <h3>{L('差距对齐', 'Gap Analysis')}</h3>
       <div className="jdr-gap-list">
        {activeResume.gaps.map((g, gi) => (
         <div key={gi} className="jdr-gap-item">
          <span className={'jdr-gap-badge ' + g.status}>
           {g.status === 'matched' ? L('已匹配', 'Matched') : g.status === 'missing' ? L('缺失', 'Missing') : L('待深化', 'Partial')}
          </span>
          <div className="jdr-gap-body">
           <strong>{g.requirement}</strong>
           <span>{g.advice}</span>
           {g.siteLinks && g.siteLinks.length > 0 && (
            <div className="jdr-gap-links">
             {g.siteLinks.map((lk, li) => (
              <a key={li} href={lk.href} className="jdr-link-pill">
               <span>{lk.label}</span>
               <ArrowUpRight size={12} />
              </a>
             ))}
            </div>
           )}
          </div>
         </div>
        ))}
       </div>
      </div>
     )}

     {activeResume.positioning && (
      <div className="ai-card jdr-resume-card">
       <h3>{L('个人定位', 'Positioning')}</h3>
       <p className="jdr-summary">{activeResume.positioning}</p>
      </div>
     )}

     {activeResume.techStack.length > 0 && (
      <div className="ai-card jdr-resume-card">
       <h3>{L('技术栈', 'Tech Stack')}</h3>
       <div className="jdr-skill-grid">
        {activeResume.techStack.map((grp, gi) => (
         <div key={gi} className="jdr-skill-group">
          <strong>{grp.category}</strong>
          <ul>
           {grp.items.map((item, ii) => (
            <li key={ii}>{item}</li>
           ))}
          </ul>
         </div>
        ))}
       </div>
      </div>
     )}

     <div className="jdr-resume-projects">
      {activeResume.projects.map((proj, pi) => {
       const projMd = [
        `### ${proj.name}（${[proj.role, proj.period].filter(Boolean).join(' · ')}）`,
        proj.beforeSummary ? `- **原版诊断**：${proj.beforeSummary}` : '',
        proj.stack.length ? `- **技术栈**：${proj.stack.join(' / ')}` : '',
        proj.background ? `- **项目背景**：${proj.background}` : '',
        proj.actions.length ? `- **核心工作**：\n${proj.actions.map(a => `  - ${a}`).join('\n')}` : '',
        proj.results.length ? `- **量化成果**：\n${proj.results.map(r => `  - ${r}`).join('\n')}` : '',
        proj.interviewTips?.length ? `- **面试深挖准备**：\n${proj.interviewTips.map(t => `  - ${t}`).join('\n')}` : '',
       ]
        .filter(Boolean)
        .join('\n');
       const showRewriteBar = rewriteDraftProj?.idx === pi;
       return (
        <article key={pi} className="ai-card jdr-proj-card">
         <div className="jdr-proj-head">
          <div className="jdr-proj-title-wrap">
           <h3>{proj.name}</h3>
           <div className="jdr-head-tags">
            <span className="jdr-style-tag">{proj.role}</span>
            {proj.period && <span className="jdr-qtag">{proj.period}</span>}
           </div>
          </div>
          <div className="jdr-proj-actions">
           {activeId && (
            <a
             href={`/interview/project-drill?id=${encodeURIComponent(activeId)}&proj=${pi}${proj.drill ? '' : '&autostart=1'}`}
             className="ai-note-pill"
             style={{ textDecoration: 'none' }}
            >
             <Sparkles size={13} />
             <span>{proj.drill ? L('继续深挖', 'Continue Drill') : L('预判深挖', 'Project Drill')}</span>
            </a>
           )}
           {member && activeId && (
            <button
             type="button"
             className="ai-note-pill"
             onClick={() => setRewriteDraftProj(cur => (cur?.idx === pi ? null : { idx: pi, note: '' }))}
            >
             <RotateCcw size={13} />
             <span>{L('重写此项', 'Rewrite')}</span>
            </button>
           )}
           <button type="button" className="ai-note-pill" onClick={() => onCopy(`proj-${pi}`, projMd)}>
            {copiedKey === `proj-${pi}` ? <Check size={13} /> : <Copy size={13} />}
            <span>{copiedKey === `proj-${pi}` ? L('已复制', 'Copied') : L('复制', 'Copy')}</span>
           </button>
          </div>
         </div>

         {showRewriteBar && rewriteDraftProj && (
          <form
           className="jdr-proj-rewrite-bar"
           onSubmit={e => {
            e.preventDefault();
            const note = rewriteDraftProj.note;
            setRewriteDraftProj(null);
            onRewriteProject(pi, note);
           }}
          >
           <input
            value={rewriteDraftProj.note}
            onChange={e => setRewriteDraftProj(cur => (cur ? { ...cur, note: e.target.value } : null))}
            maxLength={500}
            autoFocus
            placeholder={L('补充项目细节或改写重点（选填）', 'Optional focus or real details')}
            onKeyDown={e => {
             if (e.key === 'Escape') setRewriteDraftProj(null);
            }}
           />
           <button type="submit" className="button primary arch-new-btn">
            <span>{L('开始重写', 'Rewrite')}</span>
           </button>
           <button type="button" className="button secondary arch-new-btn" onClick={() => setRewriteDraftProj(null)}>
            <span>{L('取消', 'Cancel')}</span>
           </button>
          </form>
         )}

         {proj.beforeSummary && (
          <div className="jdr-before-box">
           <span className="jdr-before-tag">{L('原版诊断', 'Diagnosis')}</span>
           <span>{proj.beforeSummary}</span>
          </div>
         )}

         {proj.stack.length > 0 && (
          <div className="jdr-proj-stack">
           {proj.stack.map((tk, ti) => (
            <span key={ti} className="jdr-qtag">
             {tk}
            </span>
           ))}
          </div>
         )}

         {proj.background && (
          <div className="jdr-proj-sec">
           <strong>{L('项目背景', 'Background')}</strong>
           <p>{proj.background}</p>
          </div>
         )}

         {proj.actions.length > 0 && (
          <div className="jdr-proj-sec">
           <strong>{L('核心工作', 'Key Actions')}</strong>
           <ul>
            {proj.actions.map((act, ai) => (
             <li key={ai}>{renderMetricBullet(pi, 'actions', ai, act)}</li>
            ))}
           </ul>
          </div>
         )}

         {proj.results.length > 0 && (
          <div className="jdr-proj-sec">
           <strong>{L('量化成果', 'Results')}</strong>
           <ul>
            {proj.results.map((res, ri) => (
             <li key={ri}>{renderMetricBullet(pi, 'results', ri, res)}</li>
            ))}
           </ul>
          </div>
         )}

         {proj.interviewTips && proj.interviewTips.length > 0 && (
          <div className="jdr-followups">
           <div className="jdr-followups-head">
            <strong>{L('面试深挖准备', 'Interview Defense')}</strong>
            {activeId && (
             <a
              href={`/interview/project-drill?id=${encodeURIComponent(activeId)}&proj=${pi}${proj.drill ? '' : '&autostart=1'}`}
              className="jdr-link-pill"
             >
              <span>{L('引导教学与作答', 'Guided Practice')}</span>
              <ArrowUpRight size={13} />
             </a>
            )}
           </div>
           <ul>
            {proj.interviewTips.map((tip, ti) => (
             <li key={ti}>{tip}</li>
            ))}
           </ul>
          </div>
         )}
        </article>
       );
      })}
     </div>
    </>
   )}
  </section>
 );
}
