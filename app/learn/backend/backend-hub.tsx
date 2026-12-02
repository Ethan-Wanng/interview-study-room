'use client';
import '../../ai/ai.css';
import {useCallback,useRef,useSyncExternalStore} from 'react';
import {ArrowLeft,ArrowRight,Dumbbell} from 'lucide-react';
import {Progress} from '@/components/ui/progress';
import {useI18n} from '../../components/i18n';
import SiteHeader from '../../components/site-header';
import {backendSubTracks,readBackendTrackProgress} from '@/content/backend-tracks';

const subscribe=(notify:()=>void)=>{
 window.addEventListener('storage',notify);
 window.addEventListener('ai-journey-change',notify);
 return()=>{
  window.removeEventListener('storage',notify);
  window.removeEventListener('ai-journey-change',notify);
 };
};

export default function BackendHub({username}:{username:string}){
 const {locale}=useI18n(),L=(zh:string,en:string)=>locale==='en'?en:zh;
 const raw=useSyncExternalStore(
  subscribe,
  ()=>{
   const p=readBackendTrackProgress(username);
   return `${p.done}/${p.total}|${backendSubTracks.map(t=>p.byTrack[t.id]?.done??0).join(',')}`;
  },
  ()=>'',
 );
 const [sumPart,trackPart='']=raw.split('|');
 const [doneStr='0',totalStr='39']=(sumPart||'').split('/');
 const done=Number(doneStr)||0,total=Number(totalStr)||39;
 const trackDoneList=trackPart?trackPart.split(',').map(Number):backendSubTracks.map(()=>0);
 const rafRef=useRef<number|null>(null);

 const handleCardMove=useCallback((e:React.PointerEvent<HTMLAnchorElement>)=>{
  if(e.pointerType!=='mouse')return;
  const el=e.currentTarget;
  const clientX=e.clientX,clientY=e.clientY;
  if(rafRef.current)cancelAnimationFrame(rafRef.current);
  rafRef.current=requestAnimationFrame(()=>{
   const r=el.getBoundingClientRect();
   el.style.setProperty('--mx',`${Math.round(clientX-r.left)}px`);
   el.style.setProperty('--my',`${Math.round(clientY-r.top)}px`);
  });
 },[]);

 return <div className="ai-shell">
  <SiteHeader active="learn" username={username}/>
  <main className="ai-main">
   <a href="/learn" className="ai-back"><ArrowLeft size={16}/>{L('返回学习','Back to Learn')}</a>
   <div className="ai-title">
    <span className="eyebrow">BACKEND</span>
    <h1>{L('后端通用','Backend')}</h1>
    <Progress value={total?done/total*100:0}/>
   </div>
   <div className="ai-modes">
    <a href="/learn/backend?mode=classic" className="ai-card ai-mode ai-mode-link">
     <Dumbbell size={22}/>
     <strong>{L('综合训练与经典路线','Training & classic path')}</strong>
    </a>
   </div>
   <div className="learn-subjects bh-grid">
    {backendSubTracks.map((t,i)=>{
     const trackDone=trackDoneList[i]||0;
     return <a key={t.id} href={t.href} className="ai-card learn-subject bh-card" onPointerMove={handleCardMove}>
      <div className="learn-subject-head">
       <span className="learn-icon">{t.icon}</span>
       <strong>{L(...t.name)}</strong>
      </div>
      <Progress value={t.levels?trackDone/t.levels*100:0}/>
      <span className="learn-foot">
       <span className="bh-num">{L(`已通关 ${trackDone}/${t.levels}`,`${trackDone}/${t.levels}`)}</span>
       <b><span>{trackDone?L('继续学习','Continue'):L('开始学习','Start')}</span><ArrowRight size={15}/></b>
      </span>
     </a>;
    })}
   </div>
  </main>
 </div>;
}
