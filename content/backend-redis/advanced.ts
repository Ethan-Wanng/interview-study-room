import type {AiLevel} from '../journey';

export const rdLockLua:AiLevel={
 id:'rd-lock-lua',
 title:'Redis 分布式锁与 Lua 原子脚本',
 summary:'SET NX PX、防误删唯一 Token、Lua 解锁、看门狗续期与 RedLock 边界',
 lessons:[
  {
   title:'为什么加锁和设过期必须是一条命令，解锁要用 Lua？',
   body:'用 Redis 做跨实例分布式互斥锁，最常见三连坑：\n坑 1：先 SETNX 再 EXPIRE——两条命令中间如果客户端崩了，这把锁就成了永远不释放的死锁！正确写法：`SET lock:order:42 <unique_token> NX PX 10000` 一条命令原子完成。\n坑 2：删错别人的锁——线程 A 加锁 10s 但业务跑了 12s，第 10s 锁过期被线程 B 抢走；第 12s A 干完直接 DEL lock:order:42，就把 B 的锁删了！因此加锁值必须放只有自己知道的唯一随机 token（UUID）。\n坑 3：GET 比 token 再 DEL 不是原子的！必须把“比对 value == token 后再 DEL”写进一段 Redis Lua 脚本里，靠 Redis 单线程原子执行。',
   code:`-- 分布式锁安全解锁 Lua 脚本
if redis.call("GET", KEYS[1]) == ARGV[1] then
    return redis.call("DEL", KEYS[1])
else
    return 0
end`,
   explain:[
    {at:'if redis.call("GET", KEYS[1]) == ARGV[1] then',text:'只有在锁里的持有人令牌仍等于自己的 token 时才允许删除，绝不误杀别人新拿到的锁。'},
    {at:'return redis.call("DEL", KEYS[1])',to:'end',text:'整个读取与删除打包在单段 Lua 脚本中作为一条原子指令运行，中间绝不会被其他客户端插队。'},
   ],
  },
  {
   title:'任务真跑超时了怎么办：看门狗续期 & 架构边界',
   body:'一、WatchDog 看门狗：像 Redisson 会起一个后台守护定时任务，如果持有锁的任务还在正常执行，每隔 ttl/3（如每 10s）自动调用 PEXPIRE 续命到 30s；一旦进程真宕机，续期停掉，30s 后锁自然释放。\n二、主从异步复制丢锁与 RedLock：在主从异步复制下，主节点刚加完锁还没同步给从节点就宕机，从节点升主后第二个客户端也能抢到同把锁！对资金绝对互斥的高敏操作，最终还是要落到数据库乐观锁（version CAS）或状态机条件更新做最后底线。',
  },
  {
   title:'自己动手写：一个带防误删 Token 与 TTL 的分布式锁模拟',
   body:'按你选的语言补全 DistLock：实现 Acquire（仅空闲或已过期时加锁并记录 token）与 Release（核对当前持锁 token 一致才删除，否则拒绝返回 false）。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 Acquire 与 Release：确保过期抢占安全、持锁期间互斥、且校验 token 防误删别人锁。',
       '在操场运行校验重入拦截、过期后他人加锁以及旧主误解锁被拒的结果。',
      ],
      expect:'A lock: true\nB lock at t=105: false\nB lock after A expired: true\nA late release on B lock: false',
     },
     code:`package main

import "fmt"

type lockEntry struct {
	token string
	expAt int64
}

type DistLock struct {
	locks map[string]lockEntry
}

func (d *DistLock) Acquire(key, token string, now, ttl int64) bool {
	// TODO 1：若 key 存在且 now < entry.expAt，说明锁仍在他人有效期内，返回 false；否则写入并返回 true
	return false
}

func (d *DistLock) Release(key, token string) bool {
	// TODO 2：仅当 key 存在且 entry.token == token 时 delete(d.locks, key) 并返回 true，否则返回 false
	return false
}

func main() {
	dl := &DistLock{locks: make(map[string]lockEntry)}
	fmt.Println("A lock:", dl.Acquire("sku:1", "tok-A", 100, 20))
	fmt.Println("B lock at t=105:", dl.Acquire("sku:1", "tok-B", 105, 20))
	fmt.Println("B lock after A expired:", dl.Acquire("sku:1", "tok-B", 125, 20))
	fmt.Println("A late release on B lock:", dl.Release("sku:1", "tok-A"))
}`,
     explain:[
      {at:'package main',to:'locks map[string]lockEntry',text:'模拟 Redis 存储的锁键、唯一令牌和到期时间。'},
      {at:'func (d *DistLock) Acquire(',to:'return false',text:'TODO 1：互斥抢锁，仅空闲或超期后允许覆写夺锁。'},
      {at:'func (d *DistLock) Release(',to:'return false',text:'TODO 2：原子比对 token 防误删（等同解锁 Lua 脚本）。'},
      {at:'func main() {',to:'dl.Release("sku:1", "tok-A"))',text:'模拟经典并发超时事故：A 过期后 B 抢到锁，迟到的 A 解锁被拦下。'},
     ],
     solution:{
      code:`package main

import "fmt"

type lockEntry struct {
	token string
	expAt int64
}

type DistLock struct {
	locks map[string]lockEntry
}

func (d *DistLock) Acquire(key, token string, now, ttl int64) bool {
	if cur, ok := d.locks[key]; ok && now < cur.expAt {
		return false
	}
	d.locks[key] = lockEntry{token: token, expAt: now + ttl}
	return true
}

func (d *DistLock) Release(key, token string) bool {
	cur, ok := d.locks[key]
	if !ok || cur.token != token {
		return false
	}
	delete(d.locks, key)
	return true
}

func main() {
	dl := &DistLock{locks: make(map[string]lockEntry)}
	fmt.Println("A lock:", dl.Acquire("sku:1", "tok-A", 100, 20))
	fmt.Println("B lock at t=105:", dl.Acquire("sku:1", "tok-B", 105, 20))
	fmt.Println("B lock after A expired:", dl.Acquire("sku:1", "tok-B", 125, 20))
	fmt.Println("A late release on B lock:", dl.Release("sku:1", "tok-A"))
}`,
      explain:[
       {at:'package main',to:'locks map[string]lockEntry',text:'保存令牌与过期时间戳。'},
       {at:'func (d *DistLock) Acquire(',to:'return true',text:'空闲或上一持有者已过期时方可加锁成功。'},
       {at:'func (d *DistLock) Release(',to:'return true',text:'必须校验持有者令牌完全吻合才允许删除释放。'},
       {at:'func main() {',to:'dl.Release("sku:1", "tok-A"))',text:'运行验证防误删效果。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 acquire 与 release 方法。',
       '在操场运行校验输出。',
      ],
      expect:'A lock: true\nB lock at t=105: false\nB lock after A expired: true\nA late release on B lock: false',
     },
     code:`import java.util.*;

public class Main {
    record Lock(String token, long expAt) {}
    static final Map<String, Lock> locks = new HashMap<>();

    static boolean acquire(String key, String token, long now, long ttl) {
        // TODO 1：空闲或过期方可加锁成功
        return false;
    }

    static boolean release(String key, String token) {
        // TODO 2：token 匹配才删除返回 true
        return false;
    }

    public static void main(String[] args) {
        System.out.println("A lock: " + acquire("sku:1", "tok-A", 100, 20));
        System.out.println("B lock at t=105: " + acquire("sku:1", "tok-B", 105, 20));
        System.out.println("B lock after A expired: " + acquire("sku:1", "tok-B", 125, 20));
        System.out.println("A late release on B lock: " + release("sku:1", "tok-A"));
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'return false;',text:'TODO 1：带租约的互斥加锁实现。'},
      {at:'static boolean release(',to:'return false;',text:'TODO 2：Lua 校验防误删逻辑。'},
      {at:'public static void main(',to:'release("sku:1", "tok-A"));',text:'验证过期与防误删结果。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    record Lock(String token, long expAt) {}
    static final Map<String, Lock> locks = new HashMap<>();

    static boolean acquire(String key, String token, long now, long ttl) {
        Lock cur = locks.get(key);
        if (cur != null && now < cur.expAt()) return false;
        locks.put(key, new Lock(token, now + ttl));
        return true;
    }

    static boolean release(String key, String token) {
        Lock cur = locks.get(key);
        if (cur == null || !cur.token().equals(token)) return false;
        locks.remove(key);
        return true;
    }

    public static void main(String[] args) {
        System.out.println("A lock: " + acquire("sku:1", "tok-A", 100, 20));
        System.out.println("B lock at t=105: " + acquire("sku:1", "tok-B", 105, 20));
        System.out.println("B lock after A expired: " + acquire("sku:1", "tok-B", 125, 20));
        System.out.println("A late release on B lock: " + release("sku:1", "tok-A"));
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'return true;',text:'未到期阻止抢占，已到期允许覆盖拿锁。'},
       {at:'static boolean release(',to:'return true;',text:'持有令牌匹配方可解锁，迟到请求安全拒绝。'},
       {at:'public static void main(',to:'release("sku:1", "tok-A"));',text:'运行验证。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 DistLock 的 acquire 与 release 方法。',
       '在操场运行校验输出。',
      ],
      expect:'A lock: True\nB lock at t=105: False\nB lock after A expired: True\nA late release on B lock: False',
     },
     code:`class DistLock:
    def __init__(self):
        self.locks = {}

    def acquire(self, key: str, token: str, now: int, ttl: int) -> bool:
        # TODO 1：空闲或过期可抢锁
        return False

    def release(self, key: str, token: str) -> bool:
        # TODO 2：验证 token 一致方可删除
        return False

dl = DistLock()
print("A lock:", dl.acquire("sku:1", "tok-A", 100, 20))
print("B lock at t=105:", dl.acquire("sku:1", "tok-B", 105, 20))
print("B lock after A expired:", dl.acquire("sku:1", "tok-B", 125, 20))
print("A late release on B lock:", dl.release("sku:1", "tok-A"))`,
     explain:[
      {at:'class DistLock:',to:'return False',text:'TODO 1：互斥抢锁。'},
      {at:'def release(',to:'return False',text:'TODO 2：校验令牌释放。'},
      {at:'dl = DistLock()',to:'print("A late release on B lock:", dl.release("sku:1", "tok-A"))',text:'运行验证经典防误删用例。'},
     ],
     solution:{
      code:`class DistLock:
    def __init__(self):
        self.locks = {}

    def acquire(self, key: str, token: str, now: int, ttl: int) -> bool:
        if key in self.locks and now < self.locks[key][1]:
            return False
        self.locks[key] = (token, now + ttl)
        return True

    def release(self, key: str, token: str) -> bool:
        cur = self.locks.get(key)
        if not cur or cur[0] != token:
            return False
        del self.locks[key]
        return True

dl = DistLock()
print("A lock:", dl.acquire("sku:1", "tok-A", 100, 20))
print("B lock at t=105:", dl.acquire("sku:1", "tok-B", 105, 20))
print("B lock after A expired:", dl.acquire("sku:1", "tok-B", 125, 20))
print("A late release on B lock:", dl.release("sku:1", "tok-A"))`,
      explain:[
       {at:'class DistLock:',to:'return True',text:'加锁记录 (token, 过期时刻)。'},
       {at:'def release(',to:'return True',text:'仅当当前持锁 token 匹配时释放。'},
       {at:'dl = DistLock()',to:'print("A late release on B lock:", dl.release("sku:1", "tok-A"))',text:'检验输出结果。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'rd-lock-lua-1',
   q:'用 Redis 加分布式锁时，为什么释放锁必须把“校验 token 相等并 DEL”放进一段 Lua 脚本里执行？',
   options:['Lua 语法运行比命令快一万倍','防止先 GET 再 DEL 间发生插队误删','普通 DEL 命令不能删除 String 类型','只有 Lua 才能连接从节点磁盘'],
   why:['关键不是执行快，而是防止两条网络命令之间被其他请求插队。','','DEL 可以直接删除任何类型的键。','Lua 脚本执行并不关心连接从节点磁盘。'],
   answer:1,
   explain:'如果分两条命令先 GET 判断通过、正要 DEL 时锁正好到期被别人抢占，后续 DEL 就会把别人的锁删掉；Lua 让这两步原子不可分割。',
   interview:'q-673bae355c0f16fd',
  },
  {
   id:'rd-lock-lua-2',
   q:'如果加锁时不写 SET key val NX PX 10000，而是分开先 SETNX 成功再单独调 EXPIRE 设置 10 秒过期，风险在于？',
   options:['两条命令之间进程崩溃会变成死锁','会导致所有未设过期的键被瞬间清空','客户端网卡驱动会马上蓝屏卸载','Redis 自动降级成无加密模式'],
   why:['','未设过期的键不会无故清空，反而是一直不释放占死这把锁。','网络请求逻辑错误不会直接卸掉网卡驱动。','和通信加密模式没有关系。'],
   answer:0,
   explain:'SETNX 完还没来得及发 EXPIRE 时进程崩溃或网络断开，那把永不过期的锁就把所有后续请求全堵死了。',
  },
  {
   id:'rd-lock-lua-3',
   type:'multi',
   q:'工业级 Redis 分布式锁（如 Redisson）通常具备哪些核心防御能力？（多选）',
   options:['原子加锁并携带客户端唯一令牌','看门狗定时任务自动给未完工续期','Lua 脚本原子校验令牌再删锁释放','把业务执行超时直接强杀掉主数据库'],
   why:['','','','锁客户端续期是为了避免任务未完成前锁到期被别人抢走，不会杀死主数据库。'],
   answers:[0,1,2],
   explain:'唯一 token、原子加锁/Lua 解锁与 WatchDog 自动续期共同撑起单实例分布式锁的工程可靠性。',
  },
  {
   id:'rd-lock-lua-4',
   type:'judge',
   q:'在常规主从异步复制架构的 Redis 集群下，即使主节点刚刚写入了锁并在 1ms 后突然断电宕机，也不会出现两个客户端同时持有同一把锁的问题。',
   answer:false,
   explain:'主节点还没把加锁指令异步同步到从节点就断电时，从节点被选成新主后没有这把锁的记录，另一个客户端就能再次抢锁成功。',
   interview:'q-c90bd2a4838c6555',
  },
  {
   id:'rd-lock-lua-5',
   type:'fill',
   q:'Redis 单机实现防锁过期误续抢的核心自动续命机制常被称为 ____（WatchDog）后台定时续期任务。',
   accepted:['看门狗','WatchDog','watchdog'],
   explain:'只要业务线程还活着没解锁，看门狗就定期重置锁过期时间；一旦节点宕机则停止续期，避免死锁。',
  },
  {
   id:'rd-lock-lua-6',
   q:'如果单条 Redis Lua 脚本内部误写了耗时几秒钟的百万次死循环，会对正在并发访问该 Redis 实例的所有其他请求造成什么影响？',
   options:['其他请求按核数自动切去备用 CPU','整个实例主线程被阻塞导致全站超时','Lua 脚本两毫秒内自动在沙盒跳过循环','只有同一个前缀的 Key 被排队等待'],
   why:['Redis 执行脚本与普通命令共处同一个单主线程上。','','Redis 不会自动跳过用户写出的耗时长循环（超出 lua-time-limit 也只允许用 SCRIPT KILL 在无写操作时人工介入）。','所有 Key 共享同一个主事件循环线程。'],
   answer:1,
   explain:'Lua 脚本独占主线程执行，所以一定要保持轻量短小（几行原子检查/修改即可），绝不在里面做大量循环遍历。',
  },
  {
   id:'rd-lock-lua-7',
   type:'short',
   q:'既然有分布式锁，为什么核心扣库存或转账业务在数据库 SQL 层依然要带上 WHERE stock >= qty 或版本号条件更新？',
   reference:'任何基于 TTL 的分布式锁在极端情况下（如客户端长时间 GC STW 停顿超过锁 TTL、或 Redis 主从异步复制切换丢锁）都可能发生短暂的双重持锁。数据库层面的 WHERE 条件更新或乐观锁版本 CAS 由事务 ACID 与行锁兜底，能确保哪怕锁失灵也绝不超卖扣负。',
   points:['极端 GC 停顿或主从切换仍可能丢锁','分布式锁只负责降低并发冲突减少打库','数据库条件 UPDATE / 版本号提供最终 ACID 正确性兜底'],
   explain:'锁保“尽量互斥高效率”，数据库约束与 CAS 保“绝对正确性”。',
  },
  {
   id:'rd-lock-lua-8',
   type:'code',
   q:'请编写“带租约与 Fencing Token（单调递增版本号）校验”的资源写入守卫 WriteWithToken：资源保存当前 seenToken，仅当传入 token >= seenToken 时才接受更新 seenToken=token 并写入新值，否则拒绝迟到旧锁写入。',
   code:`// TODO: 用递增 Fencing Token 防住锁过期后的迟到写入`,
   reference:`func WriteWithToken(state *int64, seenToken *int64, val int64, token int64) bool {
	if token < *seenToken {
		return false
	}
	*seenToken = token
	*state = val
	return true
}`,
   references:{
    go:`func WriteWithToken(state *int64, seenToken *int64, val int64, token int64) bool {
	if token < *seenToken {
		return false
	}
	*seenToken = token
	*state = val
	return true
}`,
    java:`boolean writeWithToken(long[] stateAndSeen, long val, long token) {
    if (token < stateAndSeen[1]) return false;
    stateAndSeen[1] = token;
    stateAndSeen[0] = val;
    return true;
}`,
    python:`def write_with_token(box: dict, val: int, token: int) -> bool:
    if token < box["seen_token"]:
        return False
    box["seen_token"] = token
    box["val"] = val
    return True`,
   },
   points:['拒绝版本号低于当前已见令牌的迟到请求','合法递增令牌先更新水位线 seenToken 再落数据','堵住 GC 暂停锁过期引发的脑裂覆盖漏洞'],
   explain:'Fencing Token（栅栏令牌）是分布式系统教材解决锁过期脑裂写入的经典思想。',
  },
 ],
};

