'use client';
import {useSyncExternalStore} from 'react';
import JourneyClient from '../../ai/journey-client';
import type {InterviewDoc} from '../../ai/interview-reading';
import type {Subject} from '../subject';
import {backendLevels,backendPassRate,backendRanks,backendTiers} from '@/content/backend-journey';
import {backendInterviewByLevel} from '@/content/backend-links';
import {backendAnimations} from '../../ai/animations/be-lessons';
import {backendExams} from '@/content/exams/backend';
import BackendHub from './backend-hub';

const backendSubject:Subject={
 id:'backend',
 storageKey:'backend-journey:v1:',
 name:['后端通用','Backend fundamentals'],
 eyebrow:'BACKEND',
 title:['后端通用 · 经典路线与训练','Backend · Classic path & training'],
 levels:backendLevels,
 tiers:backendTiers,
 ranks:backendRanks,
 passRate:backendPassRate,
 interviewByLevel:backendInterviewByLevel,
 interviewSubject:['后端通用','Backend'],
 animations:backendAnimations,
 exams:backendExams,
 backHref:'/learn/backend',
 backLabel:['返回后端通用','Back to Backend'],
};

const subLocation=(notify:()=>void)=>{
 window.addEventListener('popstate',notify);
 return()=>window.removeEventListener('popstate',notify);
};

const CLASSIC_PARAMS=['mode','level','exam','quiz','resume','view','from'];

function wantsClassicJourney(){
 const p=new URLSearchParams(window.location.search);
 return CLASSIC_PARAMS.some(k=>p.has(k));
}

export default function BackendJourney(props:{username:string;interviews:InterviewDoc[]}){
 const classic=useSyncExternalStore(subLocation,wantsClassicJourney,()=>false);
 if(classic)return <JourneyClient {...props} subject={backendSubject}/>;
 return <BackendHub username={props.username}/>;
}
