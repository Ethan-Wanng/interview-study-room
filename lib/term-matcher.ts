import {glossary as originalGlossary} from '@/content/glossary';
import {glossaryAliases,englishDefinition} from '@/content/glossary.en';

export const glossary:Record<string,string>={
 ...originalGlossary,
 ...Object.fromEntries(
  Object.entries(glossaryAliases)
   .filter(([,target])=>Boolean(originalGlossary[target]))
   .map(([alias,target])=>[alias,originalGlossary[target]]),
 ),
};

const terms=Object.keys(glossary).sort((a,b)=>b.length-a.length);
const lookup=new Map(terms.map(t=>[t.toLowerCase(),t]));
const regex=new RegExp('('+terms.map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')','gi');
const SEGMENT_RE=/(`[^`\n]+`|https?:\/\/[^\s<>"'`\u4e00-\u9fff]+)/g;

// 这些缩写或首字母大写类型名在英文普通词汇中高频碰撞，必须大小写精确匹配才视为技术术语。
const CASE_SENSITIVE_TERMS=new Set([
 'GC','STW','CAS','MVS','GMP','RDB','AOF','LRU','LFU','TTL','RPC','TCP','UDP','DNS','TLS','DMA',
 'BPE','SFT','DPO','MoE','RAG','IVF','RRF','MCP','GQA','MQA','ACI','A2A','DOM','BFC','XSS','SSR',
 'CSR','SSG','ISR','GIL','MRO','CAP','TCC','2PC','ACK','CDN','NAT','CSP','HPA','LCP','CLS','INP',
 'TDZ','MHA','RBAC','SSRF','QUIC','JWT','AWQ','GPTQ','TTFT','TPOT','RAII','LEGB','HTTP','HTTPS',
 'SQL','CORS','CSRF','WSGI','ASGI','HNSW','BM25','RLHF','RLVR','GRPO','LoRA','QLoRA','RoPE',
 'Send','Sync','Future','Pin','Trait','Arc','Rc','Weak','Box','Cell','Waker','Unpin','Unsafe',
 'Context','Vendor','Topic','Pod','Service','Deployment','Ingress','Promise','Fiber','Hydration',
 'Harness','Agent','Rust','HyDE',
]);

// 精确判断命中术语在上下文中是否为真正的技术词，拦截英文子串/命令参数以及中文常见生活化/跨词误匹配。
export function isValidTermMatch(fullText:string,start:number,matched:string,canonicalKey:string):boolean{
 const end=start+matched.length;
 const before=fullText.slice(Math.max(0,start-16),start);
 const after=fullText.slice(end,Math.min(fullText.length,end+16));
 const prev=before.slice(-1);
 const next=after.slice(0,1);

 if(/^[A-Za-z0-9]/.test(matched)&&/[A-Za-z0-9_./@-]/.test(prev))return false;
 if(/[A-Za-z0-9]$/.test(matched)&&/[A-Za-z0-9_]/.test(next))return false;

 if(CASE_SENSITIVE_TERMS.has(canonicalKey)&&matched!==canonicalKey)return false;

 if(canonicalKey==='init'&&/(?:git|mod|cargo|npm|pnpm|yarn|uv|poetry|docker|kubectl)\s+$/i.test(before))return false;
 if(canonicalKey==='internal'&&/^\s+[a-z]/.test(after))return false;
 if(canonicalKey==='Agent'&&(before.endsWith('User-')||before.endsWith('user-')))return false;
 if(canonicalKey==='token'&&/cancel\s+$/i.test(before))return false;

 if(canonicalKey==='堆'&&matched==='堆'){
  if(/[一几两三四五六七八九十百千万半成扎大小草土沙雪火粪坟堆]/.test(prev))return false;
  if(before.endsWith('垃圾')||before.endsWith('反应'))return false;
  if(/[满积砌叠放着起成山]/.test(next))return false;
  const nearEdge=(prev&&/[上内里中区外和与或、/「“"（(《\s]/.test(prev))||(next&&/[上内里中区外和与或、/」”"）)》分配内存逃逸空间对象指针结构]/.test(next));
  const cueWindow=before.slice(-8)+after.slice(0,8);
  const hasTechCue=/[栈内存分配逃逸指针对象GC回收空间大小顶排「“（(]/.test(cueWindow)||/(?:heap|alloc)/i.test(cueWindow);
  if(!nearEdge||!hasTechCue)return false;
 }

 if(canonicalKey==='栈'&&matched==='栈'){
  if(/[全客一货]/.test(prev)||/[桥道房]/.test(next))return false;
 }
 if(canonicalKey==='宏'&&matched==='宏'){
  if(/[宽恢]/.test(prev)||/[观大伟图亮丽阔]/.test(next))return false;
 }
 if(canonicalKey==='回表'){
  if(/[返退收拉发]/.test(prev)&&/[单格头]/.test(next))return false;
 }
 if(canonicalKey==='节流'){
  if(before.endsWith('开源')||/[细节春佳字]/.test(prev))return false;
 }
 if(canonicalKey==='元类'){
  if(/[单多基图神词字素]/.test(prev)||next==='型')return false;
 }
 if(canonicalKey==='量化'){
  if(/[轻批数质度可未]/.test(prev)||/[指成目表评考数字结]/.test(next))return false;
 }
 if(canonicalKey==='内联'){
  if(/[脚事样元块框图]/.test(next))return false;
 }
 if(canonicalKey==='向量'){
  if(/[方指偏倾走迈面推转导定一]/.test(prev))return false;
 }
 if(canonicalKey==='反射'){
  if(before.endsWith('条件')||/[漫折镜光]/.test(prev))return false;
 }
 if(canonicalKey==='事务'){
  if(/(?:日常|公共|行政|个人|内部|外部|民事|刑事|公司|家庭)$/.test(before)||/[人政家杂]/.test(prev))return false;
 }
 if(canonicalKey==='越狱'){
  if(/[囚逃犯监]/.test(prev))return false;
 }
 if(canonicalKey==='护栏'){
  if(/[公道桥铁木阳防交]/.test(prev))return false;
 }
 if(canonicalKey==='蒸馏'){
  if(/[水酒器瓶]/.test(next))return false;
 }
 if(canonicalKey==='降级'){
  if(before.endsWith('消费')||/[官职处年留]/.test(prev))return false;
 }
 if(canonicalKey==='回流'){
  if(/[资人血水气暖胃]/.test(prev))return false;
 }

 return true;
}

