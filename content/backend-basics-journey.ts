import type {AiLevel,Rank,Tier} from './journey';
import {bbHttpApi,bbAuthSession} from './backend-basics/beginner';
import {bbCliGit,bbDsMap} from './backend-basics/intermediate';
import {bbAlgoPattern,bbCleanArch} from './backend-basics/advanced';
import {bbSecurity,bbTestingCi} from './backend-basics/expert';

// 后端基础与 Web 工程子专题（8 关）：HTTP/鉴权 → 终端Git配置与数据结构 → 算法/分层架构 → 安全防重放与单测灰度。
export const backendBasicsPassRate=0.65;
export const backendBasicsTiers:Tier[]=[
 {name:'入门',nameEn:'Beginner',from:0,to:1},
 {name:'进阶',nameEn:'Intermediate',from:2,to:3},
 {name:'高阶',nameEn:'Advanced',from:4,to:5},
 {name:'专家',nameEn:'Expert',from:6,to:7},
];
export const backendBasicsRanks:Rank[]=[
 {min:0,name:'Web 初学者'},
 {min:2,name:'接口规范入门'},
 {min:4,name:'工程结构熟手'},
 {min:6,name:'代码质量高手'},
 {min:8,name:'工程化老兵'},
];

export const backendBasicsLevels:AiLevel[]=[
 bbHttpApi,
 bbAuthSession,
 bbCliGit,
 bbDsMap,
 bbAlgoPattern,
 bbCleanArch,
 bbSecurity,
 bbTestingCi,
];

export const backendBasicsInterviewByLevel:Record<string,string[]>={
 'bb-http-api':['q-7314d29f4c8ca639'],
 'bb-auth-session':[],
 'bb-cli-git':['q-31ed7ebd242ddb79','q-eedf93d3b0d049a4','q-f5db80a74a10c0eb','q-c68cdee90c65dfe4'],
 'bb-ds-map':['q-b13c09da3854131b','q-0adefd5c99137f6a','q-10fca5eeb2dea1df','q-6eab38b038a5a8b0','q-57fb9e7af5c408c6','q-4bb9271918ffa37c'],
 'bb-algo-pattern':['q-65908ecd4d784c67','q-7934b553b7e39e8d','q-38541cc7f4c6e66a','q-0385c889a7b8ea8e'],
 'bb-clean-arch':[],
 'bb-security':[],
 'bb-testing-ci':[],
};

export const backendBasicsMigrateMap:Record<string,string[]>={
 'be-basics':['bb-http-api','bb-auth-session'],
 'be-cli':['bb-cli-git','bb-testing-ci'],
 'be-ds':['bb-ds-map'],
 'be-algo2':['bb-algo-pattern'],
 'be-algo':['bb-clean-arch','bb-security'],
};
