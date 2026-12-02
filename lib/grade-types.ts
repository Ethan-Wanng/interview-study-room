import {splitModelTag,thinkingLevelBadgeText,type ThinkingLevel} from './thinking';
// AI 评分接口（POST /api/grade）的请求与响应格式，练习题和试卷共用。
// 一次请求算一次额度：练习时一次评一道题，试卷交卷时把所有主观题放在一次请求里。
export type GradeKind='fill'|'short'|'code'|'design';
export type GradeItem={id:string;kind:GradeKind;q:string;code?:string;reference:string;points:string[];scores?:number[];starters?:string[];max:number;answer:string};
export type GradeModelId='auto'|'deepseek'|'deepseek-flash'|'deepseek-flash-think'|'deepseek-v4-pro'|'custom'|'local';
export type GradeModelOption={id:Exclude<GradeModelId,'custom'|'local'|'deepseek'>;name:string;nameEn:string;hint:string;hintEn:string};
export const GRADE_MODELS:GradeModelOption[]=[
 {id:'auto',name:'自动（DeepSeek）',nameEn:'Auto (DeepSeek)',hint:'自动选择专属 API 或 DeepSeek V4.1 Flash（思考模式）评分',hintEn:'Use custom API if enabled, otherwise DeepSeek V4.1 Flash (thinking)'},
 {id:'deepseek-flash',name:'DeepSeek V4.1 Flash',nameEn:'DeepSeek V4.1 Flash',hint:'快速评分',hintEn:'Fast grading'},
 {id:'deepseek-flash-think',name:'DeepSeek V4.1 Flash · 深度思考',nameEn:'DeepSeek V4.1 Flash · Thinking',hint:'DeepSeek V4.1 Flash 深度思考模式评分',hintEn:'DeepSeek V4.1 Flash with thinking mode enabled'},
 {id:'deepseek-v4-pro',name:'DeepSeek V4 Pro · 深度思考',nameEn:'DeepSeek V4 Pro · Thinking',hint:'DeepSeek V4 Pro 深度思考模式评分',hintEn:'DeepSeek V4 Pro with thinking mode enabled'},
];
export const DEFAULT_GRADE_MODEL:GradeModelId='auto';
const ALL_GRADE_IDS=new Set<string>(['auto','deepseek','deepseek-flash','deepseek-flash-think','deepseek-v4-pro','custom','local']);
export const isGradeModelId=(v:unknown):v is GradeModelId=>typeof v==='string'&&ALL_GRADE_IDS.has(v);
export const parseGradeModel=(v:unknown):GradeModelId=>isGradeModelId(v)?v:DEFAULT_GRADE_MODEL;
export function gradeModelBadge(model:string|undefined,lang:'zh'|'en'='zh'):string{
 const {base:m,level}=splitModelTag(model);
 if(!m)return '';
 const lvTag=level?(lang==='en'?` (${thinkingLevelBadgeText(level,lang)})`:`（${thinkingLevelBadgeText(level,lang)}）`):'';
 if(m==='antigravity-agent'||m.startsWith('Antigravity Agent'))return m;
 if(m.startsWith('local:')){
  const rest=m.slice(6),slash=rest.indexOf('/');
  const prov=slash>0?rest.slice(0,slash):rest,name=slash>0?rest.slice(slash+1):'default';
  const labels:Record<string,string>={antigravity:'Antigravity',codex:'Codex',workbuddy:'WorkBuddy'};
  return `${labels[prov]??prov} · ${name}${lvTag}`;
 }
 if(m==='gemini-4-hydrogen')return `Gemini 4 Hydrogen${lvTag}`;
 if(m==='gemini-3.8-flash')return (lang==='en'?'Gemini 3.8 Flash (fallback)':'Gemini 3.8 Flash（降级）')+(level?` · ${thinkingLevelBadgeText(level,lang)}`:'');
 if(m==='gemini-3.6-flash')return (lang==='en'?'Gemini 3.6 Flash (fallback)':'Gemini 3.6 Flash（降级）')+(level?` · ${thinkingLevelBadgeText(level,lang)}`:'');
 if(m==='deepseek-flash (thinking)'||m==='deepseek-flash-think')return (lang==='en'?'DeepSeek V4.1 Flash (Thinking)':'DeepSeek V4.1 Flash（思考）')+lvTag;
 if(m==='deepseek-flash')return `DeepSeek V4.1 Flash${lvTag}`;
 if(m==='deepseek-v4-pro')return (lang==='en'?'DeepSeek V4 Pro':'DeepSeek V4 Pro')+lvTag;
 return m+lvTag;
}
export type GradeRequest={items:GradeItem[];model?:GradeModelId;mode?:'grade'|'standard';thinkingLevel?:ThinkingLevel};
// 直接在学生作答原文上的划词/逐句批注：
// quote 为学生原文中的原话片段；kind 表示有错（wrong）、表述不完整/片面（warn）或答对要点（right）；
// comment 指出具体哪里错了、为什么错以及正确说法（或答对了哪个要点）。
export type GradeMarkKind='wrong'|'warn'|'right';
export type GradeMark={quote:string;kind:GradeMarkKind;comment:string;pending?:boolean};
// hits 与 points 一一对应：got 是这个得分点拿到的分，comment 说明哪里答到了、哪里没答到。
// pending：流式评分时这个得分点还没写到（页面显示“评估中”）。
export type GradeHit={point:string;got:number;max:number;comment:string;pending?:boolean};
// answer：可选的满分示范回答；marks：直接在学生答案原文上的批注列表。
export type GradeResult={id:string;score:number;max:number;marks?:GradeMark[];hits:GradeHit[];feedback:string;answer?:string};
// 额度用完、未登录、请求无效时直接返回 JSON（带 HTTP 状态码）。
export type GradeResponse={results:GradeResult[];model:string;remaining:number}|{error:'quota';remaining:0;message:string}|{error:'failed'|'auth'|'invalid';message:string};
// 开始评分后返回 NDJSON 流，每行一个事件：start 已连上；delta 模型新写出的一段原始文字（JSON 的一部分）；
// reset 换模型重试，清掉已收到的文字；done 最终结果（服务端校正过分数）；error 评分失败，这次不扣次数。
export type GradeEvent={t:'start'}|{t:'think';text:string}|{t:'delta';text:string}|{t:'reset'}|{t:'done';results:GradeResult[];text?:string;model:string;remaining:number;cached?:boolean}|{t:'error';message:string};

