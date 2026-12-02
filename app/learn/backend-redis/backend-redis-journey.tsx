'use client';
import JourneyClient from '../../ai/journey-client';
import type {InterviewDoc} from '../../ai/interview-reading';
import type {Subject} from '../subject';
import {backendCodeStacks} from '@/content/backend-tracks';
import {
 backendRedisInterviewByLevel,
 backendRedisLevels,
 backendRedisMigrateMap,
 backendRedisPassRate,
 backendRedisRanks,
 backendRedisTiers,
} from '@/content/backend-redis-journey';

const backendRedisSubject:Subject={
 id:'backend-redis',
 storageKey:'backend-redis-journey:v1:',
 name:['Redis 与缓存工程','Redis & Caching'],
 eyebrow:'BACKEND · REDIS',
 title:['Redis 与缓存工程：从结构接入到高可用分片','Redis & Caching: structures to cluster'],
 levels:backendRedisLevels,
 tiers:backendRedisTiers,
 ranks:backendRedisRanks,
 passRate:backendRedisPassRate,
 interviewByLevel:backendRedisInterviewByLevel,
 interviewSubject:['后端通用','Backend'],
 animations:[],
 exams:[],
 stacks:backendCodeStacks,
 backHref:'/learn/backend',
 backLabel:['返回后端通用','Back to Backend'],
 migrateFrom:{storageKey:'backend-journey:v1:',levelMap:backendRedisMigrateMap},
};

export default function BackendRedisJourney(props:{username:string;interviews:InterviewDoc[]}){
 return <JourneyClient {...props} subject={backendRedisSubject}/>;
}
