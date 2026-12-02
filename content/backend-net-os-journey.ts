import type {AiLevel,Rank,Tier} from './journey';
import {noLinuxShell,noTcpUdp} from './backend-net-os/beginner';
import {noHttpTls,noProcThread} from './backend-net-os/intermediate';
import {noMemoryVm,noIoEpoll} from './backend-net-os/advanced';
import {noZeroCopy,noTroubleshoot} from './backend-net-os/expert';

// 网络、Linux 与操作系统子专题（8 关）：Linux/端口排查与 TCP → HTTP/2/TLS/并发调度 → 虚拟内存/epoll → 零拷贝与高负载排障。
export const backendNetOsPassRate=0.65;
export const backendNetOsTiers:Tier[]=[
 {name:'入门',nameEn:'Beginner',from:0,to:1},
 {name:'进阶',nameEn:'Intermediate',from:2,to:3},
 {name:'高阶',nameEn:'Advanced',from:4,to:5},
 {name:'专家',nameEn:'Expert',from:6,to:7},
];
export const backendNetOsRanks:Rank[]=[
 {min:0,name:'命令行入门'},
 {min:2,name:'网络抓包熟手'},
 {min:4,name:'并发调度上手'},
 {min:6,name:'内核 IO 精通'},
 {min:8,name:'系统排障专家'},
];

export const backendNetOsLevels:AiLevel[]=[
 noLinuxShell,
 noTcpUdp,
 noHttpTls,
 noProcThread,
 noMemoryVm,
 noIoEpoll,
 noZeroCopy,
 noTroubleshoot,
];

export const backendNetOsInterviewByLevel:Record<string,string[]>={
 'no-linux-shell':['q-064ae81801a23ffa','q-4e7ba0cd44f8f0c2','q-ebbd68878265c297','q-945fd8838f586e85','q-20647881755f1bcc','q-775f4016dac8d309'],
 'no-tcp-udp':['q-08fb60683f76a0f5','q-7eaa08c3883d24fd','q-9cafb41f379b66d3','q-266a817d33c39176','q-5e4b02fba660c3d1','q-e48ceda1aa7e7e69'],
 'no-http-tls':['q-712d081146d2d5cd','q-bae3ef9bd253e77c','q-467a0dc0db3571c5','q-cb0c4508f2549bbd'],
 'no-proc-thread':['q-abf6ed0c4ad00169','q-adac1ec35e7f941e','q-e589589dbad27964','q-d1acf4f9a611ff20','q-c2e4202d9e1de1d3'],
 'no-memory-vm':['q-3815bab197131d92','q-120d31b841b7fb71','q-57c6a0543894c09a','q-d9be8db39304efb7','q-bcb204b094576be8'],
 'no-io-epoll':['q-c27a84be9ecfdf3e','q-79ca7d2d3eb09607','q-91a8f84073b3f1fe','q-c6f65211e594ea8c','q-2c9515ac92903960'],
 'no-zero-copy':['q-4d79d9e36de19dab','q-1ff0f10ea03551b5','q-4c5f1e650374e6f3'],
 'no-troubleshoot':['q-076449b355ef6734','q-94fc03cdda96b367','q-b515960b47d0fb77','q-5507ee2fe6c6f2a9','q-a8f1e56596cf95da','q-d17fdfcf3be09b46','q-785843ed24adfb0e'],
};

export const backendNetOsMigrateMap:Record<string,string[]>={
 'be-linux':['no-linux-shell'],
 'be-network':['no-tcp-udp'],
 'be-http':['no-http-tls'],
 'be-os':['no-proc-thread','no-memory-vm'],
 'be-io':['no-io-epoll','no-zero-copy'],
 'be-trouble':['no-troubleshoot'],
};
