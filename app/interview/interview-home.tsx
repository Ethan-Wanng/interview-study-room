'use client';
import {ArrowRight,BookOpen,RotateCcw,CalendarClock,Plus,Lock} from 'lucide-react';
import {Progress} from '@/components/ui/progress';
import {useI18n} from '../components/i18n';

export type TrackStat={id:string;name:string;icon:string;total:number;learned:number;due:number;mastered:number;course?:{href:string;name:[string,string]}};

// 「面试」首页：今天的进度 + AI 专项实战 + 按学科排列的题库卡片 + 我的题库。
export default function InterviewHome({tracks,mine,member,today,goals,onOpen,onAdd,onGoals}:{tracks:TrackStat[];mine:TrackStat;member:boolean;today:{newDone:number;reviewDone:number;due:number}|null;goals:{new_goal:number;review_goal:number};onOpen:(id:string)=>void;onAdd:()=>void;onGoals:()=>void}){
 const {locale}=useI18n(),L=(zh:string,en:string)=>locale==='en'?en:zh;
 const card=(s:TrackStat,extra?:React.ReactNode)=><button key={s.id} type="button" className="ai-card learn-subject iv-subject" onClick={()=>onOpen(s.id)}>
  <span className="learn-icon">{s.icon}</span><strong>{s.name}</strong>
  <span className="muted">{L(`共 ${s.total} 题 · 已学 ${s.learned} · 已掌握 ${s.mastered}`,`${s.total} questions · ${s.learned} learned · ${s.mastered} mastered`)}</span>
  <Progress value={s.total?s.learned/s.total*100:0}/>
  <span className="learn-foot"><span>{s.due?L(`${s.due} 题待复习`,`${s.due} due`):L('暂无到期复习','Nothing due')}</span><b>{s.learned?L('继续背题','Continue'):L('开始背题','Start')}<ArrowRight size={16}/></b></span>{extra}</button>;
 return <main className="ai-main iv-home">
  <div className="ai-title"><h1>{L('按学科背面试题','Review interview questions by subject')}</h1></div>
  <section className="iv-today">
   <div className="ai-card"><span><BookOpen size={17}/>{L('今日新学','New today')}</span><strong>{today?.newDone??'–'}<small> / {goals.new_goal}</small></strong><Progress value={today?Math.min(100,today.newDone/goals.new_goal*100):0}/></div>
   <div className="ai-card"><span><RotateCcw size={17}/>{L('今日复习','Reviewed today')}</span><strong>{today?.reviewDone??'–'}<small> / {goals.review_goal}</small></strong><Progress value={today?Math.min(100,today.reviewDone/goals.review_goal*100):0}/></div>
   <div className="ai-card"><span><CalendarClock size={17}/>{L('待复习','Due')}</span><strong>{today?.due??'–'}<small> {L('题','')}</small></strong><button type="button" className="iv-link" onClick={onGoals}>{L('设置每日目标','Daily goals')}</button></div>
  </section>
  <section className="learn-space"><h2 className="an-group">{L('AI 专项实战','AI Interview Lab')}</h2><div className="learn-subjects">
   <a href="/interview/architect" className="ai-card learn-subject iv-subject iv-arch">
    <span className="learn-icon">🏛️</span>
    <strong>{L('系统设计深度点评','System Design Review')}</strong>
    <span className="learn-foot"><span/><b>{L('进入','Open')}<ArrowRight size={16}/></b></span>
   </a>
   <a href="/interview/jd-research" className="ai-card learn-subject iv-subject iv-arch">
    <span className="learn-icon">🧭</span>
    <strong>{L('JD / 面经深度调研','JD Deep Research')}</strong>
    <span className="learn-foot"><span/><b>{L('进入','Open')}<ArrowRight size={16}/></b></span>
   </a>
   <a href="/interview/project-drill" className="ai-card learn-subject iv-subject iv-arch">
    <span className="learn-icon">🗂️</span>
    <strong>{L('简历项目深挖 · 追问实战','Project Deep-Dive Drill')}</strong>
    <span className="learn-foot"><span/><b>{L('进入','Open')}<ArrowRight size={16}/></b></span>
   </a>
   <a href="/interview/debug-lab" className="ai-card learn-subject iv-subject iv-arch">
    <span className="learn-icon">🚨</span>
    <strong>{L('线上故障排障沙盒','Incident Debug Sandbox')}</strong>
    <span className="learn-foot"><span/><b>{L('进入','Open')}<ArrowRight size={16}/></b></span>
   </a>
  </div></section>
  <section className="learn-space"><h2 className="an-group">{L('学科题库','Subjects')}</h2><div className="learn-subjects">{tracks.map(s=>card(s))}</div></section>
  <section className="learn-space"><h2 className="an-group">{L('我的题库','My questions')}</h2><div className="learn-subjects">
   {member?<>{mine.total>0&&card(mine)}<button type="button" className="ai-card learn-subject iv-subject iv-add" onClick={onAdd}><span className="learn-icon"><Plus size={26}/></span><strong>{L('添加自己的面试题','Add your own questions')}</strong></button></>
   :<a href="/login?return_to=%2Finterview" className="ai-card learn-subject iv-subject iv-add"><span className="learn-icon"><Lock size={24}/></span><strong>{L('登录后建立私人题库','Sign in for a private bank')}</strong></a>}
  </div></section>
 </main>}
