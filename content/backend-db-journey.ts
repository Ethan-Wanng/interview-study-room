import type {AiLevel,Rank,Tier} from './journey';
import {dbSetup,dbCrud,dbModeling} from './backend-db/beginner';
import {dbQuery,dbAppAccess,dbTxCode} from './backend-db/intermediate';
import {dbIndex,dbExplain,dbMvccLock} from './backend-db/advanced';
import {dbWalLogs,dbReplication,dbSharding} from './backend-db/expert';

// MySQL 与关系型数据库子专题（12 关）：从零建表到代码接入、索引调优、MVCC/锁与分库分表。
export const backendDbPassRate=0.65;
export const backendDbTiers:Tier[]=[
 {name:'入门',nameEn:'Beginner',from:0,to:2},
 {name:'进阶',nameEn:'Intermediate',from:3,to:5},
 {name:'高阶',nameEn:'Advanced',from:6,to:8},
 {name:'专家',nameEn:'Expert',from:9,to:11},
];
export const backendDbRanks:Rank[]=[
 {min:0,name:'数据库新手'},
 {min:3,name:'会建表写 SQL'},
 {min:6,name:'能写进业务代码'},
 {min:9,name:'性能与并发调优'},
 {min:12,name:'MySQL 专家'},
];

export const backendDbLevels:AiLevel[]=[
 dbSetup,
 dbCrud,
 dbModeling,
 dbQuery,
 dbAppAccess,
 dbTxCode,
 dbIndex,
 dbExplain,
 dbMvccLock,
 dbWalLogs,
 dbReplication,
 dbSharding,
];

export const backendDbInterviewByLevel:Record<string,string[]>={
 'db-setup':['q-29a390724db3a232','q-fcb3818197d74840'],
 'db-crud':['q-b724a77c6e49ca6e'],
 'db-modeling':['q-bccf2c6308af43a2','q-b6915aa2e0ed5bfb'],
 'db-query':['q-d4f5f1dfd78847c4','q-748dcff591550a41','q-e5b8e628fbdb3be0'],
 'db-app-access':['q-29a390724db3a232'],
 'db-tx-code':['q-c67968a5590c5998'],
 'db-index':['q-f9273f73300969a5','q-fb57f5db74209f3d','q-688f9f1b3801c7e8','q-15fd859316b9b092','q-cd952018025fce71','q-f6c633e90a335b42'],
 'db-explain':['q-f1cc3f9a2d2ad8cc','q-30e09e7fac732f1d','q-f040a7419f630ff3','q-3338596b521f2957'],
 'db-mvcc-lock':['q-4e7895e6f2331baa','q-eeb2b187b632bc0c','q-38fbf93f4a3999f5','q-6eddf08403456b92'],
 'db-wal-logs':['q-f53de83dacee392c','q-c7990f6d0727e5c2','q-51bd3b77aa3fb0b1'],
 'db-replication':['q-8eed302c69b3eb2e'],
 'db-sharding':['q-cd319686c5f3c235'],
};

export const backendDbMigrateMap:Record<string,string[]>={
 'be-db101':['db-setup','db-crud'],
 'be-sql':['db-modeling','db-query'],
 'be-index':['db-index','db-explain'],
 'be-tx':['db-tx-code','db-mvcc-lock'],
 'be-log':['db-wal-logs','db-replication','db-sharding'],
};
