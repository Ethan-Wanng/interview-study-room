'use client';
import JourneyClient from '../../ai/journey-client';
import type {InterviewDoc} from '../../ai/interview-reading';
import type {Subject} from '../subject';
import {backendCodeStacks} from '@/content/backend-tracks';
import {
 backendMsInterviewByLevel,
 backendMsLevels,
 backendMsMigrateMap,
 backendMsPassRate,
 backendMsRanks,
 backendMsTiers,
} from '@/content/backend-ms-journey';

const backendMsSubject:Subject={
 id:'backend-ms',
 storageKey:'backend-ms-journey:v1:',
 name:['微服务、云原生与系统设计','Microservices, Cloud & System Design'],
 eyebrow:'BACKEND · MICROSERVICES',
 title:['微服务、云原生与系统设计：从拆分到高并发实战','Microservices, Cloud & System Design'],
 levels:backendMsLevels,
 tiers:backendMsTiers,
 ranks:backendMsRanks,
 passRate:backendMsPassRate,
 interviewByLevel:backendMsInterviewByLevel,
 interviewSubject:['后端通用','Backend'],
 animations:[],
 exams:[],
 stacks:backendCodeStacks,
 backHref:'/learn/backend',
 backLabel:['返回后端通用','Back to Backend'],
 migrateFrom:{storageKey:'backend-journey:v1:',levelMap:backendMsMigrateMap},
};

export default function BackendMsJourney(props:{username:string;interviews:InterviewDoc[]}){
 return <JourneyClient {...props} subject={backendMsSubject}/>;
}