export type TermSegment=
 |{kind:'text';text:string}
 |{kind:'code';code:string}
 |{kind:'term';text:string;key:string};

// 先保留反引号行内代码和裸 URL，再对纯文本片段做带上下文边界校验的术语扫描，避免拆断代码跨度。
export function tokenizeGlossaryText(text:string,opts?:{skipGlossary?:boolean}):TermSegment[]{
 if(!text)return [];
 const out:TermSegment[]=[];
 let lastSeg=0;
 SEGMENT_RE.lastIndex=0;
 const scanPlain=(plain:string)=>{
  if(!plain)return;
  if(opts?.skipGlossary){
   out.push({kind:'text',text:plain});
   return;
  }
  let pos=0;
  regex.lastIndex=0;
  let m:RegExpExecArray|null;
  while((m=regex.exec(plain))!==null){
   const matched=m[0],start=m.index;
   const key=lookup.get(matched.toLowerCase());
   if(!key||!isValidTermMatch(plain,start,matched,key))continue;
   if(start>pos)out.push({kind:'text',text:plain.slice(pos,start)});
   out.push({kind:'term',text:matched,key});
   pos=start+matched.length;
  }
  if(pos<plain.length)out.push({kind:'text',text:plain.slice(pos)});
 };
 let sm:RegExpExecArray|null;
 while((sm=SEGMENT_RE.exec(text))!==null){
  if(sm.index>lastSeg)scanPlain(text.slice(lastSeg,sm.index));
  const seg=sm[0];
  if(seg.startsWith('`')&&seg.endsWith('`')&&seg.length>2){
   out.push({kind:'code',code:seg.slice(1,-1).replace(/\r?\n/g,'\\n')});
  }else{
   out.push({kind:'text',text:seg});
  }
  lastSeg=sm.index+seg.length;
 }
 if(lastSeg<text.length)scanPlain(text.slice(lastSeg));
 return out;
}

// 找出文本中出现的词库术语（去重，按首次出现排序），用于在答案下方列出名词解释。
export function findTerms(...texts:string[]):string[]{
 const found:string[]=[];
 for(const text of texts){
  if(!text)continue;
  const cleaned=text
   .replace(/https?:\/\/[^\s<>"'`\u4e00-\u9fff]+/g,' ')
   .replace(/`([^`\n]+)`/g,' $1 ');
  regex.lastIndex=0;
  let m:RegExpExecArray|null;
  while((m=regex.exec(cleaned))!==null){
   const key=lookup.get(m[0].toLowerCase());
   if(key&&isValidTermMatch(cleaned,m.index,m[0],key)&&!found.includes(key))found.push(key);
  }
 }
 return found;
}

// 用同一套边界和上下文规则检查某段文本是否已经提到指定术语。
export function termInText(text:string,term:string):boolean{
 if(!text||!term)return false;
 const esc=term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const re=new RegExp(esc,'gi');
 const canon=lookup.get(term.toLowerCase())??term;
 let m:RegExpExecArray|null;
 while((m=re.exec(text))!==null){
  if(isValidTermMatch(text,m.index,m[0],canon))return true;
 }
 return false;
}

export const termDefinition=(key:string,locale:string)=>locale==='en'?englishDefinition(key):glossary[key];
