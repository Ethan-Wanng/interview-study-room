'use client';
import JourneyClient from '../../ai/journey-client';
import type {InterviewDoc} from '../../ai/interview-reading';
import type {Subject} from '../subject';
import {backendCodeStacks} from '@/content/backend-tracks';
import {
 backendDbInterviewByLevel,
 backendDbLevels,
 backendDbMigrateMap,
 backendDbPassRate,
 backendDbRanks,
 backendDbTiers,
} from '@/content/backend-db-journey';

const backendDbSubject:Subject={
 id:'backend-db',
 storageKey:'backend-db-journey:v1:',
 name:['MySQL 与关系型数据库','MySQL & Relational DB'],
 eyebrow:'BACKEND · MYSQL',
 title:['MySQL 与关系型数据库：从零建表到原理调优','MySQL & Relational DB: from schema to internals'],
 levels:backendDbLevels,
 tiers:backendDbTiers,
 ranks:backendDbRanks,
 passRate:backendDbPassRate,
 interviewByLevel:backendDbInterviewByLevel,
 interviewSubject:['后端通用','Backend'],
 animations:[],
 exams:[],
 stacks:backendCodeStacks,
 backHref:'/learn/backend',
 backLabel:['返回后端通用','Back to Backend'],
 migrateFrom:{storageKey:'backend-journey:v1:',levelMap:backendDbMigrateMap},
};

export default function BackendDbJourney(props:{username:string;interviews:InterviewDoc[]}){
 return <JourneyClient {...props} subject={backendDbSubject}/>;
}
