import type {AiLevel} from '../journey';

export const rdSetupTypes:AiLevel={
 id:'rd-setup-types',
 title:'Redis 起步与五大核心数据结构',
 summary:'Docker 跑起 Redis、单线程原子模型与 String/Hash/List/Set/ZSet 实战',
 lessons:[
  {
   title:'为什么数据库前面还要加一层 Redis？',
   body:'MySQL 数据主要躺在磁盘 B+ 树里，单机扛几千 QPS 就已经开始吃力；而 Redis 把全量数据放在纯内存里，用单线程事件循环 + IO 多路复用处理命令，单机就能扛下 10 万+ QPS，单次读写耗时不到 1 毫秒。\n工程里最常用的场景有三类：\n一、缓存加速：热点商品详情、用户配置直接走内存返回；\n二、共享状态：分布式限流计数、分布式锁、登录 Session、一次性 Nonce；\n三、特色结构算力：排行榜（ZSet）、共同关注/抽奖（Set）、异步短列表（List）。',
  },
  {
   title:'本地一分钟用 Docker 跑起 Redis 并操作五大类型',
   body:'入门阶段先记住这五个核心数据结构和典型业务映射：\nString：计数器 INCR（点赞/库存）、分布式锁 SET NX EX、序列化 JSON；\nHash：购物车、用户资料部分字段修改（HSET / HINCRBY）；\nList：时间线最新动态列表（LPUSH + LTRIM）、简单阻塞队列（BRPOP）；\nSet：共同好友交集（SINTER）、抽奖去重（SADD / SPOP）；\nZSet：按积分/时间排序的排行榜（ZADD / ZREVRANGE）、延迟队列。',
   code:`# Docker 启动本地 Redis 并交互试玩
docker run -d --name isr-redis -p 6379:6379 redis:7-alpine
docker exec -it isr-redis redis-cli
SET user:42:name "Alice" EX 60
HSET cart:42 sku101 2
ZADD rank:daily 180 "u42" 240 "u99"`,
   explain:[
    {at:'docker run -d --name isr-redis',text:'一键拉起 Redis 7 容器并映射本机 6379 端口。'},
    {at:'docker exec -it isr-redis redis-cli',text:'进入命令行客户端直接执行 Redis 命令。'},
    {at:'SET user:42:name "Alice" EX 60',text:'String 类型写入并顺带设置 60 秒过期时间（避免忘记设 TTL 导致内存涨爆）。'},
    {at:'HSET cart:42 sku101 2',text:'Hash 适合存对象属性，改单个商品数量不用反序列化整坨 JSON。'},
    {at:'ZADD rank:daily 180 "u42" 240 "u99"',text:'ZSet 为每个成员绑定一个 double 分数，自动维持升序索引。'},
   ],
  },
  {
   title:'Redis 为什么快？单线程真的不怕多核浪费吗？',
   body:'Redis 处理网络命令读写主逻辑是“单线程”的，但仍然快得惊人：\n一、纯内存操作：纳秒到微秒级，瓶颈往往不在 CPU 而在网络 IO；\n二、零锁竞争与上下文切换：单线程天然原子执行每条指令（如 INCR 不会并发写乱）；\n三、IO 多路复用（epoll）：一条线程同时盯住成千上万个客户端连接，哪个就绪处理哪个（Redis 6.0 后把耗时的网络包读取/解析拆分给 IO 线程池，但命令执行核心依然保持单线程）。',
  },
  {
   title:'自己动手写：一个带 TTL 过期的轻量内存 KV 存储核心',
   body:'按你选的语言补全 MiniKV 的 SetWithTTL 与 Get：写入值及绝对过期时间戳；读取时若当前时间 >= expiresAt 则懒删除并返回不存在（类似 Redis 的惰性过期）。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 MiniKV.Set 与 Get 的 TTL 过期检查与惰性删除。',
       '在操场运行校验过期前后取值差异。',
      ],
      expect:'t=105 -> Alice true\nt=160 ->  false',
     },
     code:`package main

import "fmt"

type item struct {
	val       string
	expiresAt int64
}

type MiniKV struct {
	data map[string]item
}

func (kv *MiniKV) Set(k, v string, now, ttl int64) {
	// TODO 1：把值与过期时间戳 now + ttl 存进 kv.data[k]（ttl <= 0 表示永不过期 0）
}

func (kv *MiniKV) Get(k string, now int64) (string, bool) {
	// TODO 2：存在时若 expiresAt > 0 && now >= expiresAt 删除并 return "", false；否则返回 val, true
	return "", false
}

func main() {
	kv := &MiniKV{data: make(map[string]item)}
	kv.Set("u42", "Alice", 100, 50)
	v1, ok1 := kv.Get("u42", 105)
	fmt.Println("t=105 ->", v1, ok1)
	v2, ok2 := kv.Get("u42", 160)
	fmt.Println("t=160 ->", v2, ok2)
}`,
     explain:[
      {at:'package main',to:'data map[string]item',text:'定义带过期时间的内存存储结构。'},
      {at:'func (kv *MiniKV) Set(',to:'// TODO 1',text:'TODO 1：写入数据并记录到期绝对时间戳。'},
      {at:'func (kv *MiniKV) Get(',to:'fmt.Println("t=160 ->", v2, ok2)',text:'TODO 2：模拟 Redis 读取时的惰性过期清理逻辑，并在 main 中验证 TTL 到期行为。'},
     ],
     solution:{
      code:`package main

import "fmt"

type item struct {
	val       string
	expiresAt int64
}

type MiniKV struct {
	data map[string]item
}

func (kv *MiniKV) Set(k, v string, now, ttl int64) {
	exp := int64(0)
	if ttl > 0 {
		exp = now + ttl
	}
	kv.data[k] = item{val: v, expiresAt: exp}
}

func (kv *MiniKV) Get(k string, now int64) (string, bool) {
	it, ok := kv.data[k]
	if !ok {
		return "", false
	}
	if it.expiresAt > 0 && now >= it.expiresAt {
		delete(kv.data, k)
		return "", false
	}
	return it.val, true
}

func main() {
	kv := &MiniKV{data: make(map[string]item)}
	kv.Set("u42", "Alice", 100, 50)
	v1, ok1 := kv.Get("u42", 105)
	fmt.Println("t=105 ->", v1, ok1)
	v2, ok2 := kv.Get("u42", 160)
	fmt.Println("t=160 ->", v2, ok2)
}`,
      explain:[
       {at:'package main',to:'data map[string]item',text:'存储结构。'},
       {at:'func (kv *MiniKV) Set(',to:'kv.data[k] = item{val: v, expiresAt: exp}',text:'计算绝对过期时刻。'},
       {at:'func (kv *MiniKV) Get(',to:'return it.val, true',text:'读命中发现过期立刻 delete 并视作不存在。'},
       {at:'func main() {',to:'fmt.Println("t=160 ->", v2, ok2)',text:'验证输出。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 MiniKV 的 put/get 与惰性过期判断。',
       '在操场运行校验输出。',
      ],
      expect:'t=105 -> Alice\nt=160 -> null',
     },
     code:`import java.util.*;

public class Main {
    record Entry(String val, long expAt) {}
    static final Map<String, Entry> store = new HashMap<>();

    static void set(String k, String v, long now, long ttl) {
        // TODO 1：写入 store，ttl > 0 记 now + ttl，否则记 0
    }

    static String get(String k, long now) {
        // TODO 2：命中时若 expAt > 0 && now >= expAt 从 store 移除并返回 null
        return null;
    }

    public static void main(String[] args) {
        set("u42", "Alice", 100, 50);
        System.out.println("t=105 -> " + get("u42", 105));
        System.out.println("t=160 -> " + get("u42", 160));
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'static final Map<String, Entry> store = new HashMap<>();',text:'声明内存字典保存值和过期时刻。'},
      {at:'static void set(',to:'return null;',text:'TODO：实现写入 TTL 与读取惰性过期。'},
      {at:'public static void main(',to:'System.out.println("t=160 -> " + get("u42", 160));',text:'测试过期前后结果。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    record Entry(String val, long expAt) {}
    static final Map<String, Entry> store = new HashMap<>();

    static void set(String k, String v, long now, long ttl) {
        store.put(k, new Entry(v, ttl > 0 ? now + ttl : 0));
    }

    static String get(String k, long now) {
        Entry e = store.get(k);
        if (e == null) return null;
        if (e.expAt() > 0 && now >= e.expAt()) {
            store.remove(k);
            return null;
        }
        return e.val();
    }

    public static void main(String[] args) {
        set("u42", "Alice", 100, 50);
        System.out.println("t=105 -> " + get("u42", 105));
        System.out.println("t=160 -> " + get("u42", 160));
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'store.put(k, new Entry(v, ttl > 0 ? now + ttl : 0));',text:'存绝对过期时间戳。'},
       {at:'static String get(',to:'return e.val();',text:'惰性过期：读到已到期键值立即移除并返回 null。'},
       {at:'public static void main(',to:'System.out.println("t=160 -> " + get("u42", 160));',text:'运行验证。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 MiniKV 的 set/get 过期逻辑。',
       '在操场运行校验输出。',
      ],
      expect:'t=105 -> Alice\nt=160 -> None',
     },
     code:`class MiniKV:
    def __init__(self):
        self.data = {}

    def set(self, k: str, v: str, now: int, ttl: int):
        # TODO 1：存 (v, now + ttl if ttl > 0 else 0)
        pass

    def get(self, k: str, now: int):
        # TODO 2：检查是否过期，过期则删除返回 None
        return None

kv = MiniKV()
kv.set("u42", "Alice", 100, 50)
print("t=105 ->", kv.get("u42", 105))
print("t=160 ->", kv.get("u42", 160))`,
     explain:[
      {at:'class MiniKV:',to:'pass',text:'TODO 1：记录绝对过期时刻。'},
      {at:'def get(',to:'return None',text:'TODO 2：惰性检查过期并删键。'},
      {at:'kv = MiniKV()',to:'print("t=160 ->", kv.get("u42", 160))',text:'运行检查到期行为。'},
     ],
     solution:{
      code:`class MiniKV:
    def __init__(self):
        self.data = {}

    def set(self, k: str, v: str, now: int, ttl: int):
        self.data[k] = (v, now + ttl if ttl > 0 else 0)

    def get(self, k: str, now: int):
        entry = self.data.get(k)
        if not entry:
            return None
        val, exp = entry
        if exp > 0 and now >= exp:
            del self.data[k]
            return None
        return val

kv = MiniKV()
kv.set("u42", "Alice", 100, 50)
print("t=105 ->", kv.get("u42", 105))
print("t=160 ->", kv.get("u42", 160))`,
      explain:[
       {at:'class MiniKV:',to:'self.data[k] = (v, now + ttl if ttl > 0 else 0)',text:'存储值与绝对过期时间。'},
       {at:'def get(',to:'return val',text:'读取时如超期删除旧键返回 None。'},
       {at:'kv = MiniKV()',to:'print("t=160 ->", kv.get("u42", 160))',text:'运行输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'rd-setup-types-1',
   q:'需要保存一个包含 30 万用户的排行榜，支持实时加分并快速取前 10 名，最适合选用 Redis 哪种数据结构？',
   options:['String 拼长 JSON','List 双向列表','ZSet 有序集合','Hash 普通字典'],
   why:['String 没法直接对内部元素做范围排序，每次修改要反序列化整份 JSON。','List 按插入顺序排列，按分数排序效率低。','','Hash 适合存对象属性，本身不支持按值大小排序。'],
   answer:2,
   explain:'ZSet 为每个成员维护分数（score），底层按分值排序，O(log N) 更新积分、O(log N + K) 拿 Top-K。',
   interview:'q-5f578456bdbb0143',
  },
  {
   id:'rd-setup-types-2',
   q:'相比把整个用户对象序列化成 String 存在 Redis 里，只改用户积分字段时改用 Hash（HSET）的优势在于？',
   options:['允许单改局部字段省带宽','不需要设置过期时间','底层直接落盘不占内存','自动创建 MySQL 外键约束'],
   why:['','Redis String 和 Hash 都按键整体设 TTL。','Redis 是内存数据库，不管 String 还是 Hash 都主要存在内存中。','Redis 没有关系型数据库的外键概念。'],
   answer:0,
   explain:'Hash 可以直接 HSET / HINCRBY 修改单个字段，避免读取整个大对象再序列化写回。',
  },
  {
   id:'rd-setup-types-3',
   type:'multi',
   q:'Redis 处理主命令读写虽是单线程模型，却依然具备极高吞吐量，原因包括哪些？（多选）',
   options:['全内存操作微秒级响应','单线程免除锁竞争开销','epoll 多路复用管万级连接','只用单核就能跑满磁盘 IO'],
   why:['','','','Redis 吞吐快的核心是不等待慢速磁盘、全内存处理 + 多路复用网络模型。'],
   answers:[0,1,2],
   explain:'纯内存、无锁执行与 IO 多路复用是 Redis 单线程高性能的三大基石。',
   interview:'q-69f69b18e3ca037a',
  },
  {
   id:'rd-setup-types-4',
   type:'judge',
   q:'对 Redis 执行一个 O(N) 的 KEYS * 命令遍历一千万个键，在执行期间其他客户端的所有正常读写请求都会被卡住等待。',
   answer:true,
   explain:'Redis 命令执行在主线程上串行处理，任何 O(N) 阻塞命令都会拖死整台实例，生产环境严禁用 KEYS *，应改用 SCAN 分批扫描。',
   interview:'q-baae548966245f03',
  },
  {
   id:'rd-setup-types-5',
   type:'fill',
   q:'在生产 Redis 里想按模式增量遍历键又不阻塞主线程，应该用 ____ 命令替代危险的 KEYS 命令。',
   accepted:['SCAN','scan'],
   explain:'SCAN 基于游标分批返回少量键，把大扫描拆成多次微小开销，不堵死主线程。',
  },
  {
   id:'rd-setup-types-6',
   q:'需要判断两百万次抽奖中两个账号的“共同关注好友列表”，最省事高效的 Redis 命令来自哪种类型？',
   options:['Set 集合交集 SINTER','List 遍历查找 LINDEX','String 字符串截取','Stream 消息队列广播'],
   why:['','List 没有内建高效集合交集计算。','String 不能原生对多名好友做集合运算。','Stream 用于流式消费消息，不适合用户关系求交集。'],
   answer:0,
   explain:'Redis Set 原生支持 SINTER / SUNION / SDIFF，非常适合标签、关注、去重和共同好友场景。',
  },
  {
   id:'rd-setup-types-7',
   type:'short',
   q:'为什么说“往 Redis 写缓存时尽量带上过期时间（EX / TTL）”是一个非常重要的生产习惯？',
   reference:'内存成本比磁盘昂贵得多且总量有限。不设 TTL 的业务键如果随着用户量增长只增不减，总有一天会把物理内存撑满，触发 maxmemory 淘汰策略误杀真正重要的热点数据甚至导致写入报错。设置 TTL 能让冷数据自然代谢释放空间。',
   points:['物理内存有限且成本高','防止无用冷键永久占满内存','避免触发淘汰误删关键活跃缓存'],
   explain:'为所有非永久状态型缓存加上合理 TTL（并加上轻微随机偏移）是运维安全红线。',
  },
  {
   id:'rd-setup-types-8',
   type:'code',
   q:'请编写“带 TTL 限制的原子计数器”逻辑：模拟实现 IncrWithLimit(store, key, limit, ttl)，若当前计数已达上限 limit 则返回 false 不递增；否则自增 1，若是首次创建顺带设置过期时间戳并返回 true。',
   code:`// TODO: 限流计数检查与自增`,
   reference:`func IncrWithLimit(cnt map[string]int, exp map[string]int64, key string, limit int, now, ttl int64) bool {
	if e, ok := exp[key]; ok && now >= e {
		delete(cnt, key)
		delete(exp, key)
	}
	if cnt[key] >= limit {
		return false
	}
	cnt[key]++
	if cnt[key] == 1 {
		exp[key] = now + ttl
	}
	return true
}`,
   references:{
    go:`func IncrWithLimit(cnt map[string]int, exp map[string]int64, key string, limit int, now, ttl int64) bool {
	if e, ok := exp[key]; ok && now >= e {
		delete(cnt, key)
		delete(exp, key)
	}
	if cnt[key] >= limit {
		return false
	}
	cnt[key]++
	if cnt[key] == 1 {
		exp[key] = now + ttl
	}
	return true
}`,
    java:`boolean incrWithLimit(Map<String, Integer> cnt, Map<String, Long> exp, String key, int limit, long now, long ttl) {
    if (exp.containsKey(key) && now >= exp.get(key)) {
        cnt.remove(key);
        exp.remove(key);
    }
    int cur = cnt.getOrDefault(key, 0);
    if (cur >= limit) return false;
    cnt.put(key, cur + 1);
    if (cur == 0) exp.put(key, now + ttl);
    return true;
}`,
    python:`def incr_with_limit(cnt: dict[str, int], exp: dict[str, int], key: str, limit: int, now: int, ttl: int) -> bool:
    if key in exp and now >= exp[key]:
        cnt.pop(key, None)
        exp.pop(key, None)
    if cnt.get(key, 0) >= limit:
        return False
    cnt[key] = cnt.get(key, 0) + 1
    if cnt[key] == 1:
        exp[key] = now + ttl
    return True`,
   },
   points:['过期窗口到期时自动重置计数器','超过 limit 拦截返回 false','首次新建窗口才绑定过期时间防止窗口无限顺延'],
   explain:'只有在首次从 0 变成 1 时设过期时间，才能保证固定时间窗口如期重置而不是每次请求都续命。',
  },
 ],
};

