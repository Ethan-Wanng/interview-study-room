export type Release={version:string;date:string;title:string;changes:string[]};
export type BridgeRelease={version:string;date:string;title:string;changes:string[]};
export type ReleaseDay={date:string;releases:Release[]};

// 当前站点发布版本号；每次上线前同步更新此值及 lib/releases.ts 顶部条目。
export const APP_VERSION='2026.12.03-1';

export function compareSemver(a?:string|null,b?:string|null):number{
 const pa=String(a||'').replace(/^v/i,'').split('.').map(n=>parseInt(n,10)||0);
 const pb=String(b||'').replace(/^v/i,'').split('.').map(n=>parseInt(n,10)||0);
 const len=Math.max(pa.length,pb.length,3);
 for(let i=0;i<len;i++){
  const da=pa[i]??0,db=pb[i]??0;
  if(da!==db)return da>db?1:-1;
 }
 return 0;
}

// 本地桥接（interview-study-bridge）最新推荐版本。每次发布 bridge 新版本时同步更新此处。
export const BRIDGE_RELEASE:BridgeRelease={
 version:'1.0.6',
 date:'2026-11-27',
 title:'本地桥接升级至 v1.0.6',
 changes:[
  '修复 OpenAI Codex CLI 探测与连接偶发失败：新增多路径自动发现、Windows 注册表系统代理自动继承、各客户端独立沙箱目录隔离，并将 model/list 改为软降级以免超时误杀已初始化进程',
  '新增本地推理前 thread/start 僵尸连接自动重连与超时收敛、分客户端 10s 探测超时保护，以及 codex login 浏览器失败时自动回退 device-auth',
 ],
};

export function groupReleasesByDay(releases:Release[]):ReleaseDay[]{
 const days:ReleaseDay[]=[],byDate=new Map<string,ReleaseDay>();
 for(const r of releases){const date=r.date.trim().replace(/\./g,'-');let d=byDate.get(date);if(!d){d={date,releases:[]};byDate.set(date,d);days.push(d)}d.releases.push(r)}
 return days;
}
