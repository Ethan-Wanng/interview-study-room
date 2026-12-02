'use client';
import type { RefObject } from 'react';
import { aiQuizTypes } from '@/content/journey';
import type { JdResearchReport } from '@/lib/jd-research-types';

const LETTERS = 'ABCDEFGH';

function renderInline(line: string) {
 const parts = line.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
 return parts.map((p, i) => {
  if (p.startsWith('`') && p.endsWith('`') && p.length > 2) return <code key={i}>{p.slice(1, -1)}</code>;
  if (p.startsWith('**') && p.endsWith('**') && p.length > 4) return <strong key={i}>{p.slice(2, -2)}</strong>;
  return <span key={i}>{p}</span>;
 });
}

export function RichMarkdown({ text }: { text: string }) {
 const blocks = text.replace(/\r\n/g, '\n').split(/(```[\s\S]*?```)/g);
 return (
  <div className="arch-md">
   {blocks.map((blk, bi) => {
    if (blk.startsWith('```') && blk.endsWith('```')) {
     const inner = blk.slice(3, -3);
     const nl = inner.indexOf('\n');
     const code = nl >= 0 ? inner.slice(nl + 1) : inner;
     return (
      <pre key={bi}>
       <code>{code.trimEnd()}</code>
      </pre>
     );
    }
    const lines = blk.split('\n');
    return (
     <div key={bi}>
      {lines.map((line, li) => {
       const t = line.trim();
       if (!t) return null;
       if (/^###\s+/.test(t)) return <h4 key={li}>{renderInline(t.replace(/^###\s+/, ''))}</h4>;
       if (/^##\s+/.test(t)) return <h3 key={li}>{renderInline(t.replace(/^##\s+/, ''))}</h3>;
       if (/^#\s+/.test(t)) return <h3 key={li}>{renderInline(t.replace(/^#\s+/, ''))}</h3>;
       if (/^[-*]\s+/.test(t)) return <p key={li} className="arch-li">• {renderInline(t.replace(/^[-*]\s+/, ''))}</p>;
       if (/^\d+\.\s+/.test(t)) return <p key={li} className="arch-li">{renderInline(t)}</p>;
       return <p key={li}>{renderInline(t)}</p>;
      })}
     </div>
    );
   })}
  </div>
 );
}

export function JdPrintSheets({
 report,
 printRef,
 resumePrintRef,
}: {
 report: JdResearchReport;
 printRef: RefObject<HTMLDivElement | null>;
 resumePrintRef: RefObject<HTMLDivElement | null>;
}) {
 return (
  <>
   <div ref={printRef} className="jdr-print-host" aria-hidden="true">
    <h1>{report.roleTitle}</h1>
    <p>{[report.inferredLevel, report.prepDays, report.companyStyle].filter(Boolean).join(' · ')}</p>
    {report.summary && <p>{report.summary}</p>}

    {report.dimensions.length > 0 && (
     <>
      <h2>一、核心考点权重</h2>
      <ul>
       {report.dimensions.map((d, i) => (
        <li key={i}>
         <strong>
          [{d.priority} · {d.weight}%] {d.name}
         </strong>
         ：{d.focus}
        </li>
       ))}
      </ul>
     </>
    )}

    {report.traps.length > 0 && (
     <>
      <h2>二、高频扣分点</h2>
      <ol>
       {report.traps.map((t, i) => (
        <li key={i}>{t}</li>
       ))}
      </ol>
     </>
    )}

    {report.roadmap.length > 0 && (
     <>
      <h2>三、分阶段复习路径与配套学习题</h2>
      {report.roadmap.map((s, si) => (
       <div key={si} className="jdr-print-item">
        <h3>
         {s.phase} · {s.title}
        </h3>
        <ul>
         {s.goals.map((g, gi) => (
          <li key={gi}>{g}</li>
         ))}
        </ul>
        {s.quizzes &&
         s.quizzes.map((qz, qi) => (
          <div key={qz.id} className="jdr-print-item">
           <p>
            <strong>
             练习 {qi + 1}（{aiQuizTypes[qz.type ?? 'single']}）：{qz.q}
            </strong>
           </p>
           {qz.code && <pre>{qz.code}</pre>}
           {'options' in qz && Array.isArray(qz.options) && (
            <ul>
             {qz.options.map((opt, oi) => (
              <li key={oi}>
               {LETTERS[oi] || oi + 1}. {opt}
              </li>
             ))}
            </ul>
           )}
           {qz.type === 'multi' ? (
            <p>
             <strong>正确答案：</strong>
             {qz.answers.map(a => LETTERS[a] || a + 1).join('、')}
            </p>
           ) : qz.type === 'fill' ? (
            <p>
             <strong>参考答案：</strong>
             {qz.accepted.join(' / ')}
            </p>
           ) : qz.type === 'short' || qz.type === 'code' || qz.type === 'design' ? (
            <>
             {qz.type === 'code' ? (
              qz.references && Object.values(qz.references).filter(Boolean).length > 1 ? (
               Object.entries(qz.references)
                .filter(([, code]) => Boolean(code?.trim()))
                .map(([lang, code]) => (
                 <div key={lang}>
                  <strong>{lang}</strong>
                  <pre>{code}</pre>
                 </div>
                ))
              ) : (
               <pre>{qz.reference}</pre>
              )
             ) : (
              <p>
               <strong>参考答案：</strong>
               {qz.reference}
              </p>
             )}
             {qz.points?.length > 0 && (
              <p>
               <strong>得分要点：</strong>
               {qz.points.join('；')}
              </p>
             )}
            </>
           ) : (
            'answer' in qz &&
            typeof qz.answer === 'number' && (
             <p>
              <strong>正确答案：</strong>
              {LETTERS[qz.answer] || qz.answer + 1}
             </p>
            )
           )}
           {qz.explain && (
            <p>
             <strong>解析：</strong>
             {qz.explain}
            </p>
           )}
          </div>
         ))}
       </div>
      ))}
     </>
    )}

    {report.questions.length > 0 && (
     <>
      <h2>四、专题高频面试题</h2>
      {report.questions.map((q, qi) => (
       <div key={qi} className="jdr-print-item">
        <h3>
         {qi + 1}. [{q.difficulty}] {q.title}
        </h3>
        {q.whyAsked && <p>考察点：{q.whyAsked}</p>}
        <RichMarkdown text={q.answer} />
        {q.followups.length > 0 && <p>常见追问：{q.followups.join('；')}</p>}
       </div>
      ))}
     </>
    )}

    {report.resume && (
     <>
      <h2>五、岗位参考简历</h2>
      {report.resume.positioning && <p>{report.resume.positioning}</p>}
      {report.resume.techStack.length > 0 && (
       <div className="jdr-print-item">
        <h3>专业技术栈</h3>
        {report.resume.techStack.map((grp, gi) => (
         <div key={gi}>
          <p>
           <strong>{grp.category}</strong>
          </p>
          <ul>
           {grp.items.map((it, ii) => (
            <li key={ii}>{it}</li>
           ))}
          </ul>
         </div>
        ))}
       </div>
      )}
      {report.resume.projects.map((proj, pi) => (
       <div key={pi} className="jdr-print-item">
        <h3>
         {proj.name}（{[proj.role, proj.period].filter(Boolean).join(' · ')}）
        </h3>
        {proj.stack.length > 0 && <p>技术栈：{proj.stack.join(' / ')}</p>}
        {proj.background && <p>项目背景：{proj.background}</p>}
        {proj.actions.length > 0 && (
         <ul>
          {proj.actions.map((act, ai) => (
           <li key={ai}>{act}</li>
          ))}
         </ul>
        )}
        {proj.results.length > 0 && (
         <ul>
          {proj.results.map((res, ri) => (
           <li key={ri}>{res}</li>
          ))}
         </ul>
        )}
       </div>
      ))}
     </>
    )}
   </div>

   {report.resume && (
    <div ref={resumePrintRef} className="jdr-print-host" aria-hidden="true">
     <h1>参考简历 · {report.resume.targetRole}</h1>
     {report.resume.positioning && <p>{report.resume.positioning}</p>}
     {report.resume.techStack.length > 0 && (
      <>
       <h2>专业技术栈</h2>
       {report.resume.techStack.map((grp, gi) => (
        <div key={gi} className="jdr-print-item">
         <h3>{grp.category}</h3>
         <ul>
          {grp.items.map((it, ii) => (
           <li key={ii}>{it}</li>
          ))}
         </ul>
        </div>
       ))}
      </>
     )}
     {report.resume.projects.length > 0 && (
      <>
       <h2>核心项目经历</h2>
       {report.resume.projects.map((proj, pi) => (
        <div key={pi} className="jdr-print-item">
         <h3>
          {proj.name}（{[proj.role, proj.period].filter(Boolean).join(' · ')}）
         </h3>
         {proj.stack.length > 0 && (
          <p>
           <strong>技术栈：</strong>
           {proj.stack.join(' / ')}
          </p>
         )}
         {proj.background && (
          <p>
           <strong>项目背景：</strong>
           {proj.background}
          </p>
         )}
         {proj.actions.length > 0 && (
          <>
           <p>
            <strong>核心工作：</strong>
           </p>
           <ul>
            {proj.actions.map((act, ai) => (
             <li key={ai}>{act}</li>
            ))}
           </ul>
          </>
         )}
         {proj.results.length > 0 && (
          <>
           <p>
            <strong>量化成果：</strong>
           </p>
           <ul>
            {proj.results.map((res, ri) => (
             <li key={ri}>{res}</li>
            ))}
           </ul>
          </>
         )}
         {proj.interviewTips && proj.interviewTips.length > 0 && (
          <>
           <p>
            <strong>面试深挖准备：</strong>
           </p>
           <ul>
            {proj.interviewTips.map((tip, ti) => (
             <li key={ti}>{tip}</li>
            ))}
           </ul>
          </>
         )}
        </div>
       ))}
      </>
     )}
    </div>
   )}
  </>
 );
}