export const rdPersistEvict:AiLevel={
 id:'rd-persist-evict',
 title:'持久化（RDB / AOF）、过期删除与内存淘汰',
 summary:'bgsave COW、AOF 重写、惰性/定期删除组合与 LRU/LFU 淘汰策略',
 lessons:[
  {
   title:'RDB 快照 vs AOF 日志与 Redis 混合持久化',
   body:'内存断电会清零，Redis 靠两种机制实现重启恢复：\n一、RDB 快照：隔一段时间把内存数据拍个紧凑的二进制快照（`bgsave` 会 fork 子进程，利用操作系统的写时复制 Copy-on-Write，父进程照常接请求，只有被修改的页才复制一份）。恢复极快，但两次快照之间宕机会丢几分钟数据；\n二、AOF 追加写日志：把每条写命令追加写到文件末尾。刷盘可选 `appendfsync everysec`（每秒 fsync 一次，吞吐高且最多只丢 1 秒）；\n三、混合持久化（Redis 4.0+）：AOF 重写时先写一份当前状态的小巧 RDB 头，再追加增量 AOF 命令——兼顾 RDB 重启快和 AOF 丢数据极少的优点。',
  },
  {
   title:'过期策略与 8 种内存淘汰策略（Eviction）',
   body:'一、键过期了怎么清理？Redis 采用“**惰性删除 + 定期随机抽检删除**”组合：访问时发现过期立刻删（对 CPU 友好但可能残留没人访问的死键）；每隔 100ms 随机抽取少量带过期的键检查并删除（防死键一直占内存，且单次检查严格限时防卡死主线程）；\n二、当内存达到上限 `maxmemory` 还继续写入新数据时，触发淘汰策略：工程最常用 **`allkeys-lru`**（所有键按最近最少用近似淘汰）或 **`allkeys-lfu`**（优先保留真正高频热键，不被偶发扫描一两次的冷数据挤掉热点）。',
   code:`# 常见生产推荐配置（redis.conf 核心几行）
appendonly yes
appendfsync everysec
aof-use-rdb-preamble yes
maxmemory 4gb
maxmemory-policy allkeys-lfu`,
   explain:[
    {at:'appendonly yes',to:'appendfsync everysec',text:'开启 AOF 并设每秒后台刷盘，在性能与最多丢 1 秒间取得最佳平衡。'},
    {at:'aof-use-rdb-preamble yes',text:'开启 RDB+AOF 混合持久化，重启恢复速度比纯 AOF 快数倍。'},
    {at:'maxmemory 4gb',to:'maxmemory-policy allkeys-lfu',text:'明确上限并使用全键 LFU 频次淘汰，避免只读一次的冷扫描冲刷掉高频热缓存。'},
   ],
  },
  {
   title:'自己动手写：一个基于频次+衰减的 LFU 淘汰器核心',
   body:'按你选的语言补全 LFUCache：写入与读取都增加访问频次；当容量已满需要插入新键时，淘汰访问频次最低（频次相同淘汰最久未用的那个）键。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 LFUCache 的 Get 与 Put（维护 freq 与最近更新顺序 seq），满容时淘汰 freq 最小且 seq 最小的键。',
       '在操场运行校验偶发扫描 c=3 不会把高频热点 a 挤掉（相比纯 LRU 淘汰了较冷的 b/c）。',
      ],
      expect:'get(a)=1 get(b)=2 get(c)=-1 get(d)=4',
     },
     code:`package main

import "fmt"

type lfuItem struct {
	val, freq, seq int
}

type LFUCache struct {
	cap   int
	seq   int
	items map[string]*lfuItem
}

func (c *LFUCache) Get(k string) int {
	// TODO 1：存在则 c.seq++、freq++、更新 seq 返回 val；不存在返回 -1
	return -1
}

func (c *LFUCache) Put(k string, v int) {
	// TODO 2：已存在更新 val/freq/seq；否则满容时遍历找出 freq 最小（平局 seq 最小）键删除，再写入新项 freq=1
}

func main() {
	c := &LFUCache{cap: 3, items: map[string]*lfuItem{}}
	c.Put("a", 1)
	c.Get("a")
	c.Get("a")
	c.Put("b", 2)
	c.Get("b")
	c.Put("c", 3)
	c.Put("d", 4)
	fmt.Printf("get(a)=%d get(b)=%d get(c)=%d get(d)=%d\\n", c.Get("a"), c.Get("b"), c.Get("c"), c.Get("d"))
}`,
     explain:[
      {at:'package main',to:'items map[string]*lfuItem',text:'记录值、访问频次 freq 和上次操作序号 seq。'},
      {at:'func (c *LFUCache) Get(',to:'return -1',text:'TODO 1：命中即增加热度频次。'},
      {at:'func (c *LFUCache) Put(',to:'}',text:'TODO 2：超容时按最小 freq → 最小 seq 淘汰最冷键。'},
      {at:'func main() {',to:'c.Get("d"))',text:'验证高频 a(freq=3) 与中频 b(freq=2) 被保留，偶发写入一次的 c(freq=1) 被淘汰。'},
     ],
     solution:{
      code:`package main

import "fmt"

type lfuItem struct {
	val, freq, seq int
}

type LFUCache struct {
	cap   int
	seq   int
	items map[string]*lfuItem
}

func (c *LFUCache) Get(k string) int {
	it, ok := c.items[k]
	if !ok {
		return -1
	}
	c.seq++
	it.freq++
	it.seq = c.seq
	return it.val
}

func (c *LFUCache) Put(k string, v int) {
	c.seq++
	if it, ok := c.items[k]; ok {
		it.val = v
		it.freq++
		it.seq = c.seq
		return
	}
	if len(c.items) >= c.cap {
		var victim string
		for key, it := range c.items {
			if victim == "" || it.freq < c.items[victim].freq || (it.freq == c.items[victim].freq && it.seq < c.items[victim].seq) {
				victim = key
			}
		}
		delete(c.items, victim)
	}
	c.items[k] = &lfuItem{val: v, freq: 1, seq: c.seq}
}

func main() {
	c := &LFUCache{cap: 3, items: map[string]*lfuItem{}}
	c.Put("a", 1)
	c.Get("a")
	c.Get("a")
	c.Put("b", 2)
	c.Get("b")
	c.Put("c", 3)
	c.Put("d", 4)
	fmt.Printf("get(a)=%d get(b)=%d get(c)=%d get(d)=%d\\n", c.Get("a"), c.Get("b"), c.Get("c"), c.Get("d"))
}`,
      explain:[
       {at:'package main',to:'items map[string]*lfuItem',text:'缓存条目保存频率和序号。'},
       {at:'func (c *LFUCache) Get(',to:'return it.val',text:'读取命中提升该键的热度。'},
       {at:'func (c *LFUCache) Put(',to:'c.items[k] = &lfuItem{val: v, freq: 1, seq: c.seq}',text:'淘汰频次最低（平局最久未用）键以保住真正的高频热点。'},
       {at:'func main() {',to:'c.Get("d"))',text:'运行验证 c 被淘汰。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 LFU 的 get/put 与频次最低淘汰。',
       '在操场运行校验输出。',
      ],
      expect:'a=1 b=2 c=-1 d=4',
     },
     code:`import java.util.*;

public class Main {
    static int seq = 0, cap = 3;
    static final Map<String, int[]> items = new HashMap<>(); // [val, freq, seq]

    static int get(String k) {
        // TODO 1：命中增加 freq 与 seq 并返回 val，否则 -1
        return -1;
    }

    static void put(String k, int v) {
        // TODO 2：满容时淘汰 freq 最小（同 freq 按 seq 最小）条目再插入
    }

    public static void main(String[] args) {
        put("a", 1); get("a"); get("a");
        put("b", 2); get("b");
        put("c", 3); put("d", 4);
        System.out.println("a=" + get("a") + " b=" + get("b") + " c=" + get("c") + " d=" + get("d"));
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'return -1;',text:'TODO 1：维护频次提升逻辑。'},
      {at:'static void put(',to:'}',text:'TODO 2：实现最不常使用淘汰规则。'},
      {at:'public static void main(',to:'get("d"));',text:'验证频次最低的 c 被淘汰。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static int seq = 0, cap = 3;
    static final Map<String, int[]> items = new HashMap<>(); // [val, freq, seq]

    static int get(String k) {
        int[] it = items.get(k);
        if (it == null) return -1;
        it[1]++;
        it[2] = ++seq;
        return it[0];
    }

    static void put(String k, int v) {
        if (items.containsKey(k)) {
            int[] it = items.get(k);
            it[0] = v; it[1]++; it[2] = ++seq;
            return;
        }
        if (items.size() >= cap) {
            String victim = null;
            for (var e : items.entrySet()) {
                if (victim == null || e.getValue()[1] < items.get(victim)[1]
                    || (e.getValue()[1] == items.get(victim)[1] && e.getValue()[2] < items.get(victim)[2])) {
                    victim = e.getKey();
                }
            }
            items.remove(victim);
        }
        items.put(k, new int[]{v, 1, ++seq});
    }

    public static void main(String[] args) {
        put("a", 1); get("a"); get("a");
        put("b", 2); get("b");
        put("c", 3); put("d", 4);
        System.out.println("a=" + get("a") + " b=" + get("b") + " c=" + get("c") + " d=" + get("d"));
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'return it[0];',text:'每次命中加频次。'},
       {at:'static void put(',to:'items.put(k, new int[]{v, 1, ++seq});',text:'满容时挑 freq 最小者逐出。'},
       {at:'public static void main(',to:'get("d"));',text:'运行验证。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 LFU 的 get 与 put。',
       '在操场运行校验输出。',
      ],
      expect:'a= 1 b= 2 c= -1 d= 4',
     },
     code:`class LFU:
    def __init__(self, cap: int):
        self.cap, self.seq, self.items = cap, 0, {}

    def get(self, k: str) -> int:
        # TODO 1：命中增加 freq 与 seq，未命中返回 -1
        return -1

    def put(self, k: str, v: int):
        # TODO 2：满容时淘汰 (freq, seq) 最小的项，写入新值 freq=1
        pass

c = LFU(3)
c.put("a", 1); c.get("a"); c.get("a")
c.put("b", 2); c.get("b")
c.put("c", 3); c.put("d", 4)
print("a=", c.get("a"), "b=", c.get("b"), "c=", c.get("c"), "d=", c.get("d"))`,
     explain:[
      {at:'class LFU:',to:'return -1',text:'TODO 1：实现频次增长读取。'},
      {at:'def put(',to:'pass',text:'TODO 2：实现最冷键淘汰。'},
      {at:'c = LFU(3)',to:'print("a=",',text:'运行检验输出。'},
     ],
     solution:{
      code:`class LFU:
    def __init__(self, cap: int):
        self.cap, self.seq, self.items = cap, 0, {}

    def get(self, k: str) -> int:
        if k not in self.items:
            return -1
        self.seq += 1
        val, freq, _ = self.items[k]
        self.items[k] = [val, freq + 1, self.seq]
        return val

    def put(self, k: str, v: int):
        self.seq += 1
        if k in self.items:
            self.items[k][0] = v
            self.items[k][1] += 1
            self.items[k][2] = self.seq
            return
        if len(self.items) >= self.cap:
            victim = min(self.items, key=lambda key: (self.items[key][1], self.items[key][2]))
            del self.items[victim]
        self.items[k] = [v, 1, self.seq]

c = LFU(3)
c.put("a", 1); c.get("a"); c.get("a")
c.put("b", 2); c.get("b")
c.put("c", 3); c.put("d", 4)
print("a=", c.get("a"), "b=", c.get("b"), "c=", c.get("c"), "d=", c.get("d"))`,
      explain:[
       {at:'class LFU:',to:'return val',text:'命中递增频次与序标。'},
       {at:'def put(',to:'self.items[k] = [v, 1, self.seq]',text:'超容按 (freq, seq) 最小值淘汰最不常用键。'},
       {at:'c = LFU(3)',to:'print("a=",',text:'验证输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'rd-persist-evict-1',
   q:'Redis 的 bgsave 在生成 RDB 磁盘快照期间，主线程还能正常处理外部用户的修改请求吗，底层靠什么机制保证快照不花屏？',
   options:['靠停服等待快照写完','靠 OS fork 写时复制 COW','靠每次写入把全库锁死半小时','靠临时改走纯本地浏览器存储'],
   why:['那是阻塞式 SAVE，生产 bgsave 不会堵停读写。','','bgsave 只在 fork 瞬间微秒停顿，写全量文件期间父进程不会锁死全库。','与客户端本地存储没有关系。'],
   answer:1,
   explain:'bgsave fork 出子进程与父进程共享物理内存页，只有被主线程修改的那一页才会触发 COW 复制副本，保证快照数据定格在一个完整时刻。',
   interview:'q-93e8dfebc307c185',
  },
  {
   id:'rd-persist-evict-2',
   q:'当业务频繁做全量历史冷数据扫描（大量键各自仅查一次）时，为了不把真正天天都在查的高频热点误淘汰掉，maxmemory-policy 选哪种更稳妥？',
   options:['noeviction 拒绝写入新键','allkeys-lru 最近最少使用','allkeys-lfu 最不经常使用','volatile-random 随机乱删'],
   why:['noeviction 直接拒绝所有新写请求导致报错。','普通 LRU 会被刚扫过一遍的新冷数据占掉“最新”位置从而误删真热点。','','随机淘汰极易误杀核心高频热点。'],
   answer:2,
   explain:'LFU 按累计访问频次（配合时间衰减）淘汰最冷键，偶发扫描的 1 次键热度极低会被最先淘汰，保护高频热点。',
   interview:'q-117d2cac6f786ddb',
  },
  {
   id:'rd-persist-evict-3',
   type:'multi',
   q:'Redis 处理已设置 TTL 的过期数据时，联合采用的两类主动与被动策略是？（多选）',
   options:['读取触发时的惰性检查删除','定时任务随机抽检删除过期键','每毫秒全量扫描全部千万级键','直接丢弃一切带过期的只读键'],
   why:['','','每毫秒全量遍历几千万键会彻底堵死主线程。','带过期的键在到期前必须保留正常读取能力。'],
   answers:[0,1],
   explain:'惰性删除节省正常时段 CPU，定期随机限额抽检则防止从未被再访问过的死键长年泄漏占用内存。',
  },
  {
   id:'rd-persist-evict-4',
   type:'judge',
   q:'在 AOF 日志模式下配成 appendfsync everysec，即便机房突然整机断电，也保证能够 100% 恢复到断电前最后一条指令、一个字节都不会丢。',
   answer:false,
   explain:'everysec 是每秒由后台线程异步执行一次 fsync 落盘，极端突发整机掉电最多可能丢失最近约 1 秒尚未刷盘的数据。',
  },
  {
   id:'rd-persist-evict-5',
   type:'fill',
   q:'Redis 4.0 之后引入的 AOF 重写优化把当前内存打包成 ____ 格式写在文件前半段，后半段再拼增量命令，大幅加速了重启加载过程。',
   accepted:['RDB','rdb'],
   explain:'RDB 二进制头 + 增量 AOF 命令的混合持久化，兼顾重启加载快与极少丢数据。',
  },
  {
   id:'rd-persist-evict-6',
   q:'如果一台 16GB 内存的机器跑着占用了 12GB 的单实例 Redis，触发 bgsave 时父进程突然遭遇大量写操作，最危险的系统隐患是？',
   options:['COW 复制翻倍触发物理 OOM','CPU 自动降频成十年前频率','IPv4 地址自动被内核回收掉','Redis 版本自动回滚成老版本'],
   why:['','CPU 频率不会因写时复制强制降频。','和网卡 IP 分配没有关系。','运行过程不会自动篡改软件安装包版本。'],
   answer:0,
   explain:'如果 bgsave 期间写入修改了几乎所有页，写时复制会把内存使用量推高到近 2 倍（24GB > 16GB），瞬间触发内核 OOM Killer 杀进程！所以物理机或容器至少要预留充足余量。',
  },
  {
   id:'rd-persist-evict-7',
   type:'short',
   q:'为什么 Redis 官方不设计一个后台线程每秒去精确扫完所有过期 Key，而是“惰性删除 + 随机抽检”？',
   reference:'如果在有几千万个过期 Key 的实例上做精确全量定时扫描或维护精准时间堆，对主线程 CPU 消耗与锁争用巨大；改为定期随机抽样（例如每次抽 20 个、过期比例超 25% 继续抽且总耗时上限 25ms）配合读时惰性清理，能用微小的可控 CPU 开销平衡好内存释放与响应低延迟。',
   points:['全量精确遍历 CPU 代价过高易卡主线程','随机抽检设定执行时长上限防卡顿','惰性清理兜底热点与高频访问键'],
   explain:'这是工程上“控制尾延迟高于完美清理”的典型取舍。',
  },
  {
   id:'rd-persist-evict-8',
   type:'code',
   q:'请编写“定期随机过期抽样”模拟函数 PurgeBatch：传入键列表、过期时间 map 与当前时间戳，按最多检查 batchSize 个键的上限清理已过期键；返回本轮删除掉的过期键数量。',
   code:`// TODO: 限时限额抽样清理过期键`,
   reference:`func PurgeBatch(keys []string, exp map[string]int64, now int64, batchSize int) int {
	deleted := 0
	limit := len(keys)
	if batchSize < limit {
		limit = batchSize
	}
	for i := 0; i < limit; i++ {
		k := keys[i]
		if t, ok := exp[k]; ok && t > 0 && now >= t {
			delete(exp, k)
			deleted++
		}
	}
	return deleted
}`,
   references:{
    go:`func PurgeBatch(keys []string, exp map[string]int64, now int64, batchSize int) int {
	deleted := 0
	limit := len(keys)
	if batchSize < limit {
		limit = batchSize
	}
	for i := 0; i < limit; i++ {
		k := keys[i]
		if t, ok := exp[k]; ok && t > 0 && now >= t {
			delete(exp, k)
			deleted++
		}
	}
	return deleted
}`,
    java:`int purgeBatch(List<String> keys, Map<String, Long> exp, long now, int batchSize) {
    int deleted = 0, limit = Math.min(keys.size(), batchSize);
    for (int i = 0; i < limit; i++) {
        String k = keys.get(i);
        Long t = exp.get(k);
        if (t != null && t > 0 && now >= t) {
            exp.remove(k);
            deleted++;
        }
    }
    return deleted;
}`,
    python:`def purge_batch(keys: list[str], exp: dict[str, int], now: int, batch_size: int) -> int:
    deleted = 0
    for k in keys[:batch_size]:
        t = exp.get(k, 0)
        if t > 0 and now >= t:
            del exp[k]
            deleted += 1
    return deleted`,
   },
   points:['受限于单轮抽检上限 batchSize 防阻塞','准确判定 t > 0 且已到期','删除并返回真实清理计数'],
   explain:'每次固定只查可控数量样本，是避免后台清理任务变成长尾毛刺的核心方法。',
  },
 ],
};
