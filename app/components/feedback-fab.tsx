'use client';
import {MessageSquarePlus} from 'lucide-react';
import {useI18n} from './i18n';

// 根据当前页面猜反馈属于哪个模块（和反馈页的模块下拉选项一致）。
function moduleOf(path:string){
 for(const id of ['go','backend','ai','frontend','english'])if(path.includes('/'+id))return id;
 if(path.startsWith('/playground'))return 'playground';
 if(path.startsWith('/stories'))return 'stories';
 if(path.startsWith('/about'))return 'about';
 if(path.startsWith('/interview'))return 'interview';
 if(path.startsWith('/practice'))return 'practice';
 return 'general';
}

export function buildFeedbackHref(pathAndSearch:string):string{
 return `/feedback?type=bug&module=${moduleOf(pathAndSearch)}&page=${encodeURIComponent(pathAndSearch.slice(0,200))}`;
}

export default function FeedbackFab(){
 const {locale}=useI18n(),L=(zh:string,en:string)=>locale==='en'?en:zh;
 const open=()=>{const p=window.location.pathname+window.location.search;window.open(buildFeedbackHref(p),'_blank','noopener')};
 return <button type="button" className="header-pill" onClick={open} title={L('反馈','Feedback')} aria-label={L('反馈','Feedback')}><MessageSquarePlus size={16}/><span>{L('反馈','Feedback')}</span></button>;
}
