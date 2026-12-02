'use client';
import {createContext,useContext} from 'react';
import {Volume2} from 'lucide-react';
import {useI18n} from './i18n';
import {sayEnglish} from './speech-drill';
import {findTerms,termDefinition,tokenizeGlossaryText} from '@/lib/term-matcher';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
export {findTerms,termDefinition};

// 只有英语模块需要点读，其他模块（Go、AI、后端、前端、项目等）不启用点读。
export const EnglishSpeakContext=createContext<boolean|null>(null);
export function useEnglishSpeak():boolean{
 const ctx=useContext(EnglishSpeakContext);
 if(ctx!==null)return ctx;
 if(typeof window!=='undefined'){
  const p=window.location.pathname;
  return p.startsWith('/learn/english')||p.startsWith('/practice/english');
 }
 return false;
}

const WORD=`(?:(?:Mr|Mrs|Ms|Dr|St)\\.\\s*)?[A-Za-z]+(?:['’][A-Za-z]+)*`;
const SENTENCE_MID=`(?:[\\s,;:—\\-/()_＿]+${WORD})+`;
const SENTENCE_END=`[.?!]+(?=[\\s"”’)】》]|$)`;
const segmentRe=new RegExp(`(${WORD}${SENTENCE_MID}(?:${SENTENCE_END})?|[A-Za-z]{2,}(?:['’][A-Za-z]+)*)`,'g');
const isSegment=(s:string)=>new RegExp(`^(?:${WORD}${SENTENCE_MID}(?:${SENTENCE_END})?|[A-Za-z]{2,}(?:['’][A-Za-z]+)*)$`).test(s);
const singleWordRe=/([A-Za-z]+(?:['’][A-Za-z]+)*)/g;
const isSingleWord=(s:string)=>/^[A-Za-z]+(?:['’][A-Za-z]+)*$/.test(s);
const cleanSpeech=(s:string)=>s.replace(/’/g,"'").replace(/[_＿]+/g,', ').replace(/\s+/g,' ').trim();

// 渲染行内反引号代码（将意外混入反引号内的真实换行转为可见 \n，避免题干被拆断）。
function renderInlineBackticks(text:string){
 if(!text||!text.includes('`'))return text;
 const parts=text.split(/(`[^`]+`)/g);
 if(parts.length===1)return text;
 return parts.map((p,i)=>{
  if(p.startsWith('`')&&p.endsWith('`')&&p.length>2){
   const inner=p.slice(1,-1).replace(/\r?\n/g,'\\n');
   return <code key={i} className="inline-code">{inner}</code>;
  }
  return p;
 });
}

// 英语点读分级（仅在英语模块激活：单词 / 短语 / 句子，配合 speech-drill.tsx 的文章点读构成四级点读）：
// 1. 单词（1 个词）：直接点单词发音；在未作答选项内右侧带「单词点读」喇叭图标。
// 2. 短语（2～4 个词且无句末标点）：短语内部不拆分图标，短语末尾带「短语点读」喇叭图标，同时支持点短语内任意单词读单词。
// 3. 句子（≥5 个词，或以 .?! 结尾的多词句）：句子内部不拆分图标，句末带「句子点读」喇叭图标，同时支持点句内任意单词读单词。
export function EnWords({text,inOption,noSentenceHorn}:{text:string;inOption?:boolean;noSentenceHorn?:boolean}){
 const {locale}=useI18n();
 const enableSpeak=useEnglishSpeak();
 if(!enableSpeak)return <>{renderInlineBackticks(text)}</>;
 if(!text||!/[A-Za-z]{2,}/.test(text))return <>{text}</>;
 const wordTip=locale==='en'?'Word read-aloud':'单词点读';
 const phraseTip=locale==='en'?'Phrase read-aloud':'短语点读';
 const sentTip=locale==='en'?'Sentence read-aloud':'句子点读';
 return <>{text.split(segmentRe).map((seg,i)=>{
  if(!isSegment(seg))return seg;
  const spoken=cleanSpeech(seg);
  const wordCount=(seg.match(/[A-Za-z]+(?:['’][A-Za-z]+)*/g)??[]).length;
  const endsWithPunct=/[.?!]+$/.test(seg.trim());
  const kind:'word'|'phrase'|'sentence'=wordCount===1?'word':(wordCount<=4&&!endsWithPunct)?'phrase':'sentence';
  const tipPrefix=kind==='word'?wordTip:kind==='phrase'?phraseTip:sentTip;
  if(inOption){
   return <span key={i} className="en-seg-opt" lang="en">{seg}<i role="button" tabIndex={0} className={'en-sent-horn '+kind} title={`${tipPrefix}: ${spoken}`} aria-label={tipPrefix} onClick={e=>{e.stopPropagation();sayEnglish(spoken,0.85)}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();sayEnglish(spoken,0.85)}}}><Volume2 size={13}/></i></span>;
  }
  if(kind==='phrase'||kind==='sentence'){
   return <span key={i} className={'en-sentence '+kind} lang="en">{seg.split(singleWordRe).map((w,j)=>{
    if(!isSingleWord(w))return w;
    const cw=w.replace(/’/g,"'");
    return <span key={j} role="button" tabIndex={0} className="en-word" title={`${wordTip}: ${cw}`} onClick={e=>{e.stopPropagation();sayEnglish(cw,0.85)}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();sayEnglish(cw,0.85)}}}>{w}</span>;
   })}{!noSentenceHorn&&<i role="button" tabIndex={0} className={'en-sent-horn '+kind} title={`${tipPrefix}: ${spoken}`} aria-label={tipPrefix} onClick={e=>{e.stopPropagation();sayEnglish(spoken,0.85)}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();sayEnglish(spoken,0.85)}}}><Volume2 size={13}/></i>}</span>;
  }
  return <span key={i} lang="en" role="button" tabIndex={0} className="en-word" title={`${wordTip}: ${spoken}`} onClick={e=>{e.stopPropagation();sayEnglish(spoken,0.85)}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();sayEnglish(spoken,0.85)}}}>{seg}</span>;
 })}</>}

export default function KeywordText({text}:{text:string}){
 const {locale,t}=useI18n(),enableSpeak=useEnglishSpeak(),tip=locale==='en'?'Pronounce':'点击朗读';
 const segments=tokenizeGlossaryText(text,{skipGlossary:enableSpeak});
 return <>{segments.map((seg,i)=>{
  if(seg.kind==='code')return <code key={i} className="inline-code">{seg.code}</code>;
  if(seg.kind==='text')return <EnWords key={i} text={seg.text}/>;
  const hasEn=enableSpeak&&/[A-Za-z]{2,}/.test(seg.text);
  const def=termDefinition(seg.key,locale)??'';
  return <Popover key={i}><PopoverTrigger asChild><button className="keyword" aria-label={t("解释 ")+seg.text} onClick={()=>{if(hasEn)sayEnglish(seg.text,0.85)}}>{seg.text}</button></PopoverTrigger><PopoverContent className="term-popup"><h3 className="term-popup-title"><span>{seg.key}</span>{enableSpeak&&/[A-Za-z]{2,}/.test(seg.key)&&<button type="button" className="en-speak-btn" title={tip} aria-label={tip} onClick={()=>sayEnglish(seg.key,0.85)}><Volume2 size={15}/></button>}</h3><p><EnWords text={def}/></p></PopoverContent></Popover>;
 })}</>;
}