// 每日 AI 评分额度：游客 3 次，普通登录用户与全站站点 DeepSeek 共用每日 50 次。
export const GRADE_QUOTA={guest:3,user:50} as const;
export const GRADE_LIMITS={items:25,answer:8000,total:120000} as const;
// 按本题满分对齐各得分点分值：若传入 scores 且总和等于 max 直接沿用；若总和与 max 不一致（如训练题 5 分放入 10 分练习或 14 分试卷槽），按原权重比例用最大余额法缩放到严格等于 max；未传 scores 时均分。
export function pointScores(points:string[],max:number,scores?:number[]):number[]{
 if(!points.length)return [];
 const safeMax=Number.isFinite(max)&&max>0?max:points.length;
 if(scores&&scores.length===points.length){
  const clean=scores.map(s=>Number.isFinite(s)&&s>0?s:0);
  const sum=clean.reduce((a,b)=>a+b,0);
  if(Math.abs(sum-safeMax)<1e-6)return clean;
  if(sum>0){
   const intScale=Number.isInteger(safeMax)&&safeMax>=points.length;
   const units=intScale?safeMax:Math.round(safeMax*2);
   const out=clean.map(s=>{
    const exact=(s/sum)*units;
    const floor=Math.floor(exact);
    return {floor,rem:exact-floor,pos:s>0};
   });
   if(intScale){
    for(const o of out)if(o.pos&&o.floor===0)o.floor=1;
   }
   let rem=units-out.reduce((n,o)=>n+o.floor,0);
   if(rem>0){
    const order=out.map((o,i)=>({i,rem:o.rem})).sort((a,b)=>b.rem-a.rem||a.i-b.i);
    for(let k=0;k<rem;k++)out[order[k%order.length].i].floor++;
   }else if(rem<0){
    const order=out.map((o,i)=>({i,rem:o.rem,floor:o.floor})).sort((a,b)=>a.rem-b.rem||b.floor-a.floor);
    for(let k=0;rem<0&&k<order.length*units;k++){
     const idx=order[k%order.length].i;
     if(out[idx].floor>1){out[idx].floor--;rem++}
    }
   }
   return out.map(o=>intScale?o.floor:o.floor/2);
  }
 }
 if(Number.isInteger(safeMax)&&safeMax>=points.length){
  const base=Math.floor(safeMax/points.length),rest=safeMax-base*points.length;
  return points.map((_,i)=>base+(i<rest?1:0));
 }
 const units=Math.max(points.length,Math.round(safeMax*2));
 const base=Math.floor(units/points.length),rest=units-base*points.length;
 return points.map((_,i)=>(base+(i<rest?1:0))/2);
}
