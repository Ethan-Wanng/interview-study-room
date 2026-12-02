'use client';
import {Fragment,memo,useMemo,useState} from 'react';
import {Check,Copy,Play,Square} from 'lucide-react';
import {classifySafeHref} from '@/lib/safe-href';
import {detectPlaygroundLang,normalizePlaygroundLang,type PlaygroundLang} from '@/lib/playground-bridge';
import {useI18n} from '../components/i18n';
import {InlineRunOutput,useInlineCodeRun} from '../components/inline-code-run';

export type ParsedBlock=
 |{kind:'code';lang:string;code:string}
 |{kind:'heading';level:number;text:string}
 |{kind:'quote';lines:string[]}
 |{kind:'ul';items:string[]}
 |{kind:'ol';items:string[]}
 |{kind:'todo';items:{done:boolean;text:string;lineIdx:number}[]}
 |{kind:'table';headers:string[];rows:string[][]}
 |{kind:'hr'}
 |{kind:'p';text:string};

// 解析行内 Markdown：`行内代码`、==高亮==、**加粗**、*斜体*、~~删除线~~、[链接](url)
export function renderInlineMd(s:string){
 const parts=s.split(/(`[^`\n]+`|==[^=\n]+==|\*\*(?:(?!\*\*).)+\*\*|\*[^*\n]+\*|~~[^~\n]+~~|\[[^\]\n]+\]\([^)\s]+\))/g);
 return parts.map((p,i)=>{
  if(p.startsWith('`')&&p.endsWith('`')&&p.length>2){
   return <code key={i} className="nb-inline-code">{p.slice(1,-1)}</code>;
  }
  if(p.startsWith('==')&&p.endsWith('==')&&p.length>4){
   return <mark key={i} className="nb-mark">{p.slice(2,-2)}</mark>;
  }
  if(p.startsWith('**')&&p.endsWith('**')&&p.length>4){
   return <strong key={i}>{p.slice(2,-2)}</strong>;
  }
  if(p.startsWith('*')&&p.endsWith('*')&&p.length>2){
   return <em key={i}>{p.slice(1,-1)}</em>;
  }
  if(p.startsWith('~~')&&p.endsWith('~~')&&p.length>4){
   return <del key={i} className="nb-del">{p.slice(2,-2)}</del>;
  }
  const lm=p.match(/^\[([^\]\n]+)\]\(([^)\s]+)\)$/);
  if(lm){
   const safe=classifySafeHref(lm[2]);
   if(!safe)return <Fragment key={i}>{p}</Fragment>;
   return safe.external
    ?<a key={i} href={safe.href} className="nb-link" target="_blank" rel="noopener noreferrer">{lm[1]}</a>
    :<a key={i} href={safe.href} className="nb-link">{lm[1]}</a>;
  }
  return <Fragment key={i}>{p}</Fragment>;
 });
}

const isTableSep=(line:string)=>
 /^[ \t]*\|?[ \t]*:?-{3,}:?[ \t]*(\|[ \t]*:?-{3,}:?[ \t]*)+\|?[ \t]*$/.test(line)
 ||/^[ \t]*\|[ \t]*:?-{3,}:?[ \t]*\|[ \t]*$/.test(line);

function splitTableRow(line:string):string[]{
 let t=line.trim();
 if(t.startsWith('|'))t=t.slice(1);
 if(t.endsWith('|'))t=t.slice(0,-1);
 return t.split('|').map(c=>c.trim());
}

export function parseNoteMarkdown(src:string):ParsedBlock[]{
 const lines=src.replace(/\r\n?/g,'\n').split('\n');
 const out:ParsedBlock[]=[];
 let i=0;
 while(i<lines.length){
  const line=lines[i];
  const trimmed=line.trim();
  if(!trimmed){
   i++;
   continue;
  }
  // 围栏代码块
  const fm=line.match(/^[ \t]{0,3}(`{3,}|~{3,})([^\n]*)$/);
  if(fm){
   const fence=fm[1][0],fLen=fm[1].length;
   const lang=fm[2].trim().split(/\s+/)[0]||'';
   const codeLines:string[]=[];
   i++;
   while(i<lines.length){
    const cl=lines[i],ct=cl.trim();
    if(ct.length>=fLen&&ct.split('').every(c=>c===fence)){
     i++;
     break;
    }
    codeLines.push(cl);
    i++;
   }
   out.push({kind:'code',lang,code:codeLines.join('\n')});
   continue;
  }
  // 分割线
  if(/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)){
   out.push({kind:'hr'});
   i++;
   continue;
  }
  // 标题
  const hm=line.match(/^[ \t]{0,3}(#{1,6})[ \t]+(.+)$/);
  if(hm){
   out.push({kind:'heading',level:hm[1].length,text:hm[2].trim()});
   i++;
   continue;
  }
  // Markdown 表格
  if(line.includes('|')&&i+1<lines.length&&isTableSep(lines[i+1])){
   const headers=splitTableRow(line);
   i+=2;
   const rows:string[][]=[];
   while(i<lines.length&&lines[i].trim()&&lines[i].includes('|')){
    const cells=splitTableRow(lines[i]);
    while(cells.length<headers.length)cells.push('');
    rows.push(cells.slice(0,headers.length));
    i++;
   }
   out.push({kind:'table',headers,rows});
   continue;
  }
  // 引用块
  if(/^[ \t]{0,3}>[ \t]?/.test(line)){
   const qLines:string[]=[];
   while(i<lines.length&&/^[ \t]{0,3}>[ \t]?/.test(lines[i])){
    qLines.push(lines[i].replace(/^[ \t]{0,3}>[ \t]?/,''));
    i++;
   }
   out.push({kind:'quote',lines:qLines});
   continue;
  }
  // 待办列表 - [ ] / - [x]
  if(/^[ \t]*[-*+][ \t]+\[([ xX])\][ \t]+/.test(line)){
   const items:{done:boolean;text:string;lineIdx:number}[]=[];
   while(i<lines.length){
    const tm=lines[i].match(/^[ \t]*[-*+][ \t]+\[([ xX])\][ \t]+(.*)$/);
    if(!tm)break;
    items.push({done:tm[1].toLowerCase()==='x',text:tm[2],lineIdx:i});
    i++;
   }
   out.push({kind:'todo',items});
   continue;
  }
  // 无序列表
  if(/^[ \t]*[-*+][ \t]+/.test(line)){
   const items:string[]=[];
   while(i<lines.length&&/^[ \t]*[-*+][ \t]+/.test(lines[i])&&!/^[ \t]*[-*+][ \t]+\[([ xX])\]/.test(lines[i])){
    items.push(lines[i].replace(/^[ \t]*[-*+][ \t]+/,''));
    i++;
   }
   out.push({kind:'ul',items});
   continue;
  }
  // 有序列表
  if(/^[ \t]*\d+[.)][ \t]+/.test(line)){
   const items:string[]=[];
   while(i<lines.length&&/^[ \t]*\d+[.)][ \t]+/.test(lines[i])){
    items.push(lines[i].replace(/^[ \t]*\d+[.)][ \t]+/,''));
    i++;
   }
   out.push({kind:'ol',items});
   continue;
  }
  // 普通段落
  const pLines:string[]=[line];
  i++;
  while(
   i<lines.length&&
   lines[i].trim()&&
   !/^[ \t]{0,3}(`{3,}|~{3,}|#{1,6}[ \t]|>[ \t]?|(-{3,}|\*{3,}|_{3,})$)/.test(lines[i])&&
   !/^[ \t]*([-*+][ \t]+|\d+[.)][ \t]+)/.test(lines[i])&&
   !(lines[i].includes('|')&&i+1<lines.length&&isTableSep(lines[i+1]))
  ){
   pLines.push(lines[i]);
   i++;
  }
  out.push({kind:'p',text:pLines.join('\n')});
 }
 return out;
}

// 用于仿真卷曲纸页表面的真实排版预览（memo 避免 60fps 卷页帧更新时重复渲染）
export const NoteStaticPreview=memo(function NoteStaticPreview({content}:{content:string}){
 const blocks=useMemo(()=>parseNoteMarkdown(content),[content]);
 return (
  <div className="nb-page-rendered nb-sheet-rendered">
   {blocks.map((b,bi)=>{
    if(b.kind==='code'){
     return (
      <div key={bi} className="nb-code-card">
       <div className="nb-code-head">
        <span className="nb-code-lang">{b.lang||'code'}</span>
       </div>
       <pre><code>{b.code}</code></pre>
      </div>
     );
    }
    if(b.kind==='hr')return <hr key={bi} className="nb-hr"/>;
    if(b.kind==='heading'){
     if(b.level===1)return <h1 key={bi} className="nb-h1">{renderInlineMd(b.text)}</h1>;
     if(b.level===2)return <h2 key={bi} className="nb-h2">{renderInlineMd(b.text)}</h2>;
     if(b.level===3)return <h3 key={bi} className="nb-h3">{renderInlineMd(b.text)}</h3>;
     return <h4 key={bi} className="nb-h4">{renderInlineMd(b.text)}</h4>;
    }
    if(b.kind==='table'){
     return (
      <div key={bi} className="nb-table-wrap">
       <table className="nb-table">
        <thead>
         <tr>{b.headers.map((h,hi)=><th key={hi}>{renderInlineMd(h)}</th>)}</tr>
        </thead>
        <tbody>
         {b.rows.map((r,ri)=>(
          <tr key={ri}>{r.map((c,ci)=><td key={ci}>{renderInlineMd(c)}</td>)}</tr>
         ))}
        </tbody>
       </table>
      </div>
     );
    }
    if(b.kind==='quote'){
     return (
      <blockquote key={bi} className="nb-quote">
       {b.lines.map((ql,qi)=><p key={qi}>{renderInlineMd(ql)}</p>)}
      </blockquote>
     );
    }
    if(b.kind==='ul'){
     return (
      <ul key={bi} className="nb-list">
       {b.items.map((it,ii)=><li key={ii}>{renderInlineMd(it)}</li>)}
      </ul>
     );
    }
    if(b.kind==='ol'){
     return (
      <ol key={bi} className="nb-list">
       {b.items.map((it,ii)=><li key={ii}>{renderInlineMd(it)}</li>)}
      </ol>
     );
    }
    if(b.kind==='todo'){
     return (
      <ul key={bi} className="nb-todo-list">
       {b.items.map((it,ii)=>(
        <li key={ii} className={it.done?'done':''}>
         <label>
          <input type="checkbox" checked={it.done} readOnly/>
          <span>{renderInlineMd(it.text)}</span>
         </label>
        </li>
       ))}
      </ul>
     );
    }
    return <p key={bi} className="nb-p">{renderInlineMd(b.text)}</p>;
   })}
  </div>
 );
});

export function NoteCodeCard({
 lang,
 code,
 pageTitle,
 bookId,
 pageNo,
}:{
 lang:string;
 code:string;
 pageTitle:string;
 bookId:string;
 pageNo:number;
}){
 const {locale}=useI18n();
 const L=(zh:string,en:string)=>locale==='en'?en:zh;
 const [copied,setCopied]=useState(false);

 const hintLang:PlaygroundLang|null=normalizePlaygroundLang(lang);
 const playLang=useMemo(()=>hintLang??detectPlaygroundLang(code,null),[code,hintLang]);
 const runner=useInlineCodeRun(playLang,code,{
  title:pageTitle,
  sourceLabel:L(`学习笔记 · 第 ${pageNo} 页`,`Study Notes · Page ${pageNo}`),
  backHref:`/notes?book=${encodeURIComponent(bookId)}&page=${pageNo}`,
 });

 const handleCopy=async()=>{
  try{
   await navigator.clipboard.writeText(runner.displayCode);
   setCopied(true);
   setTimeout(()=>setCopied(false),1600);
  }catch{}
 };

 return (
  <div className="nb-code-card">
   <div className="nb-code-head">
    <span className="nb-code-lang">{lang||playLang||'code'}</span>
    <div className="nb-code-actions">
     {playLang&&(runner.busy?(
      <button type="button" className="nb-code-btn stop" onClick={runner.stop}>
       <Square size={11} fill="currentColor"/>
       <span>{L('停止','Stop')}</span>
      </button>
     ):(
      <button type="button" className="nb-code-btn run" onClick={()=>void runner.run()} title={L('直接运行这段代码','Run code directly')}>
       <Play size={12}/>
       <span>{L('运行','Run')}</span>
      </button>
     ))}
     <button type="button" className="nb-code-btn" onClick={()=>void handleCopy()}>
      {copied?<Check size={12}/>:<Copy size={12}/>}
      <span>{copied?L('已复制','Copied'):L('复制','Copy')}</span>
     </button>
    </div>
   </div>
   <pre><code>{runner.displayCode}</code></pre>
   <InlineRunOutput running={runner.running} completing={runner.completing} result={runner.result} error={runner.error} onClear={runner.clear} onAiFix={()=>void runner.aiFix()} onOpenPlayground={playLang?runner.openPlayground:undefined}/>
  </div>
 );
}
