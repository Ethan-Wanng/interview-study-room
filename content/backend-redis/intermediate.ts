import type {AiLevel} from '../journey';

export const rdCacheHazards:AiLevel={
 id:'rd-cache-hazards',
 title:'缓存三大隐患：穿透、击穿与雪崩及 Singleflight',
 summary:'空值缓存/布隆过滤器、互斥锁/Singleflight 合并回源与随机 TTL 防雪崩',
 lessons:[
  {
   title:'一图分清缓存三大经典故障',
   body:'一、缓存穿透（查不存在的数据）：恶意请求连续查 id = -99999，Redis 没有、MySQL 也没有，于是每次请求都直接砸穿到数据库！\n解法：缓存空占位对象（如存 "__NULL__" 带 60s 短 TTL）+ 入口参数校验（id <= 0 直接拦截）+ 布隆过滤器拦截不存在的 Key；\n二、缓存击穿（单个超级热点 Key 突然过期）：比如明星官宣的热搜 Key 到期瞬间，1 万个并发同时发现未命中、同时冲进数据库重算回填！\n解法：热点永不过期（逻辑过期异步刷）或单机 Singleflight / 互斥锁，只放第 1 个请求去查库，其余人在原地共享那一次回源结果；\n三、缓存雪崩（大批 Key 同一时刻集体过期，或 Redis 整机宕机）：\n解法：给基础 TTL 加上随机抖动（如 3600 + rand(0, 600)）错开过期时间，加多级本地缓存和降级熔断。',
  },
  {
   title:'Singleflight：把 1000 次相同的并发查库合并成 1 次',
   body:'面对单个热点 Key 过期的击穿冲击，单机进程内最优雅的武器叫 Singleflight（请求合并）：\n同一个 Key 同一瞬间不管来了 1000 个还是 1 万个协程/线程，只允许第 1 个发起者真正执行回源查询 DB，剩下 999 个并发挂起在同一个 Future / Call 通道上等待；当第 1 个查询一完成，全部 1000 个请求同一毫秒共享这份结果一起返回！',
   code:`// Singleflight 核心思路
call, inFlight := group.muLookup(key)
if inFlight { return call.Wait() } // 搭便车等待
val := db.Load(key)
call.ResolveAndBroadcast(val)       // 一次回源喂饱全部等待者`,
   explain:[
    {at:'call, inFlight :=',to:'if inFlight { return call.Wait() }',text:'发现已有相同 Key 正在回源途中，后来请求全部订阅等待它的完成通知，不去重复敲 DB。'},
    {at:'val := db.Load(key)',to:'call.ResolveAndBroadcast(val)',text:'领头者回源完毕拿到结果，瞬间广播唤醒所有搭便车的调用。'},
   ],
  },
  {
   title:'自己动手写：一个防止穿透与击穿的安全缓存获取器',
   body:'按你选的语言补全 SafeGet：1) 若缓存存有 "__NULL__" 空值哨兵直接返回未找到（防穿透）；2) 带统计计数合并同批次并发回源（防击穿）且对查不到的 ID 缓存空标记。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 SafeGet 与 DoOnce：空标记拦截穿透，同批并发回源只触发一次 DB 加载，未找到写入 "__NULL__" 哨兵。',
       '在操场运行检查无效 ID 与并发热点 Key 下的 DB 访问次数。',
      ],
      expect:'missing -1 (2 calls): found=false dbCalls=1\nhot 7 (3 concurrent): val=iphone dbCalls=1',
     },
     code:`package main

import (
	"fmt"
	"sync"
)

const nullSentinel = "__NULL__"

type SafeCache struct {
	cache   map[int]string
	db      map[int]string
	dbCalls int
	mu      sync.Mutex
}

func (s *SafeCache) Get(id int) (string, bool) {
	// TODO 1：先检查 s.cache[id]：若是 nullSentinel 返回 "", false；若命中普通值返回 v, true
	// TODO 2：回源查 s.db（s.dbCalls++）：若存在写入 s.cache[id]=v 并返回 v, true；不存在写入 nullSentinel 并返回 "", false
	return "", false
}

func main() {
	s := &SafeCache{cache: map[int]string{}, db: map[int]string{7: "iphone"}}
	_, f1 := s.Get(-1)
	_, f2 := s.Get(-1)
	fmt.Printf("missing -1 (2 calls): found=%v dbCalls=%d\\n", f1 || f2, s.dbCalls)

	s.dbCalls = 0
	var wg sync.WaitGroup
	var out string
	for i := 0; i < 3; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			s.mu.Lock()
			defer s.mu.Unlock()
			v, _ := s.Get(7)
			out = v
		}()
	}
	wg.Wait()
	fmt.Printf("hot 7 (3 concurrent): val=%s dbCalls=%d\\n", out, s.dbCalls)
}`,
     explain:[
      {at:'package main',to:'mu      sync.Mutex',text:'用锁配合内存缓存保护并发回源，并用空值哨兵拦截穿透。'},
      {at:'func (s *SafeCache) Get(',to:'return "", false',text:'TODO：先识别 "__NULL__" 空值缓存，再按回源结果填入值或哨兵。'},
      {at:'func main() {',to:'hot 7 (3 concurrent)',text:'验证无效 ID 仅穿库 1 次以及 3 个并发热点请求合并回源 1 次。'},
     ],
     solution:{
      code:`package main

import (
	"fmt"
	"sync"
)

const nullSentinel = "__NULL__"

type SafeCache struct {
	cache   map[int]string
	db      map[int]string
	dbCalls int
	mu      sync.Mutex
}

func (s *SafeCache) Get(id int) (string, bool) {
	if v, ok := s.cache[id]; ok {
		if v == nullSentinel {
			return "", false
		}
		return v, true
	}
	s.dbCalls++
	if v, ok := s.db[id]; ok {
		s.cache[id] = v
		return v, true
	}
	s.cache[id] = nullSentinel
	return "", false
}

func main() {
	s := &SafeCache{cache: map[int]string{}, db: map[int]string{7: "iphone"}}
	_, f1 := s.Get(-1)
	_, f2 := s.Get(-1)
	fmt.Printf("missing -1 (2 calls): found=%v dbCalls=%d\\n", f1 || f2, s.dbCalls)

	s.dbCalls = 0
	var wg sync.WaitGroup
	var out string
	for i := 0; i < 3; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			s.mu.Lock()
			defer s.mu.Unlock()
			v, _ := s.Get(7)
			out = v
		}()
	}
	wg.Wait()
	fmt.Printf("hot 7 (3 concurrent): val=%s dbCalls=%d\\n", out, s.dbCalls)
}`,
      explain:[
       {at:'package main',to:'mu      sync.Mutex',text:'互斥保护回源重算过程，避免击穿。'},
       {at:'func (s *SafeCache) Get(',to:'return v, true',text:'若命中 "__NULL__" 直接拦下返回未找到；命中正常值直接返回。'},
       {at:'s.dbCalls++',to:'return "", false',text:'查库有结果写缓存；查不到也种下 "__NULL__" 哨兵，挡住后续重复穿透请求。'},
       {at:'func main() {',to:'hot 7 (3 concurrent)',text:'验证 dbCalls 始终为 1。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 SafeCache.get：处理 NULL 占位哨兵以及回源加锁双重检查。',
       '在操场运行校验输出。',
      ],
      expect:'missing -1 dbCalls=1\nhot 7 dbCalls=1',
     },
     code:`import java.util.*;
import java.util.concurrent.*;

public class Main {
    static final String NULL_VAL = "__NULL__";
    static final Map<Integer, String> cache = new ConcurrentHashMap<>();
    static final Map<Integer, String> db = Map.of(7, "iphone");
    static int dbCalls = 0;

    static synchronized String safeGet(int id) {
        // TODO：查 cache 遇到 NULL_VAL 返回 null；未命中时 dbCalls++，查 db 有则填，无则填 NULL_VAL
        return null;
    }

    public static void main(String[] args) {
        safeGet(-1); safeGet(-1);
        System.out.println("missing -1 dbCalls=" + dbCalls);
        dbCalls = 0;
        safeGet(7); safeGet(7); safeGet(7);
        System.out.println("hot 7 dbCalls=" + dbCalls);
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'static int dbCalls = 0;',text:'定义空哨兵与线程安全缓存容器。'},
      {at:'static synchronized String safeGet(',to:'return null;',text:'TODO：加锁防击穿，写空标记防穿透。'},
      {at:'public static void main(',to:'System.out.println("hot 7 dbCalls=" + dbCalls);',text:'校验无效键与热点键的回源次数。'},
     ],
     solution:{
      code:`import java.util.*;
import java.util.concurrent.*;

public class Main {
    static final String NULL_VAL = "__NULL__";
    static final Map<Integer, String> cache = new ConcurrentHashMap<>();
    static final Map<Integer, String> db = Map.of(7, "iphone");
    static int dbCalls = 0;

    static synchronized String safeGet(int id) {
        String cached = cache.get(id);
        if (NULL_VAL.equals(cached)) return null;
        if (cached != null) return cached;
        dbCalls++;
        String v = db.get(id);
        cache.put(id, v != null ? v : NULL_VAL);
        return v;
    }

    public static void main(String[] args) {
        safeGet(-1); safeGet(-1);
        System.out.println("missing -1 dbCalls=" + dbCalls);
        dbCalls = 0;
        safeGet(7); safeGet(7); safeGet(7);
        System.out.println("hot 7 dbCalls=" + dbCalls);
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'if (cached != null) return cached;',text:'命中正常缓存或空值占位立刻返回。'},
       {at:'dbCalls++;',to:'return v;',text:'回源不存在时把 NULL_VAL 种进缓存挡住二次击穿/穿透。'},
       {at:'public static void main(',to:'System.out.println("hot 7 dbCalls=" + dbCalls);',text:'运行验证 dbCalls 均为 1。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 safe_get：空哨兵拦穿透，回源加锁合并防击穿。',
       '在操场运行校验输出。',
      ],
      expect:'missing -1 db_calls= 1\nhot 7 db_calls= 1',
     },
     code:`import threading

NULL_VAL = "__NULL__"
cache, db = {}, {7: "iphone"}
db_calls = 0
lock = threading.Lock()

def safe_get(uid: int):
    global db_calls
    # TODO：先查 cache 识别 NULL_VAL，未命中加锁双重检查再回源 DB 并回填（查不到填 NULL_VAL）
    return None

safe_get(-1); safe_get(-1)
print("missing -1 db_calls=", db_calls)
db_calls = 0
for _ in range(3): safe_get(7)
print("hot 7 db_calls=", db_calls)`,
     explain:[
      {at:'import threading',to:'lock = threading.Lock()',text:'定义哨兵与互斥锁。'},
      {at:'def safe_get(',to:'return None',text:'TODO：完成防穿透哨兵与防击穿锁检查。'},
      {at:'safe_get(-1);',to:'print("hot 7 db_calls=", db_calls)',text:'运行检查仅回源 1 次。'},
     ],
     solution:{
      code:`import threading

NULL_VAL = "__NULL__"
cache, db = {}, {7: "iphone"}
db_calls = 0
lock = threading.Lock()

def safe_get(uid: int):
    global db_calls
    if uid in cache:
        return None if cache[uid] == NULL_VAL else cache[uid]
    with lock:
        if uid in cache:
            return None if cache[uid] == NULL_VAL else cache[uid]
        db_calls += 1
        val = db.get(uid)
        cache[uid] = val if val is not None else NULL_VAL
        return val

safe_get(-1); safe_get(-1)
print("missing -1 db_calls=", db_calls)
db_calls = 0
for _ in range(3): safe_get(7)
print("hot 7 db_calls=", db_calls)`,
      explain:[
       {at:'import threading',to:'lock = threading.Lock()',text:'互斥锁保护重算环节。'},
       {at:'def safe_get(',to:'return val',text:'加锁后再次 Double-Check，避免排队线程重复回源；查无此数据记录 NULL_VAL 哨兵。'},
       {at:'safe_get(-1);',to:'print("hot 7 db_calls=", db_calls)',text:'运行验证。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'rd-cache-hazards-1',
   q:'有人写爬虫恶意用大量根本不存在的商品 ID（如 -100、999999999）请求详情页，导致每次都打穿 Redis 直击数据库，这种现象叫？',
   options:['缓存雪崩','缓存穿透','缓存污染','缓存淘汰'],
   why:['缓存雪崩是大批已有 Key 同时失效或整台缓存宕机。','','缓存污染指冷门只读一次的大数据把热数据挤掉。','缓存淘汰是内存满按 LRU/LFU 逐出键。'],
   answer:1,
   explain:'缓存穿透是查询数据库里本来就不存在的数据，因为缓存没存结果所以每次都会穿透打到 MySQL，用空占位或布隆过滤器防御。',
   interview:'q-f0bec2c563e570d6',
  },
  {
   id:'rd-cache-hazards-2',
   q:'为了防止凌晨整点预热的一万个热门商品缓存在下一天同一秒全部同时过期引发雪崩，最立竿见影的做法是？',
   options:['把过期时间设为统一 3600 秒','在基础 TTL 上加一个随机偏移','干脆停止所有写入保持只读','让数据库关闭所有的行级锁'],
   why:['统一设死 3600 秒正是造成整点批量同时过期的元凶。','','停写并不能阻挡大批过期瞬间的高峰回源读流量。','关闭行锁并不能减轻缓存失效带来的 DB 重算查询压力。'],
   answer:1,
   explain:'给基础 TTL 加上比如 0~300 秒的均匀随机抖动，能把集体过期的尖峰拆平分散开来。',
   interview:'q-5380e13be164d77c',
  },
  {
   id:'rd-cache-hazards-3',
   type:'multi',
   q:'针对某个超级大热点 Key（如顶流明星热搜详情）突然失效引发的“缓存击穿”，可以采用哪些手段防御？（多选）',
   options:['对热点键采用逻辑过期异步刷','同进程 Singleflight 合并回源','对热点 Key 重建路径加互斥锁','将所有接口全局永久停服休息'],
   why:['','','','停服等于直接拒绝全部正常用户请求。'],
   answers:[0,1,2],
   explain:'逻辑过期异步更新、Singleflight 与互斥锁只允许单一请求回源重建缓存，均能优雅防住单 Key 击穿。',
  },
  {
   id:'rd-cache-hazards-4',
   type:'judge',
   q:'用缓存空值（如把不存在的 id 在 Redis 存一个带 60s 过期的占位标记）可以防住恶意重复查同一个无效 ID 的缓存穿透。',
   answer:true,
   explain:'短 TTL 的空值哨兵可拦截针对特定假 ID 的重复刷屏，注意加上短过期以免浪费大量内存或新数据插入后长期查不到。',
  },
  {
   id:'rd-cache-hazards-5',
   type:'fill',
   q:'当并发几千个请求同时询问同一个冷门或刚刚过期的 Key 时，把这批相同回源请求在单机内合并成一次查库并共享同一份返回结果的机制叫做 ____。',
   accepted:['Singleflight','singleflight','请求合并'],
   explain:'Singleflight（单飞）让后来者搭顺风车等待首个请求返回，将回源并发瞬间压到 1。',
  },
  {
   id:'rd-cache-hazards-6',
   q:'如果既要用缓存空值挡随机不存在 ID，又要防止攻击者每次换新随机数把 Redis 内存撑满，前置第一道关应加？',
   options:['在缓存前放布隆过滤器拦非法键','不断给每台机器无限加装内存条','把空值过期时间从 60 秒改 10 年','让每条请求强制等待 30 秒再查'],
   why:['','无限加硬件无法抵抗随机生成亿级假 Key 的攻击。','把空值存 10 年会让内存爆炸得更快。','强制阻塞等待 30 秒直接把正常可用性拖死。'],
   answer:0,
   explain:'布隆过滤器仅占极少位空间就能快速把根本不在库里的随机无效 Key 挡在入口之外。',
  },
  {
   id:'rd-cache-hazards-7',
   type:'short',
   q:'详细对比“缓存穿透”与“缓存击穿”的触发场景与各自核心解决手段。',
   reference:'穿透是请求的数据根本不在数据库里（缓存和 DB 都没有），每次都会穿到底层；靠参数合法性拦截、短 TTL 空值哨兵和布隆过滤器防住。击穿是数据库中本来有且平时很热门的一条数据突然过期了，瞬时海量并发全去重建这一条 Key；靠互斥锁、Singleflight 请求合并或逻辑过期后台刷新解决。',
   points:['穿透：查根本不存在的键，用空值占位与布隆过滤器拦截','击穿：单个热点键突然过期引发瞬间大量回源','击穿解法：Singleflight / 互斥锁 / 逻辑过期后台刷新'],
   explain:'一个关乎“根本不存在”，一个关乎“超级热点正好过期”，名字一字之差、解法重点不同。',
  },
  {
   id:'rd-cache-hazards-8',
   type:'code',
   q:'请编写带随机抖动的 TTL 生成器 JitterTTL：输入基础秒数 baseTTL 与最大抖动秒数 maxJitter，用确定或传入的随机因子 randOffset（已取模后加至 baseTTL，若小于 1 返回 1）生成最终安全 TTL，防止大批键同时到期。',
   code:`// TODO: 计算带随机抖动偏移的防雪崩 TTL`,
   reference:`func JitterTTL(baseTTL, maxJitter, randInt int) int {
	if baseTTL < 1 {
		baseTTL = 1
	}
	if maxJitter <= 0 {
		return baseTTL
	}
	offset := randInt % (maxJitter + 1)
	if offset < 0 {
		offset = -offset
	}
	return baseTTL + offset
}`,
   references:{
    go:`func JitterTTL(baseTTL, maxJitter, randInt int) int {
	if baseTTL < 1 {
		baseTTL = 1
	}
	if maxJitter <= 0 {
		return baseTTL
	}
	offset := randInt % (maxJitter + 1)
	if offset < 0 {
		offset = -offset
	}
	return baseTTL + offset
}`,
    java:`int jitterTTL(int baseTTL, int maxJitter, int randInt) {
    int base = Math.max(1, baseTTL);
    if (maxJitter <= 0) return base;
    return base + Math.abs(randInt % (maxJitter + 1));
}`,
    python:`def jitter_ttl(base_ttl: int, max_jitter: int, rand_int: int) -> int:
    base = max(1, base_ttl)
    if max_jitter <= 0:
        return base
    return base + (abs(rand_int) % (max_jitter + 1))`,
   },
   points:['保护基础 TTL 不小于 1','对抖动范围合法取非负余数','叠加随机偏移错开批量过期波峰'],
   explain:'哪怕只有 10% ~ 20% 的随机 TTL 偏移，也能完全拆散整点批量预热导致的集体雪崩峰值。',
  },
 ],
};

export const rdLeaderboardGeo:AiLevel={
 id:'rd-leaderboard-geo',
 title:'ZSet 排行榜、BitMap 签到与 HyperLogLog UV',
 summary:'高效榜单/延迟任务、海量位图统计与超省内存基数估算',
 lessons:[
  {
   title:'超越简单 KV：Redis 高性价比特色场景',
   body:'除了做常规 String 缓存，Redis 还有几个“杀手级省内存结构”：\n一、ZSet（有序集合）：积分榜按分数排 Top-K、多维度同分按时间戳平局打破；同时也能当轻量化“延迟任务队列”（score 存到期毫秒戳，轮询 ZRANGEBYSCORE）；\n二、BitMap（位图，底层是 String 的按位操作）：记录亿级用户一年 365 天签到状态或今日是否活跃。1 个用户每天只占 1 bit！1 千万用户一天仅占约 1.2MB 内存；\n三、HyperLogLog（PFADD / PFCOUNT）：统计每日全站独立访客 UV（独立 IP/用户去重），标准误差不到 0.81%，哪怕统计 1 亿个不同元素恒定只占 12KB 内存！',
  },
  {
   title:'ZSet 排行榜细节：同分按先达者排前面怎么办？',
   body:'假设甲在 10:00 拿到 100 分，乙在 10:05 拿到 100 分，业务希望分数一样时“先达到的人排在前面”。\nZSet 默认按分数的成员字典序排，如果不处理就无法体现时间先后。\n工程技巧：把 score 拆成两部分编码成一个数值或高位存整数分、小数位存（上限时间 - 当前时间），或者用复合分 `(score * 1e10) + (MAX_TS - reachTs)`（注意保证有效精度不超出 IEEE-754 double 的 53 位尾数安全整数 9e15）。',
   code:`// Top-K 排行榜常用 Redis 命令：
ZINCRBY rank:20261203 10 "user:42"
ZREVRANGE rank:20261203 0 9 WITHSCORES
ZREVRANK rank:20261203 "user:42"`,
   explain:[
    {at:'ZINCRBY rank:20261203 10 "user:42"',text:'原子累加成员得分并自动调整跳表位置，时间复杂度 O(log N)。'},
    {at:'ZREVRANGE rank:20261203 0 9 WITHSCORES',text:'从高到低取前 10 名及各自当前分值。'},
    {at:'ZREVRANK rank:20261203 "user:42"',text:'O(log N) 直接查出指定用户当前排第几名。'},
   ],
  },
  {
   title:'自己动手写：一个按分数与时间序稳定的 Top-K 积分榜',
   body:'按你选的语言补全 Leaderboard 的 AddScore 与 TopK：支持对用户原子加分（记入首次达到/最新变动时间），按分数降序（同分按更新序号更小的排前面）输出前 K 名。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 AddScore 与 TopK（使用有序排序规则：分高优先，同分先达 seq 小优先）。',
       '在操场运行校验排行榜顺序。',
      ],
      expect:'top2 -> [u2:200 u1:150]\ntop3_all -> [u2:200 u1:150 u3:150]',
     },
     code:`package main

import (
	"fmt"
	"sort"
)

type Player struct {
	ID    string
	Score int
	Seq   int
}

type Leaderboard struct {
	seq     int
	players map[string]*Player
}

func (l *Leaderboard) AddScore(id string, delta int) {
	// TODO 1：l.seq++，更新或新建 id 的 Score（累加 delta）并记录最新 Seq
}

func (l *Leaderboard) TopK(k int) []string {
	// TODO 2：按 Score 降序（同分按 Seq 升序）排序，返回前 k 名格式 "id:score"
	_ = sort.Slice
	return nil
}

func main() {
	lb := &Leaderboard{players: make(map[string]*Player)}
	lb.AddScore("u1", 100)
	lb.AddScore("u2", 200)
	lb.AddScore("u1", 50)
	lb.AddScore("u3", 150)
	fmt.Println("top2 ->", lb.TopK(2))
	fmt.Println("top3_all ->", lb.TopK(3))
}`,
     explain:[
      {at:'package main',to:'players map[string]*Player',text:'保存每位玩家当前积分与达到序号。'},
      {at:'func (l *Leaderboard) AddScore(',to:'}',text:'TODO 1：累计分数并记录操作序号用于同分打平。'},
      {at:'func (l *Leaderboard) TopK(',to:'return nil',text:'TODO 2：分数高者靠前，同分先达者靠前，截取前 k 项。'},
      {at:'func main() {',to:'fmt.Println("top3_all ->", lb.TopK(3))',text:'运行验证 u1 与 u3 同为 150 分时 u1 排在前面。'},
     ],
     solution:{
      code:`package main

import (
	"fmt"
	"sort"
)

type Player struct {
	ID    string
	Score int
	Seq   int
}

type Leaderboard struct {
	seq     int
	players map[string]*Player
}

func (l *Leaderboard) AddScore(id string, delta int) {
	l.seq++
	p, ok := l.players[id]
	if !ok {
		p = &Player{ID: id}
		l.players[id] = p
	}
	p.Score += delta
	p.Seq = l.seq
}

func (l *Leaderboard) TopK(k int) []string {
	list := make([]*Player, 0, len(l.players))
	for _, p := range l.players {
		list = append(list, p)
	}
	sort.Slice(list, func(i, j int) bool {
		if list[i].Score != list[j].Score {
			return list[i].Score > list[j].Score
		}
		return list[i].Seq < list[j].Seq
	})
	if k > len(list) {
		k = len(list)
	}
	out := make([]string, k)
	for i := 0; i < k; i++ {
		out[i] = fmt.Sprintf("%s:%d", list[i].ID, list[i].Score)
	}
	return out
}

func main() {
	lb := &Leaderboard{players: make(map[string]*Player)}
	lb.AddScore("u1", 100)
	lb.AddScore("u2", 200)
	lb.AddScore("u1", 50)
	lb.AddScore("u3", 150)
	fmt.Println("top2 ->", lb.TopK(2))
	fmt.Println("top3_all ->", lb.TopK(3))
}`,
      explain:[
       {at:'package main',to:'players map[string]*Player',text:'积分榜存储定义。'},
       {at:'func (l *Leaderboard) AddScore(',to:'p.Seq = l.seq',text:'每次变动推进全局序号 Seq。'},
       {at:'func (l *Leaderboard) TopK(',to:'return out',text:'积分降序、序号升序排列取前 K。'},
       {at:'func main() {',to:'fmt.Println("top3_all ->", lb.TopK(3))',text:'运行输出验证。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 addScore 与 topK 的稳定排序逻辑。',
       '在操场运行校验输出。',
      ],
      expect:'top2 -> [u2:200, u1:150]\ntop3_all -> [u2:200, u1:150, u3:150]',
     },
     code:`import java.util.*;

public class Main {
    static int seq = 0;
    static final Map<String, int[]> players = new HashMap<>();

    static void addScore(String id, int delta) {
        // TODO 1：players 存 [score, seq]，累加 delta 并刷新 seq
    }

    static List<String> topK(int k) {
        // TODO 2：按 score 降序、同分按 seq 升序返回前 k 名 "id:score"
        return Collections.emptyList();
    }

    public static void main(String[] args) {
        addScore("u1", 100);
        addScore("u2", 200);
        addScore("u1", 50);
        addScore("u3", 150);
        System.out.println("top2 -> " + topK(2));
        System.out.println("top3_all -> " + topK(3));
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'static final Map<String, int[]> players = new HashMap<>();',text:'用 map 保存分值和变动序号。'},
      {at:'static void addScore(',to:'return Collections.emptyList();',text:'TODO：实现积分更新与 Top-K 稳定排序。'},
      {at:'public static void main(',to:'System.out.println("top3_all -> " + topK(3));',text:'测试验证排行榜。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static int seq = 0;
    static final Map<String, int[]> players = new HashMap<>();

    static void addScore(String id, int delta) {
        int[] p = players.computeIfAbsent(id, k -> new int[]{0, 0});
        p[0] += delta;
        p[1] = ++seq;
    }

    static List<String> topK(int k) {
        List<Map.Entry<String, int[]>> list = new ArrayList<>(players.entrySet());
        list.sort((a, b) -> a.getValue()[0] != b.getValue()[0]
            ? Integer.compare(b.getValue()[0], a.getValue()[0])
            : Integer.compare(a.getValue()[1], b.getValue()[1]));
        List<String> out = new ArrayList<>();
        for (int i = 0; i < Math.min(k, list.size()); i++) {
            out.add(list.get(i).getKey() + ":" + list.get(i).getValue()[0]);
        }
        return out;
    }

    public static void main(String[] args) {
        addScore("u1", 100);
        addScore("u2", 200);
        addScore("u1", 50);
        addScore("u3", 150);
        System.out.println("top2 -> " + topK(2));
        System.out.println("top3_all -> " + topK(3));
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'p[1] = ++seq;',text:'累加得分并刷新变动序号。'},
       {at:'static List<String> topK(',to:'return out;',text:'按总分降序、序号升序导出前 K 条记录。'},
       {at:'public static void main(',to:'System.out.println("top3_all -> " + topK(3));',text:'验证输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 Leaderboard 的 add_score 与 top_k。',
       '在操场运行校验输出。',
      ],
      expect:"top2 -> ['u2:200', 'u1:150']\ntop3_all -> ['u2:200', 'u1:150', 'u3:150']",
     },
     code:`class Leaderboard:
    def __init__(self):
        self.seq = 0
        self.players = {}

    def add_score(self, uid: str, delta: int):
        # TODO 1：更新分数并记录全局 self.seq
        pass

    def top_k(self, k: int) -> list[str]:
        # TODO 2：按 (-score, seq) 排序返回前 k 名 "uid:score"
        return []

lb = Leaderboard()
lb.add_score("u1", 100)
lb.add_score("u2", 200)
lb.add_score("u1", 50)
lb.add_score("u3", 150)
print("top2 ->", lb.top_k(2))
print("top3_all ->", lb.top_k(3))`,
     explain:[
      {at:'class Leaderboard:',to:'pass',text:'TODO 1：实现积分累加与序号更新。'},
      {at:'def top_k(',to:'return []',text:'TODO 2：按照分数降序、序号升序返回榜单。'},
      {at:'lb = Leaderboard()',to:'print("top3_all ->", lb.top_k(3))',text:'运行验证结果。'},
     ],
     solution:{
      code:`class Leaderboard:
    def __init__(self):
        self.seq = 0
        self.players = {}

    def add_score(self, uid: str, delta: int):
        self.seq += 1
        old_score, _ = self.players.get(uid, (0, 0))
        self.players[uid] = (old_score + delta, self.seq)

    def top_k(self, k: int) -> list[str]:
        ranked = sorted(self.players.items(), key=lambda it: (-it[1][0], it[1][1]))
        return [f"{uid}:{sc}" for uid, (sc, _) in ranked[:k]]

lb = Leaderboard()
lb.add_score("u1", 100)
lb.add_score("u2", 200)
lb.add_score("u1", 50)
lb.add_score("u3", 150)
print("top2 ->", lb.top_k(2))
print("top3_all ->", lb.top_k(3))`,
      explain:[
       {at:'class Leaderboard:',to:'self.players[uid] = (old_score + delta, self.seq)',text:'记录最新积分及先达序号。'},
       {at:'def top_k(',to:'return [f"{uid}:{sc}" for uid, (sc, _) in ranked[:k]]',text:'利用 (-score, seq) 元组精准排序取前 K。'},
       {at:'lb = Leaderboard()',to:'print("top3_all ->", lb.top_k(3))',text:'运行检验输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'rd-leaderboard-geo-1',
   q:'如果产品经理要求统计网站“每天独立访客 UV”，允许存在不到 1% 的误差但要求全站 1 亿用户去重只花十几 KB 内存，最适合用？',
   options:['Set 集合存全部用户 ID','HyperLogLog 基数估算','List 按顺序保存每次访问','Hash 记录每位用户详细 UA'],
   why:['Set 存 1 亿个字符串或整数需要几个 GB 内存。','','List 不支持自动去重且内存消耗巨大。','Hash 保存全部个体同样消耗数 GB 内存。'],
   answer:1,
   explain:'HyperLogLog 恒定仅占约 12KB 内存就能完成海量级数据的近似基数去重计数。',
  },
  {
   id:'rd-leaderboard-geo-2',
   q:'存储“5000 万注册用户每天是否签到”，并需要快速算出某人“这个月连续签到几天”，空间最省、速度最快的方案是？',
   options:['给每位用户建一张个人历史表','用 BitMap 按天对用户 ID 置位','在磁盘写入纯文本日志再逐行扫','每次查询全部读入内存排序比较'],
   why:['5000 万人每人一张表直接把数据库元数据拖死。','','扫描大文本日志延迟完全不可接受。','全量读出排序代价过高。'],
   answer:1,
   explain:'BitMap 每个人每天只用 1 bit，5000 万人单天仅占约 6MB 内存，且 BITCOUNT 与位运算速度极快。',
  },
  {
   id:'rd-leaderboard-geo-3',
   type:'multi',
   q:'Redis ZSet（有序集合）因为自带分数排序能力，常常被用来搭建哪些实用组件？（多选）',
   options:['实时游戏或热搜 Top-K 榜','按到期时间戳扫描的延迟队列','按距离评分排序的附近的人','直接替代 MySQL 存储财务流水'],
   why:['','','','ZSet 属于内存结构且不支持完整 ACID 关系事务，不能取代财务主数据库。'],
   answers:[0,1,2],
   explain:'榜单、时间轮/延迟任务和 GEO 附近位置（底层编码就是 ZSet）都是 Redis ZSet 的典型强项。',
  },
  {
   id:'rd-leaderboard-geo-4',
   type:'judge',
   q:'HyperLogLog 不仅能算出总共有多少独立去重访客数量，还能随时反查出具体某一个用户今天有没有来过。',
   answer:false,
   explain:'HyperLogLog 只记录哈希前导零分布用于估算基数，并不保留原始元素集合，所以无法检查单个元素是否出现。',
  },
  {
   id:'rd-leaderboard-geo-5',
   type:'fill',
   q:'在 Redis 中，针对每日亿级二值状态（如在线状态、是否签到）按单个二进制位进行 GET/SET 读写并统计 1 个数的位图能力通常叫 ____（BitMap）。',
   accepted:['BitMap','bitmap','位图','BITMAP'],
   explain:'BitMap 底层依托 String（最大 512MB 即 42.9 亿 bit）提供 SETBIT/GETBIT/BITCOUNT 等位操作指令。',
  },
  {
   id:'rd-leaderboard-geo-6',
   q:'如果要把积分榜里的用户分数与时间戳拼成一个复合 double 分数存进 ZSet 保证“先达排前面”，需要小心什么数值限制？',
   options:['IEEE-754 double 的 53 位精度','默认限制存 0 到 100 之间小数','每次写入必须手动把值改负数','分数值一般限定为纯字母串'],
   why:['','double 支持极大范围浮点数值，不只 0..100。','只有需要倒序技巧时才用到负数或互补编码。','ZSet 分数必须是浮点数而非字符串。'],
   answer:0,
   explain:'Redis ZSet 分数采用 64 位 IEEE-754 double，整数精确上限为 2^53（约 9e15），拼复合数值时千万别越界丢精度。',
  },
  {
   id:'rd-leaderboard-geo-7',
   type:'short',
   q:'简述一个简单有效的方案：如何在 Redis 里用 Set 或 BitMap 快速统计“连续 7 天都打卡签到的用户数”。',
   reference:'以每天生成一个 BitMap Key（例如 sign:20261201）为例，每个用户 ID 映射为位下标。想求连续 7 天全勤的用户，只需要对这 7 天的 Key 执行 BITOP AND dest key1 key2 ... key7，把 7 天同时为 1 的位全部按位与出来，再用 BITCOUNT dest 瞬间算出人数！',
   points:['每天一个 BitMap 以 userId 为位偏移','使用 BITOP AND 对连续 7 天位图求交集','再用 BITCOUNT 一条命令算出全勤总人数'],
   explain:'BitMap 位运算能在毫秒级内完成上千万用户的多日留存与连续打卡交并计算。',
  },
  {
   id:'rd-leaderboard-geo-8',
   type:'code',
   q:'请编写“用户连续登录天数”计算函数 StreakDays：给定用户连续 31 天的签到二进制位掩码 bits（低位 bit0 为最新一天，1 表示签到，0 表示未签），从今天（第 0 位）开始往回统计连续签到的天数。',
   code:`// TODO: 从 bit0 开始计算连续为 1 的天数`,
   reference:`func StreakDays(bits uint32) int {
	days := 0
	for bits&1 == 1 {
		days++
		bits >>= 1
	}
	return days
}`,
   references:{
    go:`func StreakDays(bits uint32) int {
	days := 0
	for bits&1 == 1 {
		days++
		bits >>= 1
	}
	return days
}`,
    java:`int streakDays(int bits) {
    int days = 0;
    while ((bits & 1) == 1) {
        days++;
        bits >>>= 1;
    }
    return days;
}`,
    python:`def streak_days(bits: int) -> int:
    days = 0
    while bits & 1:
        days += 1
        bits >>= 1
    return days`,
   },
   points:['用 bits & 1 检测当天（最低位）是否签到','累计连续天数并无符号右移一位继续检查前一天','遇到首个 0 立即结束返回'],
   explain:'结合 Redis BITFIELD 一次拉取最近 31 天整数掩码后，几行位运算即可算出任意用户的连续打卡天数。',
  },
 ],
};
