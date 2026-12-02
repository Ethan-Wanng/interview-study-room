'use client';
import JourneyClient from '../../ai/journey-client';
import type {InterviewDoc} from '../../ai/interview-reading';
import type {Subject} from '../subject';
import {backendCodeStacks} from '@/content/backend-tracks';
import {
 backendMqEsInterviewByLevel,
 backendMqEsLevels,
 backendMqEsMigrateMap,
 backendMqEsPassRate,
 backendMqEsRanks,
 backendMqEsTiers,
} from '@/content/backend-mq-es-journey';

const backendMqEsSubject:Subject={
 id:'backend-mq-es',
 storageKey:'backend-mq-es-journey:v1:',
 name:['消息队列与搜索引擎','MQ, Kafka & Elasticsearch'],
 eyebrow:'BACKEND · MQ & ES',
 title:['消息队列与搜索引擎：从异步削峰到 CDC 同步与检索调优','MQ, Kafka & ES: from async decoupling to CDC & search'],
 levels:backendMqEsLevels,
 tiers:backendMqEsTiers,
 ranks:backendMqEsRanks,
 passRate:backendMqEsPassRate,
 interviewByLevel:backendMqEsInterviewByLevel,
 interviewSubject:['后端通用','Backend'],
 animations:[],
 exams:[],
 stacks:backendCodeStacks,
 backHref:'/learn/backend',
 backLabel:['返回后端通用','Back to Backend'],
 migrateFrom:{storageKey:'backend-journey:v1:',levelMap:backendMqEsMigrateMap},
};

export default function BackendMqEsJourney(props:{username:string;interviews:InterviewDoc[]}){
 return <JourneyClient {...props} subject={backendMqEsSubject}/>;
}
