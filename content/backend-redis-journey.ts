import type {AiLevel,Rank,Tier} from './journey';
import {rdSetupTypes,rdCacheAside} from './backend-redis/beginner';
import {rdCacheHazards,rdLeaderboardGeo} from './backend-redis/intermediate';
import {rdLockLua,rdPersistEvict} from './backend-redis/advanced';
import {rdClusterHa,rdHotkeyBigkey} from './backend-redis/expert';

// Redis 与缓存工程子专题（8 关）：起步与五大结构 → 旁路缓存/穿透击穿雪崩/特色场景 → 分布式锁 Lua/持久化淘汰 → 集群分片与热 BigKey 治理。
export const backendRedisPassRate=0.65;
export const backendRedisTiers:Tier[]=[
 {name:'入门',nameEn:'Beginner',from:0,to:1},
 {name:'进阶',nameEn:'Intermediate',from:2,to:3},
 {name:'高阶',nameEn:'Advanced',from:4,to:5},
 {name:'专家',nameEn:'Expert',from:6,to:7},
];
export const backendRedisRanks:Rank[]=[
 {min:0,name:'缓存初识'},
 {min:2,name:'旁路缓存上手'},
 {min:4,name:'高防避坑熟手'},
 {min:6,name:'分布式锁高手'},
 {min:8,name:'Redis 架构专家'},
];

export const backendRedisLevels:AiLevel[]=[
 rdSetupTypes,
 rdCacheAside,
 rdCacheHazards,
 rdLeaderboardGeo,
 rdLockLua,
 rdPersistEvict,
 rdClusterHa,
 rdHotkeyBigkey,
];

export const backendRedisInterviewByLevel:Record<string,string[]>={
 'rd-setup-types':['q-69f69b18e3ca037a','q-5f578456bdbb0143','q-baae548966245f03'],
 'rd-cache-aside':['q-eb490c6677302d5f'],
 'rd-cache-hazards':['q-5380e13be164d77c','q-f0bec2c563e570d6'],
 'rd-leaderboard-geo':[],
 'rd-lock-lua':['q-673bae355c0f16fd','q-c90bd2a4838c6555'],
 'rd-persist-evict':['q-93e8dfebc307c185','q-117d2cac6f786ddb'],
 'rd-cluster-ha':[],
 'rd-hotkey-bigkey':[],
};

export const backendRedisMigrateMap:Record<string,string[]>={
 'be-redis':['rd-setup-types','rd-cache-aside','rd-cache-hazards','rd-lock-lua','rd-persist-evict'],
};
