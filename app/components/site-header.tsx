'use client';
import {useEffect} from 'react';
import SiteNav,{type Section} from './site-nav';
import AccountMenu from './account-menu';
import GlobalModelSwitcher from './global-model-switcher';
import {HeaderAiButton} from '../ai/ai-dock';
import {setCurrentNotesUser} from '@/lib/notes-store';

export default function SiteHeader({active,username}:{active:Section;username:string}){
 useEffect(()=>{setCurrentNotesUser(username)},[username]);
 return <header className="ai-header">
  <div className="site-nav-row">
   <SiteNav active={active}/>
   <HeaderAiButton/>
  </div>
  <div className="top-actions"><GlobalModelSwitcher username={username}/><AccountMenu username={username}/></div>
 </header>;
}
