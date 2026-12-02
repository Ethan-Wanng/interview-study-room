'use client';
import {BookText,Dumbbell,GraduationCap,MessagesSquare} from 'lucide-react';
import {useI18n} from './i18n';
import GlobalSearch from './global-search';

export type Section='learn'|'interview'|'notes'|'playground'|'stories'|'about'|'practice'|'feedback'|'releases';

// 全站顶栏主导航：学习｜训练｜面试｜笔记｜搜索。
export default function SiteNav({active}:{active:Section}){
 const {locale}=useI18n();
 const L=(zh:string,en:string)=>locale==='en'?en:zh;

 const item=(id:Section,href:string,icon:React.ReactNode,label:string)=>(
  <a
   href={href}
   className={active===id?'on':undefined}
   aria-current={active===id?'page':undefined}
  >
   {icon}
   <span>{label}</span>
  </a>
 );

 return (
  <nav className="site-nav" aria-label={L('主导航','Main navigation')}>
   {item('learn','/learn',<GraduationCap size={17}/>,L('学习','Learn'))}
   {item('practice','/practice',<Dumbbell size={17}/>,L('训练','Practice'))}
   {item('interview','/interview',<MessagesSquare size={17}/>,L('面试','Interview'))}
   {item('notes','/notes',<BookText size={17}/>,L('笔记','Notes'))}
   <GlobalSearch/>
  </nav>
 );
}
