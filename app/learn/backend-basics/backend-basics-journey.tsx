'use client';
import JourneyClient from '../../ai/journey-client';
import type {InterviewDoc} from '../../ai/interview-reading';
import type {Subject} from '../subject';
import {backendCodeStacks} from '@/content/backend-tracks';
import {
 backendBasicsInterviewByLevel,
 backendBasicsLevels,
 backendBasicsMigrateMap,
 backendBasicsPassRate,
 backendBasicsRanks,
 backendBasicsTiers,
} from '@/content/backend-basics-journey';

const backendBasicsSubject:Subject={
 id:'backend-basics',
 storageKey:'backend-basics-journey:v1:',
 name:['后端基础与 Web 工程','Backend Basics & Web'],
 eyebrow:'BACKEND · WEB ENGINEERING',
 title:['后端基础与 Web 工程：从接口规范到灰度上线','Backend Basics & Web: APIs to safe release'],
 levels:backendBasicsLevels,
 tiers:backendBasicsTiers,
 ranks:backendBasicsRanks,
 passRate:backendBasicsPassRate,
 interviewByLevel:backendBasicsInterviewByLevel,
 interviewSubject:['后端通用','Backend'],
 animations:[],
 exams:[],
 stacks:backendCodeStacks,
 backHref:'/learn/backend',
 backLabel:['返回后端通用','Back to Backend'],
 migrateFrom:{storageKey:'backend-journey:v1:',levelMap:backendBasicsMigrateMap},
};

export default function BackendBasicsJourney(props:{username:string;interviews:InterviewDoc[]}){
 return <JourneyClient {...props} subject={backendBasicsSubject}/>;
}
