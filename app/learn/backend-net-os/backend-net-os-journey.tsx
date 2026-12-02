'use client';
import JourneyClient from '../../ai/journey-client';
import type {InterviewDoc} from '../../ai/interview-reading';
import type {Subject} from '../subject';
import {backendCodeStacks} from '@/content/backend-tracks';
import {
 backendNetOsInterviewByLevel,
 backendNetOsLevels,
 backendNetOsMigrateMap,
 backendNetOsPassRate,
 backendNetOsRanks,
 backendNetOsTiers,
} from '@/content/backend-net-os-journey';

const backendNetOsSubject:Subject={
 id:'backend-net-os',
 storageKey:'backend-net-os-journey:v1:',
 name:['网络、Linux 与操作系统','Network, Linux & OS'],
 eyebrow:'BACKEND · NET & OS',
 title:['网络、Linux 与操作系统：从命令排障到 epoll 与零拷贝','Network, Linux & OS: from CLI debugging to epoll & zero-copy'],
 levels:backendNetOsLevels,
 tiers:backendNetOsTiers,
 ranks:backendNetOsRanks,
 passRate:backendNetOsPassRate,
 interviewByLevel:backendNetOsInterviewByLevel,
 interviewSubject:['后端通用','Backend'],
 animations:[],
 exams:[],
 stacks:backendCodeStacks,
 backHref:'/learn/backend',
 backLabel:['返回后端通用','Back to Backend'],
 migrateFrom:{storageKey:'backend-journey:v1:',levelMap:backendNetOsMigrateMap},
};

export default function BackendNetOsJourney(props:{username:string;interviews:InterviewDoc[]}){
 return <JourneyClient {...props} subject={backendNetOsSubject}/>;
}
