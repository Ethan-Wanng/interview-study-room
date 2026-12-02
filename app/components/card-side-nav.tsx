'use client';
import {useRef,type ReactNode,type TouchEvent} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';

const NO_SWIPE='pre,code,textarea,input,select,.lc-slider,.ai-written-actions,.ai-std-bar,.code-ref-tabs,.an-controls,table,[data-no-swipe]';

/**
 * Returns true if a touch starting at `target` belongs to a control or horizontally
 * scrollable container inside `boundary`, so card-level swipe navigation yields to it.
 */
export function shouldIgnoreCardSwipe(target:EventTarget|null,boundary:Element):boolean{
 const startEl=target instanceof Element?target:target instanceof Node?target.parentElement:null;
 if(!startEl||startEl.closest(NO_SWIPE))return true;
 let cur:Element|null=startEl;
 while(cur&&cur!==boundary){
  if(cur.scrollWidth>cur.clientWidth+1){
   const ox=window.getComputedStyle(cur).overflowX;
   if(ox==='auto'||ox==='scroll'||ox==='overlay')return true;
  }
  cur=cur.parentElement;
 }
 return false;
}

/**
 * Wraps a question or lesson card with full-height left/right hover-highlight click strips
 * on desktop and horizontal touch-swipe navigation on mobile.
 */
export default function CardSideNav({
 children,
 className='',
 onPrev,
 onNext,
 prevLabel='上一题',
 nextLabel='下一题',
 nextPrimary=false,
 showArrows=true,
}:{
 children:ReactNode;
 className?:string;
 onPrev?:()=>void;
 onNext?:()=>void;
 prevLabel?:string;
 nextLabel?:string;
 nextPrimary?:boolean;
 showArrows?:boolean;
}){
 const touchRef=useRef<{x:number;y:number}|null>(null);
 const onTouchStart=(e:TouchEvent<HTMLDivElement>)=>{
  if(e.touches.length!==1||shouldIgnoreCardSwipe(e.target,e.currentTarget)){
   touchRef.current=null;
   return;
  }
  touchRef.current={x:e.touches[0].clientX,y:e.touches[0].clientY};
 };
 const onTouchEnd=(e:TouchEvent<HTMLDivElement>)=>{
  const start=touchRef.current;
  touchRef.current=null;
  if(!start||!e.changedTouches.length)return;
  const dx=e.changedTouches[0].clientX-start.x;
  const dy=e.changedTouches[0].clientY-start.y;
  if(Math.abs(dx)<48||Math.abs(dx)<Math.abs(dy)*1.4)return;
  if(dx<0)onNext?.();
  else onPrev?.();
 };
 return <div className={'side-nav-stage'+(className?' '+className:'')} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} onTouchCancel={()=>{touchRef.current=null;}}>
  {showArrows&&<button
   type="button"
   className="side-nav-btn left"
   disabled={!onPrev}
   onClick={onPrev}
   title={prevLabel}
   aria-label={prevLabel}
  >
   <ChevronLeft size={22}/>
  </button>}
  {children}
  {showArrows&&<button
   type="button"
   className={'side-nav-btn right'+(nextPrimary?' ready':'')}
   disabled={!onNext}
   onClick={onNext}
   title={nextLabel}
   aria-label={nextLabel}
  >
   <ChevronRight size={22}/>
  </button>}
 </div>;
}
