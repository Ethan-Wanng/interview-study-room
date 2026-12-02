import type {Stacks} from '../app/ai/stack';

// 后端通用拆分为 6 个循序渐进的子专题；此处只放轻量元数据与进度汇总，避免客户端打包整套课程文本。
export const backendCodeStacks:Stacks={
 backend:[
  {id:'go',icon:'🐹',name:['Go','Go']},
  {id:'java',icon:'☕',name:['Java','Java']},
  {id:'python',icon:'🐍',name:['Python','Python']},
 ],
};

export type BackendSubTrack={
 id:string;
 icon:string;
 name:[string,string];
 status:'ready'|'classic';
 href:string;
 levels:number;
 storageKey?:string;
 legacyIds?:string[];
};

export const backendSubTracks:BackendSubTrack[]=[
 {
  id:'backend-basics',
  icon:'🧱',
  name:['后端基础与 Web 工程','Backend Basics & Web'],
  status:'classic',
  href:'/learn/backend?mode=classic&level=be-basics',
  legacyIds:['be-basics','be-cli','be-ds','be-algo2','be-algo'],
  levels:5,
 },
 {
  id:'backend-db',
  icon:'🗄️',
  name:['MySQL 与关系型数据库','MySQL & Relational DB'],
  status:'ready',
  href:'/learn/backend-db',
  storageKey:'backend-db-journey:v1:',
  levels:12,
 },
 {
  id:'backend-redis',
  icon:'⚡',
  name:['Redis 与缓存工程','Redis & Caching'],
  status:'classic',
  href:'/learn/backend?mode=classic&level=be-redis',
  legacyIds:['be-redis'],
  levels:1,
 },
 {
  id:'backend-net-os',
  icon:'🌐',
  name:['网络、Linux 与操作系统','Network, Linux & OS'],
  status:'classic',
  href:'/learn/backend?mode=classic&level=be-linux',
  legacyIds:['be-linux','be-network','be-http','be-os','be-io','be-trouble'],
  levels:6,
 },
 {
  id:'backend-mq-es',
  icon:'📨',
  name:['消息队列与搜索引擎','MQ, Kafka & Elasticsearch'],
  status:'classic',
  href:'/learn/backend?mode=classic&level=be-mq',
  legacyIds:['be-mq','be-kafka','be-es'],
  levels:3,
 },
 {
  id:'backend-ms',
  icon:'🧩',
  name:['微服务、云原生与系统设计','Microservices, Cloud & System Design'],
  status:'ready',
  href:'/learn/backend-ms',
  storageKey:'backend-ms-journey:v1:',
  levels:12,
 },
];

export const BACKEND_TOTAL_LEVELS=backendSubTracks.reduce((sum,t)=>sum+t.levels,0);

const EXAM_ID=/-(?:train|stage|final|exam)(?:-\d+|\d+)?$/i;

function readPassedSet(storageKey:string,username:string):Set<string>{
 try{
  const raw=localStorage.getItem(storageKey+(username||'guest'));
  if(!raw)return new Set();
  const parsed=JSON.parse(raw) as {passed?:unknown};
  if(!Array.isArray(parsed.passed))return new Set();
  return new Set(parsed.passed.filter((id):id is string=>typeof id==='string'&&!EXAM_ID.test(id)));
 }catch{
  return new Set();
 }
}

export type BackendTrackProgress={byTrack:Record<string,{done:number;total:number}>;done:number;total:number};

export function readBackendTrackProgress(username:string):BackendTrackProgress{
 const legacyPassed=readPassedSet('backend-journey:v1:',username);
 const byTrack:Record<string,{done:number;total:number}>={};
 let done=0;
 for(const track of backendSubTracks){
  let trackDone=0;
  if(track.storageKey){
   trackDone=Math.min(track.levels,readPassedSet(track.storageKey,username).size);
  }else if(track.legacyIds?.length){
   trackDone=track.legacyIds.filter(id=>legacyPassed.has(id)).length;
  }
  byTrack[track.id]={done:trackDone,total:track.levels};
  done+=trackDone;
 }
 return {byTrack,done,total:BACKEND_TOTAL_LEVELS};
}
