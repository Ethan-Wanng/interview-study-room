import type {AiLevel} from '../journey';

export const rdClusterHa:AiLevel={
 id:'rd-cluster-ha',
 title:'主从、哨兵（Sentinel）与 Cluster 分片槽',
 summary:'全量/增量复制、哨兵自动选主与 Redis Cluster 16384 哈希槽路由',
 lessons:[
  {
   title:'单机不够用怎么办：主从、哨兵与 Cluster 切片',
   body:'单台 Redis 既怕挂机丢失服务，又受限于单机几十 GB 内存与单核网络吞吐。工程上三步走高可用与扩容：\n一、主从复制（Replication）：1 主带多个只读从库（Slave/Replica）。写走主库、读分摊给从库。初次连接全量传 RDB，之后靠环形积压缓冲区 `repl_backlog` 异步增量同步；\n二、哨兵（Sentinel）：专门盯着主从心跳的“监工集群”（一般至少 3 个奇数哨兵）。当多数哨兵确认主库失联（客观下线），自动投票选出复制进度最靠前的从库升级为新主，并通知客户端切走地址；\n三、Redis Cluster 分片集群：数据量大到单台内存放不下时，把全空间固定划为 **16384 个哈希槽（Slot）**，均匀分给多个主节点。读写某个键时用 `CRC16(key) % 16384` 计算该去哪个槽、直接定位对应节点！如果恰好要让多个键一起在同一次事务或 Lua 脚本里操作，可用 `{user42}:cart` 与 `{user42}:lock` Hash Tag 语法强制落在同槽。',
  },
  {
   title:'为什么 Redis Cluster 是 16384 个槽，而不是 65536 个？',
   body:'这是面试常问的一道架构设计细节题：\n节点间每隔几百毫秒都要通过 Gossip 协议互发心跳包告知各自负责哪些槽（用位图 bitmap 表示）。如果用 16384 槽，位图压缩后只要 `16384 / 8 = 2KB` 大小；如果用 65536 槽，每次心跳单单携带槽位图就要占 `8KB`，在节点多时严重消耗内网心跳带宽。而 Redis Cluster 建议规模一般在 1000 个节点以内，16384 槽已经绰绰有余。',
   code:`// 集群路由定位：支持 {hash_tag} 强制同槽！
func slotOf(key string) int {
    // 若 key 含有有效的 "{tag}" 子串，只对 tag 计算 CRC16 % 16384
    return crc16(effectivePart(key)) % 16384
}`,
   explain:[
    {at:'func slotOf(key string) int {',text:'Redis 集群客户端在本地直接完成节点分片路由（直连目标节点），命中 MOVED 重定向时自动刷新本地槽表。'},
    {at:'return crc16(effectivePart(key)) % 16384',text:'使用 {tag} 语法可以让同用户的多个键强行落到同一个分片槽，从而支持跨键 Lua 原子脚本。'},
   ],
  },
  {
   title:'自己动手写：Redis Cluster 哈希槽路由器（支持 Hash Tag）',
   body:'按你选的语言补全 RouteKeyToNode：1) 解析键里的 `{...}` Hash Tag（若花括号合法且非空则只取括号内字符串做哈希）；2) 计算哈希值对 16384 取模得到槽号，并查分片槽区间映射返回目标节点名。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 extractHashTag（识别成对且非空花括号里的标签）和 RouteNode 槽路由查找。',
       '在操场运行检查 "{u42}:cart" 与 "{u42}:profile" 是否必落入完全相同的槽号和分片节点。',
      ],
      expect:'cart slot=3432 node=node-1\nprofile slot=3432 node=node-1\nsame slot: true',
     },
     code:`package main

import (
	"fmt"
	"strings"
)

func extractHashPart(key string) string {
	// TODO 1：若 key 中首个 '{' 之后存在 '}' 且中间子串非空，只返回中间 tag 子串；否则返回整个 key
	_ = strings.IndexByte
	return key
}

func simpleSlot(key string) int {
	part := extractHashPart(key)
	h := 0
	for i := 0; i < len(part); i++ {
		h = (h*131 + int(part[i])) & 0x7FFFFFFF
	}
	return h % 16384
}

func RouteNode(slot int) string {
	// TODO 2：0..5460 -> "node-0"，5461..10922 -> "node-1"，10923..16383 -> "node-2"
	return ""
}

func main() {
	s1 := simpleSlot("{u42}:cart")
	s2 := simpleSlot("{u42}:profile")
	fmt.Printf("cart slot=%d node=%s\\n", s1, RouteNode(s1))
	fmt.Printf("profile slot=%d node=%s\\n", s2, RouteNode(s2))
	fmt.Println("same slot:", s1 == s2)
}`,
     explain:[
      {at:'package main',to:'return key',text:'TODO 1：解析 Redis Hash Tag `{...}` 提取参与哈希的片段。'},
      {at:'func simpleSlot(',to:'return h % 16384',text:'对有效部分计算 16384 取模后的虚拟槽号。'},
      {at:'func RouteNode(',to:'return ""',text:'TODO 2：把 0..16383 映射给对应的 3 个主节点区间。'},
      {at:'func main() {',to:'s1 == s2)',text:'验证同用户的两个键虽然后缀不同，却能落进完全一致的槽与节点。'},
     ],
     solution:{
      code:`package main

import (
	"fmt"
	"strings"
)

func extractHashPart(key string) string {
	l := strings.IndexByte(key, '{')
	if l >= 0 {
		r := strings.IndexByte(key[l+1:], '}')
		if r > 0 {
			return key[l+1 : l+1+r]
		}
	}
	return key
}

func simpleSlot(key string) int {
	part := extractHashPart(key)
	h := 0
	for i := 0; i < len(part); i++ {
		h = (h*131 + int(part[i])) & 0x7FFFFFFF
	}
	return h % 16384
}

func RouteNode(slot int) string {
	if slot <= 5460 {
		return "node-0"
	}
	if slot <= 10922 {
		return "node-1"
	}
	return "node-2"
}

func main() {
	s1 := simpleSlot("{u42}:cart")
	s2 := simpleSlot("{u42}:profile")
	fmt.Printf("cart slot=%d node=%s\\n", s1, RouteNode(s1))
	fmt.Printf("profile slot=%d node=%s\\n", s2, RouteNode(s2))
	fmt.Println("same slot:", s1 == s2)
}`,
      explain:[
       {at:'package main',to:'return key[l+1 : l+1+r]',text:'严格检查首个左大括号后存在非空右大括号才生效；"{}:abc" 依然算整个 key。'},
       {at:'return key',to:'return h % 16384',text:'若无有效标签则返回整串 key，并在 16384 槽空间计算哈希归属。'},
       {at:'func RouteNode(',to:'return "node-2"',text:'三主节点均匀划分 16384 个槽。'},
       {at:'func main() {',to:'s1 == s2)',text:'运行验证输出。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 extractHashPart 与 routeNode 路由方法。',
       '在操场运行校验输出。',
      ],
      expect:'same slot: true\nnode: node-1',
     },
     code:`public class Main {
    static String extractHashPart(String key) {
        // TODO 1：支持 "{tag}" 非空花括号截取出 tag，否则返回 key
        return key;
    }

    static int simpleSlot(String key) {
        String p = extractHashPart(key);
        int h = 0;
        for (int i = 0; i < p.length(); i++) h = (h * 131 + p.charAt(i)) & 0x7FFFFFFF;
        return h % 16384;
    }

    static String routeNode(int slot) {
        // TODO 2：划分 0..5460 -> node-0, 5461..10922 -> node-1, 其余 -> node-2
        return "";
    }

    public static void main(String[] args) {
        int s1 = simpleSlot("{u42}:cart"), s2 = simpleSlot("{u42}:profile");
        System.out.println("same slot: " + (s1 == s2));
        System.out.println("node: " + routeNode(s1));
    }
}`,
     explain:[
      {at:'public class Main {',to:'return h % 16384;',text:'TODO 1：解析 Hash Tag 并取模映射到 16384 个槽。'},
      {at:'static String routeNode(',to:'return "";',text:'TODO 2：把槽映射到具体主分片节点。'},
      {at:'public static void main(',to:'System.out.println("node: " + routeNode(s1));',text:'校验同用户的多个 Key 命中同一个分片。'},
     ],
     solution:{
      code:`public class Main {
    static String extractHashPart(String key) {
        int l = key.indexOf('{');
        if (l >= 0) {
            int r = key.indexOf('}', l + 1);
            if (r > l + 1) return key.substring(l + 1, r);
        }
        return key;
    }

    static int simpleSlot(String key) {
        String p = extractHashPart(key);
        int h = 0;
        for (int i = 0; i < p.length(); i++) h = (h * 131 + p.charAt(i)) & 0x7FFFFFFF;
        return h % 16384;
    }

    static String routeNode(int slot) {
        if (slot <= 5460) return "node-0";
        if (slot <= 10922) return "node-1";
        return "node-2";
    }

    public static void main(String[] args) {
        int s1 = simpleSlot("{u42}:cart"), s2 = simpleSlot("{u42}:profile");
        System.out.println("same slot: " + (s1 == s2));
        System.out.println("node: " + routeNode(s1));
    }
}`,
      explain:[
       {at:'public class Main {',to:'return key;',text:'提取非空花括号内的 Hash Tag。'},
       {at:'static int simpleSlot(',to:'return "node-2";',text:'映射到对应节点区段。'},
       {at:'public static void main(',to:'System.out.println("node: " + routeNode(s1));',text:'验证输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 extract_hash_part 与 route_node。',
       '在操场运行校验输出。',
      ],
      expect:'same slot: True\nnode: node-1',
     },
     code:`def extract_hash_part(key: str) -> str:
    # TODO 1：支持 "{tag}" 非空标签截取
    return key

def simple_slot(key: str) -> int:
    part = extract_hash_part(key)
    h = 0
    for ch in part:
        h = (h * 131 + ord(ch)) & 0x7FFFFFFF
    return h % 16384

def route_node(slot: int) -> str:
    # TODO 2：0..5460 -> node-0, 5461..10922 -> node-1, 其余 -> node-2
    return ""

s1, s2 = simple_slot("{u42}:cart"), simple_slot("{u42}:profile")
print("same slot:", s1 == s2)
print("node:", route_node(s1))`,
     explain:[
      {at:'def extract_hash_part(',to:'return h % 16384',text:'TODO 1：支持 Hash Tag 提取并算模。'},
      {at:'def route_node(',to:'return ""',text:'TODO 2：返回对应槽区间的节点名。'},
      {at:'s1, s2 = simple_slot(',to:'print("node:", route_node(s1))',text:'检查结果一致。'},
     ],
     solution:{
      code:`def extract_hash_part(key: str) -> str:
    l = key.find("{")
    if l >= 0:
        r = key.find("}", l + 1)
        if r > l + 1:
            return key[l + 1:r]
    return key

def simple_slot(key: str) -> int:
    part = extract_hash_part(key)
    h = 0
    for ch in part:
        h = (h * 131 + ord(ch)) & 0x7FFFFFFF
    return h % 16384

def route_node(slot: int) -> str:
    if slot <= 5460:
        return "node-0"
    if slot <= 10922:
        return "node-1"
    return "node-2"

s1, s2 = simple_slot("{u42}:cart"), simple_slot("{u42}:profile")
print("same slot:", s1 == s2)
print("node:", route_node(s1))`,
      explain:[
       {at:'def extract_hash_part(',to:'return key[l + 1:r]',text:'截取有效 `{tag}` 字符串。'},
       {at:'return key',to:'return "node-2"',text:'无标签时回退整串 key，做槽取模与分片定位。'},
       {at:'s1, s2 = simple_slot(',to:'print("node:", route_node(s1))',text:'运行验证。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'rd-cluster-ha-1',
   q:'Redis Cluster 为什么只支持跨 Key 操作落在同一槽里的键，而在默认分片情况下对随机 MGET / Lua 脚本报错 CROSSSLOT？',
   options:['为了省去对 Key 长度做加密','不同槽可能分散在不同的物理机器上','跨节点命令默认会自动转给 MySQL','单机模式下其实也是禁止多键操作'],
   why:['和密钥长度无关。','','Redis 不会把跨键命令转发给 MySQL。','单机模式下 MGET 和跨键 Lua 完全正常。'],
   answer:1,
   explain:'Cluster 把 16384 个槽分布到多台不同节点上，跨机器无法保证原子多键事务和局部脚本运行，需借助 {hash_tag} 聚集到同一槽。',
  },
  {
   id:'rd-cluster-ha-2',
   q:'Redis 哨兵（Sentinel）建议至少部署奇数个（如 3 个）节点而不部署偶数 2 个，最关键原因是？',
   options:['避免选主投票时 1:1 平票僵局且防脑裂','2 个哨兵没法保存任何 RDB 文件','奇数哨兵可以让网络延迟减少 90%','偶数进程在 Linux 内核不能启动'],
   why:['','哨兵本身不负责存储全量业务 RDB 快照。','节点数本身不直接缩短单条消息网络延时。','Linux 下偶数进程可以正常运行。'],
   answer:0,
   explain:'仲裁（quorum）至少需要过半数投票（3 台里过 2 台，允许挂 1 台）；如果是 2 台，挂掉 1 台只剩 1 台无法过半（(2/2)+1=2），高可用退化还不如单台。',
  },
  {
   id:'rd-cluster-ha-3',
   type:'multi',
   q:'关于 Redis 主从同步里的“全量复制 vs 增量同步”，哪些描述符合真实流程？（多选）',
   options:['新从库初次加入时全量拷贝 RDB','断线重连位置还在积压环内增量追','积压环被新数据冲掉会被迫转全量','主节点同步必须停写半小时等完成'],
   why:['','','','全量 RDB 靠 fork 后台生成，主节点期间继续正常接写入并记入缓冲发给从库。'],
   answers:[0,1,2],
   explain:'合理调大 repl-backlog-size 环形积压区大小，能避免短暂网络抖动闪断后引发代价极高的全量 RDB 重传。',
  },
  {
   id:'rd-cluster-ha-4',
   type:'judge',
   q:'Redis Cluster 采用统一的中央网关代理路由器把全部流量集中转发，客户端连接不上真实分片节点。',
   answer:false,
   explain:'官方 Redis Cluster 采用无中心化 Smart Client 设计，客户端本地算 CRC16 槽号直连主分片；仅当遇到 MOVED 迁移响应才更新本地路由表。',
  },
  {
   id:'rd-cluster-ha-5',
   type:'fill',
   q:'为了让购物车 `{user:42}:cart` 和优惠券 `{user:42}:coupon` 在 Redis Cluster 中强行落进同一个槽以执行多键 Lua 脚本，这种大括号语法称为 ____ Tag。',
   accepted:['Hash','hash','Hash Tag'],
   explain:'注意不要过度把海量全站 Key 都绑到一个同样的 Hash Tag 里，否则那一台节点会撑爆倾斜。',
  },
  {
   id:'rd-cluster-ha-6',
   q:'某从库断网 40 秒重连回来，发现主库的环形复制缓冲区 repl_backlog 已经被写满覆盖掉了它断开位置之后的新偏移量，接下来会发生？',
   options:['直接跳过缺失数据当成同步成功','主从重新触发一次全量 RDB 同步','主节点立刻把从库拉入永久黑名单','客户端被迫切换到纯静态文件返回'],
   why:['跳过更新会导致主从数据彻底不一致。','','重新全量追上即可，并不会把合法从库拉黑。','不会切换静态文件返回。'],
   answer:1,
   explain:'只要偏移量落后出了 repl_backlog 范围，就只能重新走一次全量 RDB 复制。',
  },
  {
   id:'rd-cluster-ha-7',
   type:'short',
   q:'哨兵切换新主库或分片数据迁移的瞬间，已连接的客户端可能遇到什么异常状态，驱动一般如何自动处理？',
   reference:'主从切换或槽迁移期间，旧连接可能会收到目标键已搬走的 MOVED / ASK 重定向错误，或老主被降级返回 READONLY 只读错误。成熟的智能集群客户端会自动捕获 MOVED/READONLY，更新本地槽位拓扑表并把请求透明重试发送到新主节点上。',
   points:['可能遇到 MOVED / ASK 槽重定向报错','切主短暂期旧节点返回 READONLY','智能客户端刷新槽表并重连新主重试'],
   explain:'这也是不要自己用裸 TCP 拼 Redis 协议、而要选成熟官方集群 SDK 的重要原因。',
  },
  {
   id:'rd-cluster-ha-8',
   type:'code',
   q:'请编写 Hash Tag 提取工具函数 ExtractHashTag：按 Redis Cluster 官方规则，查找第一个 `{` 和其后第一个 `}`；仅当两者都存在且中间内容非空时返回括号内标签，否则返回原始完整 key。',
   code:`// TODO: 实现 Redis Hash Tag 提取规则`,
   reference:`func ExtractHashTag(key string) string {
	l := strings.IndexByte(key, '{')
	if l >= 0 {
		if r := strings.IndexByte(key[l+1:], '}'); r > 0 {
			return key[l+1 : l+1+r]
		}
	}
	return key
}`,
   references:{
    go:`func ExtractHashTag(key string) string {
	l := strings.IndexByte(key, '{')
	if l >= 0 {
		if r := strings.IndexByte(key[l+1:], '}'); r > 0 {
			return key[l+1 : l+1+r]
		}
	}
	return key
}`,
    java:`String extractHashTag(String key) {
    int l = key.indexOf('{');
    if (l >= 0) {
        int r = key.indexOf('}', l + 1);
        if (r > l + 1) return key.substring(l + 1, r);
    }
    return key;
}`,
    python:`def extract_hash_tag(key: str) -> str:
    l = key.find("{")
    if l >= 0:
        r = key.find("}", l + 1)
        if r > l + 1:
            return key[l + 1:r]
    return key`,
   },
   points:['定位首个左花括号','在其后面定位首个右花括号','仅当标签长度至少为 1（空 {} 无效）时才截取内部标签'],
   explain:'空标签如 "{}foo" 按照官方规则依然按整个字符串计算哈希，不会取空字符串。',
  },
 ],
};

export const rdHotkeyBigkey:AiLevel={
 id:'rd-hotkey-bigkey',
 title:'大 Key、热 Key、Pipeline 与多级本地缓存',
 summary:'拆大 Key、抗突发热 Key、Pipeline 打包降 RTT 与 L1/L2 二级缓存',
 lessons:[
  {
   title:'线上最让人头疼的两个炸弹：BigKey 与 HotKey',
   body:'一、BigKey（大 Key）：比如一个 String 塞 5MB JSON，或一个 Hash/List/ZSet 装了几十万个元素。\n危害：单次读写卡主线程好几毫秒拖慢所有请求、网卡出流量打满、用 DEL 直接删除阻塞秒级甚至超时！\n解法：1) 拆分（大 Hash 按 id % 100 拆成 100 个小桶，大 String 按需裁剪/压缩）；2) 异步无阻塞删除：Redis 4.0+ 用 `UNLINK` 替代 `DEL`，让后台线程异步释放大对象内存；\n二、HotKey（热 Key）：突发顶流新闻或秒杀商品，每秒几十万请求死盯单一台分片的同一个 Key，哪怕加到 100 台 Redis 分片也扛不住因为单键只在其中一台！\n解法：1) **本地二级缓存（L1 进程内缓存 + L2 Redis）**，热点请求直接在本机内存几微秒返回，根本不过网络打向 Redis；2) 多副本随机后缀（如 `hot:item#0`..`hot:item#7`）分散到不同分片节点。',
  },
  {
   title:'Pipeline（管道）与 Lua：把 100 次网络往返变成 1 次',
   body:'假设要一次查 100 个用户昵称：如果写循环发 100 次 `GET`，单是客户端到 Redis 的网络往返延时（RTT，每次 0.5ms）就要耗时 50ms，还没算系统调用开销。\n用 **Pipeline** 把 100 条命令打包在一个 TCP 报文里发给 Redis，一次回来拿全部结果，耗时直接从 50ms 降到不到 1ms！注意单批别塞太满（几百条一批即可），避免响应缓冲撑爆并堵住其他连接。',
   code:`# 两级缓存（L1 本地短缓存 + L2 Redis 共享缓存）思路
读路径：查 L1 本地内存（TTL 2~5s） -> 查 L2 Redis（TTL 60s） -> 回源 DB
热 Key 打满单机节点前，99% 的读请求全在 L1 进程内存被消化！`,
   explain:[
    {at:'读路径：查 L1 本地内存',text:'即使 L1 只缓存 3 秒，对每秒十万 QPS 的突发热点来说也直接把去往 Redis 的压力砍掉十万倍！'},
    {at:'热 Key 打满单机节点前',text:'仅对被探测出高频的热 Key 才开启 L1 缓存，避免普通长尾数据占满应用服务器内存与产生过多同步不一致。'},
   ],
  },
  {
   title:'自己动手写：一个热 Key 探测 + 本地 L1 二级缓存器',
   body:'按你选的语言补全 HotCache：统计滑动窗口内 Key 访问次数，一旦达到热 Key 阈值就晋升写入本地 L1 缓存，下次直接本机命中不再访问 L2 Redis；并支持 Pipeline 批量收集命令输出计数。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 HotCache.Get：先查 L1（未超 L1 TTL 直接命中返回）；未命中查 L2 并统计频率，达 threshold 晋升入 L1。',
       '在操场运行校验热 Key 被探测晋升后，后续请求全部拦截在 L1 不再耗费 L2 网络访问。',
      ],
      expect:'calls 1..3 l2Hits=3\ncalls 4..6 (L1 hot promoted) l2Hits=3',
     },
     code:`package main

import "fmt"

type HotCache struct {
	threshold int
	hits      map[string]int
	l1        map[string]string
	l2        map[string]string
	l2Calls   int
}

func (h *HotCache) Get(key string) string {
	// TODO 1：先查 h.l1[key]，存在直接返回（不增加 l2Calls）
	// TODO 2：回源查 h.l2[key]（h.l2Calls++），累计 h.hits[key]++；达到 threshold 时写入 h.l1[key] 晋升本地缓存
	return ""
}

func main() {
	hc := &HotCache{
		threshold: 3,
		hits:      map[string]int{},
		l1:        map[string]string{},
		l2:        map[string]string{"news:hot": "breaking"},
	}
	for i := 0; i < 3; i++ {
		hc.Get("news:hot")
	}
	fmt.Printf("calls 1..3 l2Hits=%d\\n", hc.l2Calls)
	for i := 0; i < 3; i++ {
		hc.Get("news:hot")
	}
	fmt.Printf("calls 4..6 (L1 hot promoted) l2Hits=%d\\n", hc.l2Calls)
}`,
     explain:[
      {at:'package main',to:'l2Calls   int',text:'记录热度计数、L1 本地字典、L2 共享缓存与回源统计。'},
      {at:'func (h *HotCache) Get(key string) string {',to:'return ""',text:'TODO：实现探测达标后自动晋升 L1 本地缓存，拦截后续高频网络请求。'},
      {at:'func main() {',to:'calls 4..6 (L1 hot promoted)',text:'第 1~3 次触发晋升后，第 4~6 次完全零访问 L2。'},
     ],
     solution:{
      code:`package main

import "fmt"

type HotCache struct {
	threshold int
	hits      map[string]int
	l1        map[string]string
	l2        map[string]string
	l2Calls   int
}

func (h *HotCache) Get(key string) string {
	if v, ok := h.l1[key]; ok {
		return v
	}
	h.l2Calls++
	v := h.l2[key]
	h.hits[key]++
	if h.hits[key] >= h.threshold {
		h.l1[key] = v
	}
	return v
}

func main() {
	hc := &HotCache{
		threshold: 3,
		hits:      map[string]int{},
		l1:        map[string]string{},
		l2:        map[string]string{"news:hot": "breaking"},
	}
	for i := 0; i < 3; i++ {
		hc.Get("news:hot")
	}
	fmt.Printf("calls 1..3 l2Hits=%d\\n", hc.l2Calls)
	for i := 0; i < 3; i++ {
		hc.Get("news:hot")
	}
	fmt.Printf("calls 4..6 (L1 hot promoted) l2Hits=%d\\n", hc.l2Calls)
}`,
      explain:[
       {at:'package main',to:'l2Calls   int',text:'缓存分级与探测计数结构。'},
       {at:'func (h *HotCache) Get(key string) string {',to:'h.l1[key] = v',text:'L1 命中直接返回；否则访问 L2 并探测热度，到达 threshold 后即刻晋升 L1 内存。'},
       {at:'return v',to:'calls 4..6 (L1 hot promoted)',text:'返回结果并验证后 3 次零访问 L2。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 HotCache.get 方法。',
       '在操场运行校验输出。',
      ],
      expect:'after 3: l2Hits=3\nafter 6: l2Hits=3',
     },
     code:`import java.util.*;

public class Main {
    static final Map<String, Integer> hits = new HashMap<>();
    static final Map<String, String> l1 = new HashMap<>();
    static final Map<String, String> l2 = Map.of("news:hot", "breaking");
    static int l2Calls = 0;

    static String get(String key, int threshold) {
        // TODO：查 l1；未命中则 l2Calls++、读 l2，达 threshold 写入 l1
        return "";
    }

    public static void main(String[] args) {
        for (int i = 0; i < 3; i++) get("news:hot", 3);
        System.out.println("after 3: l2Hits=" + l2Calls);
        for (int i = 0; i < 3; i++) get("news:hot", 3);
        System.out.println("after 6: l2Hits=" + l2Calls);
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'return "";',text:'TODO：探测热 Key 晋升本地缓存 L1。'},
      {at:'public static void main(',to:'System.out.println("after 6: l2Hits=" + l2Calls);',text:'校验 L1 生效后的远程命中停涨。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static final Map<String, Integer> hits = new HashMap<>();
    static final Map<String, String> l1 = new HashMap<>();
    static final Map<String, String> l2 = Map.of("news:hot", "breaking");
    static int l2Calls = 0;

    static String get(String key, int threshold) {
        if (l1.containsKey(key)) return l1.get(key);
        l2Calls++;
        String v = l2.get(key);
        int c = hits.merge(key, 1, Integer::sum);
        if (c >= threshold && v != null) l1.put(key, v);
        return v;
    }

    public static void main(String[] args) {
        for (int i = 0; i < 3; i++) get("news:hot", 3);
        System.out.println("after 3: l2Hits=" + l2Calls);
        for (int i = 0; i < 3; i++) get("news:hot", 3);
        System.out.println("after 6: l2Hits=" + l2Calls);
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'return v;',text:'L1 未命中才穿向 L2，达到阈值则将热点直接常驻进程内存。'},
       {at:'public static void main(',to:'System.out.println("after 6: l2Hits=" + l2Calls);',text:'验证输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 HotCache.get 方法。',
       '在操场运行校验输出。',
      ],
      expect:'after 3: l2_hits= 3\nafter 6: l2_hits= 3',
     },
     code:`class HotCache:
    def __init__(self, threshold: int):
        self.threshold = threshold
        self.hits, self.l1, self.l2 = {}, {}, {"news:hot": "breaking"}
        self.l2_calls = 0

    def get(self, key: str) -> str:
        # TODO：L1 命中直接返回；否则访问 L2 并探测频次晋升 L1
        return ""

hc = HotCache(3)
for _ in range(3): hc.get("news:hot")
print("after 3: l2_hits=", hc.l2_calls)
for _ in range(3): hc.get("news:hot")
print("after 6: l2_hits=", hc.l2_calls)`,
     explain:[
      {at:'class HotCache:',to:'return ""',text:'TODO：实现探测热 Key 自动晋升 L1。'},
      {at:'hc = HotCache(3)',to:'print("after 6: l2_hits=", hc.l2_calls)',text:'运行验证后 3 次零访问 L2。'},
     ],
     solution:{
      code:`class HotCache:
    def __init__(self, threshold: int):
        self.threshold = threshold
        self.hits, self.l1, self.l2 = {}, {}, {"news:hot": "breaking"}
        self.l2_calls = 0

    def get(self, key: str) -> str:
        if key in self.l1:
            return self.l1[key]
        self.l2_calls += 1
        v = self.l2.get(key, "")
        self.hits[key] = self.hits.get(key, 0) + 1
        if self.hits[key] >= self.threshold:
            self.l1[key] = v
        return v

hc = HotCache(3)
for _ in range(3): hc.get("news:hot")
print("after 3: l2_hits=", hc.l2_calls)
for _ in range(3): hc.get("news:hot")
print("after 6: l2_hits=", hc.l2_calls)`,
      explain:[
       {at:'class HotCache:',to:'return v',text:'当高频访问达阈值后写入 L1 缓存拦截后续并发。'},
       {at:'hc = HotCache(3)',to:'print("after 6: l2_hits=", hc.l2_calls)',text:'运行检验。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'rd-hotkey-bigkey-1',
   q:'一个包含 80 万个元素的 Redis Hash 大 Key 需要彻底删除下线，为了避免在删除瞬间把单线程 Redis 主进程堵死几秒钟，应该调用？',
   options:['DEL 直接同步阻塞清理','UNLINK 异步在后台回收','FLUSHALL 清整台库','RESTART 直接拔电源重启'],
   why:['DEL 会把几十万节点内存同步释放完才返回，极易引发全站超时。','','FLUSHALL 会直接清掉这台服务器上所有其他业务的键。','拔电源会让未落盘状态全丢失且造成短暂全站断服。'],
   answer:1,
   explain:'UNLINK 先把键名从全局字典瞬间摘除（O(1)），随后交由后台 Bio 线程逐步异步释放大对象内存，不阻塞主线程。',
  },
  {
   id:'rd-hotkey-bigkey-2',
   q:'即使已经把 Redis 扩到了 16 个主节点分片，面对同一个突发爆款商品 Key 每秒 30 万次的访问，集群仍然出现单机打爆瓶颈，原因和解法是？',
   options:['单键仅落一台分片；加本地缓存','因为分片越少反而越不怕热 Key','因为 Redis 不支援 TCP 长连接','只需要把最大连接数设成 1 万'],
   why:['','无论多少分片，单个 Key 都只能归属唯一一个槽位上的那一台节点。','Redis 原生支持高频 TCP 长连接。','瓶颈在于单节点 CPU 和带宽，而不是连接池数字。'],
   answer:0,
   explain:'热 Key 流量集中于单分片单核；加应用进程内 L1 本地短缓存（或加随机副本后缀打散）可瞬间卸掉绝大多数读压力。',
  },
  {
   id:'rd-hotkey-bigkey-3',
   type:'multi',
   q:'用 Redis Pipeline（管道）批量打包发 100 条命令时，以下哪些描述准确？（多选）',
   options:['多次 RTT 缩减为一次往返耗时','每批体积过大也会占爆发送缓冲','多条命令合并提交不等于事务原子','能自动替代所有分布式锁需求'],
   why:['','','','Pipeline 只是网络批量发送优化，中间依然可能被其他客户端插队。'],
   answers:[0,1,2],
   explain:'Pipeline 极大降低网络 RTT 与系统调用次数，但不保证批内全部指令作为一个原子块不受穿插，且单批条数要设上限（如 200~500）。',
  },
  {
   id:'rd-hotkey-bigkey-4',
   type:'judge',
   q:'因为 Pipeline 把多条命令一次发出去了，所以这批命令在 Redis 服务端执行期间绝不会被其他客户端命令插队。',
   answer:false,
   explain:'Pipeline 只是客户端批量攒包发送；服务端拆开后还是一条条执行，别的连接的命令照样能穿插进来。只有 Lua 脚本或 MULTI/EXEC 才连续执行。',
  },
  {
   id:'rd-hotkey-bigkey-5',
   type:'fill',
   q:'在 Redis 4.0+ 删除大 Key 时，为了不阻塞主线程应该用异步清理命令 ____ 代替同步的 DEL。',
   accepted:['UNLINK','unlink'],
   explain:'UNLINK 在主线程做 O(1) 断链后就立即返回，真正的内存释放工作丢给后台线程。',
  },
  {
   id:'rd-hotkey-bigkey-6',
   q:'为了把一个装了 50 万用户的巨大 Hash 拆解成小 Key、消除单个 BigKey 隐患，最常用的平滑拆分办法是？',
   options:['按键名的哈希值取模分成千个小桶','改成每行只存单个字节的字符串键','干脆全部改回本地纯文本表格存储','把 Key 过期时间统一拉长到 999 年'],
   why:['','拆成几十万个独立 Key 会让批量操作变零散且 Key 元数据增多，分桶拆成几百个小 Hash 最优雅。','文本存储失去了高速内存服务能力。','拉长过期时间对缩小 BigKey 体积毫无帮助。'],
   answer:0,
   explain:'比如把 big_hash 拆成 big_hash:{crc(field)%128} 等百个小桶，每桶只有几千个元素，读写与迁移都平滑无阻塞。',
  },
  {
   id:'rd-hotkey-bigkey-7',
   type:'short',
   q:'开启“应用本地 L1 内存 + 共享 Redis L2”两级缓存后，如何减轻各个服务器本地缓存短暂不一致的问题？',
   reference:'第一，对 L1 本地缓存设置比 L2 短得多的 TTL（如 2~5 秒），仅利用短暂缓存卸掉突发热点；第二，仅对高读少改、允许几秒最终一致的数据或探测出来的热 Key 开 L1；第三，对于确需实时生效的变更，可利用 Redis Pub/Sub 广播一条删 L1 通知让各实例立刻清掉本地旧副本。',
   points:['L1 设置极短 TTL（2~5 秒）快速代谢','仅对容忍短暂延迟或热点数据开启 L1','必要时借助 Redis Pub/Sub 广播失效本地副本'],
   explain:'用短 TTL 与精准生效范围平衡好性能极致与一致性成本。',
  },
  {
   id:'rd-hotkey-bigkey-8',
   type:'code',
   q:'请编写热点散列前缀路由函数 HotReplicaKey：把同一个热 Key 分散成 replicas 个后缀副本（如 "sku:9#0".."sku:9#3"）均摊到多台分片节点，根据请求编号 reqSeq 取模返回路由后的副本 Key（replicas <= 1 返回原 key）。',
   code:`// TODO: 将热 Key 按请求序列散列到多个副本后缀`,
   reference:`func HotReplicaKey(key string, reqSeq int, replicas int) string {
	if replicas <= 1 {
		return key
	}
	idx := reqSeq % replicas
	if idx < 0 {
		idx = -idx
	}
	return fmt.Sprintf("%s#%d", key, idx)
}`,
   references:{
    go:`func HotReplicaKey(key string, reqSeq int, replicas int) string {
	if replicas <= 1 {
		return key
	}
	idx := reqSeq % replicas
	if idx < 0 {
		idx = -idx
	}
	return fmt.Sprintf("%s#%d", key, idx)
}`,
    java:`String hotReplicaKey(String key, int reqSeq, int replicas) {
    if (replicas <= 1) return key;
    return key + "#" + Math.floorMod(reqSeq, replicas);
}`,
    python:`def hot_replica_key(key: str, req_seq: int, replicas: int) -> str:
    if replicas <= 1:
        return key
    return f"{key}#{req_seq % replicas}"`,
   },
   points:['replicas <= 1 时直接原样返回','用非负取模把请求均匀打散到各副本后缀','生成 "key#idx" 路由分片键'],
   explain:'将单个超级热点拆成 N 个带编号副本，就能瞬间让集群里 N 台机器共同分摊并发读压力。',
  },
 ],
};
