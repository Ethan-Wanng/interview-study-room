import type {AiLevel,Rank,Tier} from './journey';
import {msSplit,msRpcGrpc,msGateway} from './backend-ms/beginner';
import {msTimeoutRetry,msRatelimit,msCircuitBreaker} from './backend-ms/intermediate';
import {msDiscovery,msObservability,msConsistency} from './backend-ms/advanced';
import {msDocker,msK8s,msSysdesign} from './backend-ms/expert';

// 微服务、云原生与系统设计子专题（12 关）：拆服务与接口互通 → 容错限流熔断 → 可观测与最终一致 → 容器编排与高并发设计。
export const backendMsPassRate=0.65;
export const backendMsTiers:Tier[]=[
 {name:'入门',nameEn:'Beginner',from:0,to:2},
 {name:'进阶',nameEn:'Intermediate',from:3,to:5},
 {name:'高阶',nameEn:'Advanced',from:6,to:8},
 {name:'专家',nameEn:'Expert',from:9,to:11},
];
export const backendMsRanks:Rank[]=[
 {min:0,name:'单体起步'},
 {min:3,name:'服务互通'},
 {min:6,name:'容错治理熟手'},
 {min:9,name:'分布式专家'},
 {min:12,name:'架构师'},
];

export const backendMsLevels:AiLevel[]=[
 msSplit,
 msRpcGrpc,
 msGateway,
 msTimeoutRetry,
 msRatelimit,
 msCircuitBreaker,
 msDiscovery,
 msObservability,
 msConsistency,
 msDocker,
 msK8s,
 msSysdesign,
];

export const backendMsInterviewByLevel:Record<string,string[]>={
 'ms-split':['q-95b656f5b11cb77f','q-edec811e0206d842'],
 'ms-rpc-grpc':['q-bae3ef9bd253e77c'],
 'ms-gateway':['q-669134ea42957fa7'],
 'ms-timeout-retry':['q-b47c07d071d43bf2','q-45ddd805046a1bb9','q-101b88ee52b7f990'],
 'ms-ratelimit':['q-0fc17c67c73985e3'],
 'ms-circuit-breaker':['q-cfbeeb3c8e1b795c'],
 'ms-discovery':['q-7e9b9c3a30161c07'],
 'ms-observability':['q-a05df95decf82b88','q-f63a9898d9719658'],
 'ms-consistency':['q-e994dda5397d9993','q-42228e55cc58156f','q-08815d2a347da9a6'],
 'ms-docker':['q-3679d212a21d6fd0','q-cb838566450dfa2f','q-338e4cf75022dc37'],
 'ms-k8s':['q-7fe202eb59a13335','q-4682e872ed62f6cb','q-d6725d35240da255','q-48b7e0cab640bde1','q-fc7ea79fe2b6761b'],
 'ms-sysdesign':['q-7effdfe28efadfc5','q-a5f621cc1a466d2b','q-7138fcef812a175d','q-86c77d0e210b4bb1','q-d8a0de319df7b53f','q-e515334b28bfcf33','q-bb52f073482e6b98','q-d3c8669e41992c81'],
};

export const backendMsMigrateMap:Record<string,string[]>={
 'be-ms':['ms-split','ms-timeout-retry','ms-ratelimit','ms-circuit-breaker','ms-discovery','ms-observability','ms-consistency'],
 'be-cloud':['ms-docker','ms-k8s'],
 'be-design':['ms-sysdesign'],
};
