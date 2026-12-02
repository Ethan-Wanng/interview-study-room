import {listAiInterviewRecords} from './ai-interview-records';
import type {JdResearchReport,JdResumeProject} from './jd-research-types';

export async function loadTemplateProjects(userId:string,recordId:string){
 const library:JdResumeProject[]=[];
 const history=await listAiInterviewRecords<{report?:JdResearchReport;partialReport?:JdResearchReport}>(userId,'jd-research');
 const seen=new Set<string>();
 for(const row of history){
  if(row.id===recordId)continue;
  const prior=row.payload?.report||row.payload?.partialReport;
  const template=prior?.templateResume??prior?.resume;
  if(!template||template.mode==='rewrite'||!Array.isArray(template.projects))continue;
  for(const p of template.projects){
   if(typeof p?.name!=='string'||!p.name.trim()||!Array.isArray(p.stack)||!p.stack.every(x=>typeof x==='string'))continue;
   if(typeof p?.background!=='string'||!p.background.trim()||!Array.isArray(p.actions)||!Array.isArray(p.results)||!p.actions.length||!p.actions.every(x=>typeof x==='string')||!p.results.every(x=>typeof x==='string'))continue;
   const key=JSON.stringify([p.background,p.actions,p.results,p.stack]).normalize('NFKC').toLowerCase();
   if(seen.has(key))continue;
   seen.add(key);
   const {drill,...description}=p;
   library.push(description);
   if(library.length===40)return library;
  }
 }
 return library;
}

export function projectReferencePrompt(library:JdResumeProject[]){
 if(!library.length)return '';
 return '\n已有参考项目如下。如果目标项目与已有项目的业务场景、职责和实现大致相同，projects 数组中只输出 {"reuse":编号}，直接引用，无需重写项目。仅技术栈相似时不要引用。\n'+JSON.stringify(library.map((p,i)=>({reuse:i,name:p.name,background:p.background.slice(0,250),actions:p.actions.slice(0,2)})));
}
