'use client';
import type {ReactNode} from 'react';
import {Volume2} from 'lucide-react';
import {Popover,PopoverTrigger,PopoverContent} from '@/components/ui/popover';
import {useI18n} from '../components/i18n';
import {termDefinition,tokenizeGlossaryText} from '@/lib/term-matcher';
import {EnWords} from '../components/keyword-text';
import {sayEnglish} from '../components/speech-drill';
// 参考答案里的术语高亮与基础 Markdown（加粗、行内代码、标题、无序列表）渲染：点术语可看释义与朗读。
const MD_INLINE=/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g;

export function Annotated({text}:{text:string}){
 const {locale,t}=useI18n(),tip=locale==='en'?'Pronounce':'点击朗读';
 const renderGlossary=(seg:string,keyPrefix:string):ReactNode=>{
  const segments=tokenizeGlossaryText(seg);
  return segments.map((s,i)=>{
   if(s.kind==='code')return <code key={`${keyPrefix}-c-${i}`} className="ans-inline-code">{s.code}</code>;
   if(s.kind==='text')return <EnWords key={`${keyPrefix}-${i}`} text={s.text}/>;
   const hasEn=/[A-Za-z]{2,}/.test(s.text);
   const def=termDefinition(s.key,locale)??'';
   return <Popover key={`${keyPrefix}-${i}`}><PopoverTrigger asChild><button className="keyword" aria-label={t('解释 ')+s.text} onClick={()=>{if(hasEn)sayEnglish(s.text,0.85)}}>{s.text}</button></PopoverTrigger><PopoverContent className="term-popup"><h3 className="term-popup-title"><span>{s.key}</span>{/[A-Za-z]{2,}/.test(s.key)&&<button type="button" className="en-speak-btn" title={tip} aria-label={tip} onClick={()=>sayEnglish(s.key,0.85)}><Volume2 size={15}/></button>}</h3><p><EnWords text={def}/></p></PopoverContent></Popover>;
  });
 };
 const renderInline=(raw:string):ReactNode=>{
  const parts=raw.split(MD_INLINE);
  return parts.map((p,i)=>{
   if(p.startsWith('`')&&p.endsWith('`')&&p.length>2)return <code key={`c-${i}`} className="ans-inline-code">{p.slice(1,-1)}</code>;
   if(p.startsWith('**')&&p.endsWith('**')&&p.length>4)return <strong key={`b-${i}`}>{renderGlossary(p.slice(2,-2),`b${i}`)}</strong>;
   return <span key={`t-${i}`}>{renderGlossary(p,`t${i}`)}</span>;
  });
 };
 const heading=text.match(/^#{1,4}\s+(.+)$/);
 if(heading)return <strong className="ans-heading">{renderInline(heading[1])}</strong>;
 const bullet=text.match(/^[-*]\s+(.+)$/);
 if(bullet)return <>• {renderInline(bullet[1])}</>;
 return <>{renderInline(text)}</>;
}
