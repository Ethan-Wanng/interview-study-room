import type {AiLevel,Rank,Tier} from './journey';
import {mqAsyncDecouple,mqReliability} from './backend-mq-es/beginner';
import {mqOrderDelay,mqKafkaArch} from './backend-mq-es/intermediate';
import {mqKafkaPerf,mqEsInverted} from './backend-mq-es/advanced';
import {mqEsQueryScore,mqSyncCdc} from './backend-mq-es/expert';

// 消息队列与搜索引擎子专题（8 关）：异步削峰与防丢幂等 → 局部有序/延迟队列/Kafka分区组 → Kafka性能调优/倒排索引 → BM25/深翻页与 CDC 同步。
export const backendMqEsPassRate=0.65;
export const backendMqEsTiers:Tier[]=[
 {name:'入门',nameEn:'Beginner',from:0,to:1},
 {name:'进阶',nameEn:'Intermediate',from:2,to:3},
 {name:'高阶',nameEn:'Advanced',from:4,to:5},
 {name:'专家',nameEn:'Expert',from:6,to:7},
];
export const backendMqEsRanks:Rank[]=[
 {min:0,name:'异步入门'},
 {min:2,name:'可靠防丢上手'},
 {min:4,name:'Kafka 分区熟手'},
 {min:6,name:'搜索内核精通'},
 {min:8,name:'链路一致性专家'},
];

export const backendMqEsLevels:AiLevel[]=[
 mqAsyncDecouple,
 mqReliability,
 mqOrderDelay,
 mqKafkaArch,
 mqKafkaPerf,
 mqEsInverted,
 mqEsQueryScore,
 mqSyncCdc,
];

export const backendMqEsInterviewByLevel:Record<string,string[]>={
 'mq-async-decouple':['q-4c426a32d66c1d34'],
 'mq-reliability':['q-e50ed379a12e63dd','q-e6c72f010b0cee81','q-79e3ddc50f8c1d3d','q-c9408c92e3b633e8'],
 'mq-order-delay':['q-cab215c3ebd54bc6','q-d4f4d2117fb88f36','q-a8b7c63e068c6143'],
 'mq-kafka-arch':['q-fdd9d1567fb96ff8','q-9b6c6aae2bfba860','q-81119323c2239050','q-051a5cf2e2d57304'],
 'mq-kafka-perf':['q-809c5b34d0dfaf47','q-fbd8a4dce2890044','q-f46b7545e229dd20','q-8651521ae8627b69','q-64d6c9192640528c','q-81c178be884a95ad','q-d52b9b98efc875aa','q-8fc0261d8b859786'],
 'mq-es-inverted':['q-f6cf502061f92bbc','q-50f13c1c6dc21a1d','q-583f8519476cc645','q-f2a89c6060d800c7','q-fe61f34b684b17a6'],
 'mq-es-query-score':['q-dc8f488334ac56de','q-34abf51f2155f612','q-ce12f5e3bd470427','q-e852cae670f60f1e','q-ef1273fe7017c2a6'],
 'mq-sync-cdc':['q-df91f29d9c73e36c','q-255ea12bba3109d1'],
};

export const backendMqEsMigrateMap:Record<string,string[]>={
 'be-mq':['mq-async-decouple','mq-reliability','mq-order-delay'],
 'be-kafka':['mq-kafka-arch','mq-kafka-perf'],
 'be-es':['mq-es-inverted','mq-es-query-score','mq-sync-cdc'],
};