export const rdCacheAside:AiLevel={
 id:'rd-cache-aside',
 title:'业务代码接入 Redis 与 Cache-Aside 一致性',
 summary:'连接池、Cache-Aside 先更新库再删缓存的原因及延迟双删/订阅补偿',
 lessons:[
  {
   title:'真实代码接入 Redis：连接池与 Key 命名规范',
   body:'在业务代码里连 Redis 跟连 MySQL 一样要用连接池，不要每次请求新建 TCP 连接。\n同时遵守三条生产铁律：\n一、Key 命名分层：`业务:模块:唯一ID`（如 `shop:user:profile:42`），方便监控按前缀统计；\n二、设置超时：连不上或 Redis 卡顿 200ms 时必须快速超时降级到查数据库或返回兜底值，绝不能把 Redis 超时放大到拖死全站；\n三、防序列化坑：存 JSON 字符串最通用直观，跨语言易读。',
  },
  {
   title:'旁路缓存（Cache-Aside）：更新数据时到底删缓存还是改缓存？',
   body:'绝大多数后端系统都采用 Cache-Aside（旁路缓存）模式：\n一、读请求：先查 Redis，命中直接返回；未命中则查 MySQL，顺便把结果写回 Redis 并设好 TTL；\n二、写请求：**先更新 MySQL，再删除 Redis 缓存**（而不是更新 Redis）。\n为什么“删缓存”而不是“更新缓存”？\n1) 写多读少场景下懒加载省算力；2) 并发写 A、写 B 时，“先更新 A 再更新 B 的缓存覆盖顺序错乱”会让脏数据长期留在缓存，而删缓存幂等安全得多；\n为什么“先改库再删缓存”而不是“先删缓存再改库”？\n因为如果先删缓存，另一个读请求趁改库还没提交的空窗把旧数据又写回缓存，就会一直脏到 TTL 过期。先改库再删缓存发生极小概率并发脏读窗口短得多，再配合 Binlog/Canal 异步补偿删缓存即可达到最终一致。',
   code:`// Cache-Aside 读路径模板
val, hit := redis.Get(key)
if hit { return val }
val = db.QueryByID(id)
redis.SetEX(key, val, ttl)
return val`,
   explain:[
    {at:'val, hit := redis.Get(key)',to:'if hit { return val }',text:'读请求首先查高速内存缓存，命中立即返回。'},
    {at:'val = db.QueryByID(id)',to:'return val',text:'未命中时回源数据库加载并懒回填进缓存再返回结果。'},
   ],
  },
  {
   title:'自己动手写：一个完整的 Cache-Aside 读写与更新封装',
   body:'按你选的语言补全 UserRepo：实现 GetUser（先查缓存，未命中回源 DB 并回填）与 UpdateName（先更新 DB，再删除缓存使下次读取刷新）。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 Get（命中直接返回，未命中查 db 并写入 cache）与 Update（先改 db 再删 cache）。',
       '在操场运行校验缓存命中次数、DB 查询次数及更新后一致性。',
      ],
      expect:'get1: Alice dbReads=1\nget2(hit): Alice dbReads=1\nget3(after update): Bob dbReads=2',
     },
     code:`package main

import "fmt"

type Store struct {
	db      map[int]string
	cache   map[int]string
	dbReads int
}

func (s *Store) GetUser(id int) string {
	// TODO 1：先查 s.cache；命中直接返回，未命中自增 dbReads，从 s.db 读取写入 cache 并返回
	return ""
}

func (s *Store) UpdateUser(id int, name string) {
	// TODO 2：先更新 s.db[id] = name，再 delete(s.cache, id)
}

func main() {
	s := &Store{db: map[int]string{1: "Alice"}, cache: map[int]string{}}
	fmt.Printf("get1: %s dbReads=%d\\n", s.GetUser(1), s.dbReads)
	fmt.Printf("get2(hit): %s dbReads=%d\\n", s.GetUser(1), s.dbReads)
	s.UpdateUser(1, "Bob")
	fmt.Printf("get3(after update): %s dbReads=%d\\n", s.GetUser(1), s.dbReads)
}`,
     explain:[
      {at:'package main',to:'dbReads int',text:'模拟 MySQL 存储、Redis 缓存与回源读取计数。'},
      {at:'func (s *Store) GetUser(id int) string {',to:'return ""',text:'TODO 1：Cache-Aside 读路径（缓存→回源→回填）。'},
      {at:'func (s *Store) UpdateUser(',to:'// TODO 2',text:'TODO 2：Cache-Aside 写路径（先更新库，再失效缓存）。'},
      {at:'func main() {',to:'get3(after update)',text:'连续读取和更新后重读，验证命中率和强一致性。'},
     ],
     solution:{
      code:`package main

import "fmt"

type Store struct {
	db      map[int]string
	cache   map[int]string
	dbReads int
}

func (s *Store) GetUser(id int) string {
	if v, ok := s.cache[id]; ok {
		return v
	}
	s.dbReads++
	v := s.db[id]
	s.cache[id] = v
	return v
}

func (s *Store) UpdateUser(id int, name string) {
	s.db[id] = name
	delete(s.cache, id)
}

func main() {
	s := &Store{db: map[int]string{1: "Alice"}, cache: map[int]string{}}
	fmt.Printf("get1: %s dbReads=%d\\n", s.GetUser(1), s.dbReads)
	fmt.Printf("get2(hit): %s dbReads=%d\\n", s.GetUser(1), s.dbReads)
	s.UpdateUser(1, "Bob")
	fmt.Printf("get3(after update): %s dbReads=%d\\n", s.GetUser(1), s.dbReads)
}`,
      explain:[
       {at:'package main',to:'dbReads int',text:'定义双层数据源与读取统计。'},
       {at:'func (s *Store) GetUser(',to:'s.cache[id] = v',text:'第二次调用直接命中内存不再打库；未命中才查 DB 并回填进缓存。'},
       {at:'return v',to:'delete(s.cache, id)',text:'先落库再删缓存，防止老数据残留在缓存。'},
       {at:'func main() {',to:'get3(after update)',text:'运行验证输出。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 getUser 与 updateUser。',
       '在操场运行校验输出。',
      ],
      expect:'get1: Alice dbReads=1\nget2(hit): Alice dbReads=1\nget3(after update): Bob dbReads=2',
     },
     code:`import java.util.*;

public class Main {
    static final Map<Integer, String> db = new HashMap<>(Map.of(1, "Alice"));
    static final Map<Integer, String> cache = new HashMap<>();
    static int dbReads = 0;

    static String getUser(int id) {
        // TODO 1：先查 cache，未命中则 dbReads++ 读 db 并写入 cache
        return null;
    }

    static void updateUser(int id, String name) {
        // TODO 2：先更新 db 再删除 cache
    }

    public static void main(String[] args) {
        System.out.println("get1: " + getUser(1) + " dbReads=" + dbReads);
        System.out.println("get2(hit): " + getUser(1) + " dbReads=" + dbReads);
        updateUser(1, "Bob");
        System.out.println("get3(after update): " + getUser(1) + " dbReads=" + dbReads);
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'static int dbReads = 0;',text:'声明模拟数据库与缓存。'},
      {at:'static String getUser(',to:'return null;',text:'TODO 1：Cache-Aside 读与回填。'},
      {at:'static void updateUser(',to:'// TODO 2',text:'TODO 2：先改库再删缓存。'},
      {at:'public static void main(',to:'get3(after update)',text:'测试读取和更新。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static final Map<Integer, String> db = new HashMap<>(Map.of(1, "Alice"));
    static final Map<Integer, String> cache = new HashMap<>();
    static int dbReads = 0;

    static String getUser(int id) {
        if (cache.containsKey(id)) return cache.get(id);
        dbReads++;
        String v = db.get(id);
        cache.put(id, v);
        return v;
    }

    static void updateUser(int id, String name) {
        db.put(id, name);
        cache.remove(id);
    }

    public static void main(String[] args) {
        System.out.println("get1: " + getUser(1) + " dbReads=" + dbReads);
        System.out.println("get2(hit): " + getUser(1) + " dbReads=" + dbReads);
        updateUser(1, "Bob");
        System.out.println("get3(after update): " + getUser(1) + " dbReads=" + dbReads);
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'return v;',text:'先查 cache，未命中再查 DB 回填。'},
       {at:'static void updateUser(',to:'cache.remove(id);',text:'先落库再失效缓存。'},
       {at:'public static void main(',to:'get3(after update)',text:'验证命中和更新效果。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 get_user 与 update_user。',
       '在操场运行校验输出。',
      ],
      expect:'get1: Alice dbReads=1\nget2(hit): Alice dbReads=1\nget3(after update): Bob dbReads=2',
     },
     code:`db = {1: "Alice"}
cache = {}
db_reads = 0

def get_user(uid: int) -> str:
    global db_reads
    # TODO 1：命中 cache 直接返回，否则 db_reads += 1，读取 db 并写入 cache
    return ""

def update_user(uid: int, name: str):
    # TODO 2：先写 db 再 pop cache
    pass

print("get1:", get_user(1), "dbReads=" + str(db_reads))
print("get2(hit):", get_user(1), "dbReads=" + str(db_reads))
update_user(1, "Bob")
print("get3(after update):", get_user(1), "dbReads=" + str(db_reads))`,
     explain:[
      {at:'db = {1: "Alice"}',to:'return ""',text:'TODO 1：Cache-Aside 读路径。'},
      {at:'def update_user(',to:'pass',text:'TODO 2：先改库再删缓存。'},
      {at:'print("get1:",',to:'print("get3(after update):",',text:'验证命中次数及更新后一致性。'},
     ],
     solution:{
      code:`db = {1: "Alice"}
cache = {}
db_reads = 0

def get_user(uid: int) -> str:
    global db_reads
    if uid in cache:
        return cache[uid]
    db_reads += 1
    cache[uid] = db[uid]
    return cache[uid]

def update_user(uid: int, name: str):
    db[uid] = name
    cache.pop(uid, None)

print("get1:", get_user(1), "dbReads=" + str(db_reads))
print("get2(hit):", get_user(1), "dbReads=" + str(db_reads))
update_user(1, "Bob")
print("get3(after update):", get_user(1), "dbReads=" + str(db_reads))`,
      explain:[
       {at:'db = {1: "Alice"}',to:'cache[uid] = db[uid]',text:'缓存命中不加 db_reads；未命中查库回填。'},
       {at:'return cache[uid]',to:'cache.pop(uid, None)',text:'更新库后删除旧缓存。'},
       {at:'print("get1:",',to:'print("get3(after update):",',text:'运行验证。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'rd-cache-aside-1',
   q:'在 Cache-Aside 模式下，业务修改了 MySQL 里某位用户的昵称，正确的同步策略通常是？',
   options:['先删掉旧缓存再更新数据库','先更新数据库然后再删旧缓存','只更新缓存等后台慢慢改库','同时删库和删缓存重头来过'],
   why:['先删缓存会让并发明细读把旧库数据重新载入缓存，产生长久脏数据。','','缓存本身容易丢失，核心持久状态必须以数据库为准。','当然不能删库。'],
   answer:1,
   explain:'先写 MySQL 再删 Redis 缓存能把并发交错导致旧数据残留缓存的概率降到最低，再配重试或 CDC 删除几乎零脏读。',
   interview:'q-eb490c6677302d5f',
  },
  {
   id:'rd-cache-aside-2',
   q:'为什么更新数据后倾向于“删除缓存”，而不是直接“把新值写入缓存”？',
   options:['删缓存能避免并发覆盖留脏值','写新缓存会让网卡端口关闭','Redis 不支持修改已有键的值','删缓存可以让磁盘体积扩大一倍'],
   why:['','写入新缓存不会关闭网卡端口。','Redis SET 可以直接覆盖旧值。','删除内存键与磁盘扩容无关。'],
   answer:0,
   explain:'两个并发写请求如果按 A改库→B改库→B写缓存→A写缓存 乱序执行，旧值 A 会把新值 B 盖掉；删缓存配懒加载则安全很多。',
  },
  {
   id:'rd-cache-aside-3',
   type:'multi',
   q:'业务系统接入 Redis 集群作为缓存层时，哪些健壮性原则值得落地？（多选）',
   options:['所有缓存在合理时间设 TTL','Redis 短暂不可用可回退查库','连接池严格设置读写短超时','用单条长字符串存整张千万表'],
   why:['','','','超大数据放进一个 String 会形成 BigKey 阻塞所有请求。'],
   answers:[0,1,2],
   explain:'缓存本质是加速层而非唯一真值源，短超时降级、合理 TTL 与连接池配置能保护核心链路不被缓存抖动拖垮。',
  },
  {
   id:'rd-cache-aside-4',
   type:'judge',
   q:'如果更新数据库成功后、删除 Redis 缓存那一步因为网络抖动失败了，可以不做任何重试直接忽略。',
   answer:false,
   explain:'删缓存失败会让旧数据一直留在缓存直到 TTL 过期。应做异步重试，或配合订阅数据库 Binlog（如 Canal）二次消费删缓存。',
  },
  {
   id:'rd-cache-aside-5',
   type:'fill',
   q:'先查缓存，未命中再查数据库并懒加载回填缓存，修改数据时先更新数据库再失效缓存的标准模式叫做 ____（Cache-Aside / 旁路缓存）。',
   accepted:['旁路缓存','Cache-Aside','cache-aside'],
   explain:'Cache-Aside（旁路缓存）把缓存的读写控制权掌握在应用自己手里，最简单灵活。',
  },
  {
   id:'rd-cache-aside-6',
   q:'为了兜底解决“更新 DB 成功但删缓存偶尔失败”导致的不一致，最稳妥的生产方案是？',
   options:['永久关闭全部业务缓存功能','订阅数据库 Binlog 异步删缓存','要求用户在界面按十次刷新','把所有缓存 TTL 缩成 1 毫秒'],
   why:['完全关掉缓存会让数据库失去保护屏障。','','把一致性兜底压在用户刷屏上体验很差。','1ms TTL 基本等同于没缓存。'],
   answer:1,
   explain:'通过 Canal 等工具监听 MySQL Binlog 变更，只要没删干净或重放消息就会由独立消费方幂等删缓存，可靠且对业务零侵入。',
  },
  {
   id:'rd-cache-aside-7',
   type:'short',
   q:'解释什么情况下“先删缓存、再更新数据库”会导致缓存里长期残留脏数据。',
   reference:'假设写请求 A 先删掉了缓存，接着正准备改库（还没提交）；此时并发读请求 B 发现缓存已空，去数据库查到了还没被 A 改掉的旧值，然后回填进缓存；紧接着 A 提交了新值到数据库。最终库里是新值，但缓存里一直保留 B 填进去的旧值直到 TTL 到期。',
   points:['写请求 A 先删缓存','并发读 B 未命中查库读到旧值','读 B 把旧值回填写入缓存','写 A 提交后缓存里旧值长期不更新'],
   explain:'读请求通常比写请求更快，这让先删缓存方案更容易踩到时序交错。',
  },
  {
   id:'rd-cache-aside-8',
   type:'code',
   q:'请编写带缓存保护的查询函数：先查 cache[id]；命中返回；未命中调 fetchFromDB(id)，仅当 dbFound 为 true 时写入 cache（或空值占位返回）避免把意外报错结果写坏缓存。',
   code:`// TODO: 带异常保护的旁路缓存读取`,
   reference:`func ReadAside(cache map[int]string, id int, fetch func(int) (string, bool, error)) (string, error) {
	if v, ok := cache[id]; ok {
		return v, nil
	}
	v, found, err := fetch(id)
	if err != nil {
		return "", err
	}
	if found {
		cache[id] = v
	}
	return v, nil
}`,
   references:{
    go:`func ReadAside(cache map[int]string, id int, fetch func(int) (string, bool, error)) (string, error) {
	if v, ok := cache[id]; ok {
		return v, nil
	}
	v, found, err := fetch(id)
	if err != nil {
		return "", err
	}
	if found {
		cache[id] = v
	}
	return v, nil
}`,
    java:`String readAside(Map<Integer, String> cache, int id, java.util.function.IntFunction<String> fetch) {
    if (cache.containsKey(id)) return cache.get(id);
    String v = fetch.apply(id);
    if (v != null) cache.put(id, v);
    return v;
}`,
    python:`def read_aside(cache: dict[int, str], uid: int, fetch) -> str | None:
    if uid in cache:
        return cache[uid]
    v = fetch(uid)
    if v is not None:
        cache[uid] = v
    return v`,
   },
   points:['缓存命中直接返回不再访问数据源','数据源抛错或异常时直接向上返回错误不污染缓存','查询成功且有数据时才回填缓存'],
   explain:'千万不要在 DB 查询报错或超时时把空字符串误写入正常业务缓存键里。',
  },
 ],
};
