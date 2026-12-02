import type {AiLevel} from '../journey';

export const mqAsyncDecouple:AiLevel={
 id:'mq-async-decouple',
 title:'异步解耦、削峰填谷与基础收发模型',
 summary:'为什么引入消息队列、点对点 vs 发布订阅与背压限流队列实现',
 lessons:[
  {
   title:'什么时候真的需要加消息队列？三大核心收益',
   body:'假设用户下单成功，除了记一笔订单（必须 20ms 返回成功给用户），后端还要：1) 扣减优惠券；2) 增加积分；3) 发推送通知；4) 同步数据分析大宽表。\n如果全用同步 RPC 串联：\n一、链路又长又脆：随便通知服务抖一下或超时 3 秒，整个下单接口直接失败回滚；\n二、突发峰值打死数据库：秒杀瞬间来 5 万并发全往数据库里写入，连接池瞬间耗尽！\n引入 **MQ（Kafka / RabbitMQ / RocketMQ）** 带来三大核心好处：\n1) **异步提速**：主流程发一条 `order.paid` 消息到 Broker 就返回，耗时动作后台消化；\n2) **系统解耦**：新加一个“老带新返现”服务只需自己订阅那个 Topic，下单代码一行不用改；\n3) **削峰填谷**：队列把瞬时 5 万流量脉冲蓄在磁盘里，下游消费者按数据库能稳吃下去的匀速（如每秒 2000 笔）慢慢拉取。',
  },
  {
   title:'队列模型 vs 发布订阅模型，以及千万别把队列撑爆',
   body:'消息队列两种基础消费拓扑：\n一、点对点（Queue / 竞争消费）：多条消费者共享同一组，一条消息只会被某一个工人领走（适合分摊订单工作负载）；\n二、发布订阅（Topic / Pub-Sub）：同一事件投递给多个彼此独立的业务群组（Consumer Group），积分组拿一份、风控组也拿一份、互相独立记录进度。\n记住一条生产反模式：队列并不是无限容量的免费黑洞，如果消费速度长期小于生产速度（Lag 越堆越大），必须限制单机缓冲上限（背压 Backpressure）或动态扩容消费者分片！',
   code:`// Producer -> Broker (Topic: order.paid)
//   ├── Group A (积分服务) ──► 各自独立推进消费位点 Offset
//   └── Group B (通知服务) ──► 相互隔离互不抢消息`,
   explain:[
    {at:'// Producer -> Broker',text:'同一个主题下挂载多个独立消费组。'},
    {at:'├── Group A',to:'//   └── Group B',text:'组内竞争分摊流量，组间广播各自消费全量副本。'},
   ],
  },
  {
   title:'自己动手写：一个支持背压拒流（Backpressure）的有界异步任务队列',
   body:'按你选的语言补全 BoundedBroker：支持 Publish(topic, msg) 往各订阅组的有限缓冲投递消息；若某组队列已达 maxCap 则返回 false 触发背压拒收；Consume(group) 按固定批大小匀速拉出平滑消费（削峰填谷）。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 MiniBroker 的 Publish（容量满拦截）与 Drain（按批次 limit 匀速拉取）。',
       '在操场运行校验削峰后受控消费表现。',
      ],
      expect:'accepted=2 dropped=1\ngroupA batch1=[m1 m2] rem=0 | groupB batch1=[m1] rem=1',
     },
     code:`package main

import "fmt"

type MiniBroker struct {
	cap    int
	groups map[string][]string
}

func (b *MiniBroker) Publish(msg string) bool {
	// TODO 1：检查任意订阅组是否已达到 b.cap；若任一组满则返回 false 拒绝入队（背压保护），否则全部 append 并返回 true
	return false
}

func (b *MiniBroker) Drain(group string, limit int) []string {
	// TODO 2：从 b.groups[group] 最多取出 limit 条返回，并截断原切片保留剩余部分
	return nil
}

func main() {
	b := &MiniBroker{cap: 2, groups: map[string][]string{"A": {}, "B": {}}}
	acc, drop := 0, 0
	for _, m := range []string{"m1", "m2", "m3"} {
		if b.Publish(m) {
			acc++
		} else {
			drop++
		}
	}
	fmt.Printf("accepted=%d dropped=%d\\n", acc, drop)
	a1 := b.Drain("A", 2)
	b1 := b.Drain("B", 1)
	fmt.Printf("groupA batch1=%v rem=%d | groupB batch1=%v rem=%d\\n", a1, len(b.groups["A"]), b1, len(b.groups["B"]))
}`,
     explain:[
      {at:'package main',to:'groups map[string][]string',text:'维护按独立消费组隔离的消息缓冲区及容量保护上限。'},
      {at:'func (b *MiniBroker) Publish(',to:'return false',text:'TODO 1：发布订阅扇出进各组队列前先做容量背压核查。'},
      {at:'func (b *MiniBroker) Drain(',to:'return nil',text:'TODO 2：按下游承受上限 limit 匀速拉取消费（削峰填谷）。'},
      {at:'func main() {',to:'len(b.groups["B"]))',text:'验证扇出广播、背压保护拒绝第 3 条以及组间消费进度互不干扰。'},
     ],
     solution:{
      code:`package main

import "fmt"

type MiniBroker struct {
	cap    int
	groups map[string][]string
}

func (b *MiniBroker) Publish(msg string) bool {
	for _, q := range b.groups {
		if len(q) >= b.cap {
			return false
		}
	}
	for g := range b.groups {
		b.groups[g] = append(b.groups[g], msg)
	}
	return true
}

func (b *MiniBroker) Drain(group string, limit int) []string {
	q := b.groups[group]
	if limit > len(q) {
		limit = len(q)
	}
	out := append([]string(nil), q[:limit]...)
	b.groups[group] = q[limit:]
	return out
}

func main() {
	b := &MiniBroker{cap: 2, groups: map[string][]string{"A": {}, "B": {}}}
	acc, drop := 0, 0
	for _, m := range []string{"m1", "m2", "m3"} {
		if b.Publish(m) {
			acc++
		} else {
			drop++
		}
	}
	fmt.Printf("accepted=%d dropped=%d\\n", acc, drop)
	a1 := b.Drain("A", 2)
	b1 := b.Drain("B", 1)
	fmt.Printf("groupA batch1=%v rem=%d | groupB batch1=%v rem=%d\\n", a1, len(b.groups["A"]), b1, len(b.groups["B"]))
}`,
      explain:[
       {at:'package main',to:'return true',text:'先确认全部组未超限再原子投递给各订阅组，避免部分投递分裂。'},
       {at:'func (b *MiniBroker) Drain(',to:'return out',text:'按限定批大小滑出前段队列交付给下游。'},
       {at:'func main() {',to:'len(b.groups["B"]))',text:'运行验证输出。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 MiniBroker 的 publish 与 drain 方法。',
       '在操场运行校验输出。',
      ],
      expect:'accepted=2 dropped=1\nA=[m1, m2] rem=0 B=[m1] rem=1',
     },
     code:`import java.util.*;

public class Main {
    static final int CAP = 2;
    static final Map<String, Deque<String>> groups = Map.of("A", new ArrayDeque<>(), "B", new ArrayDeque<>());

    static boolean publish(String msg) {
        // TODO 1：任一组 size >= CAP 返回 false；否则全组入队返回 true
        return false;
    }

    static List<String> drain(String g, int limit) {
        // TODO 2：从 groups.get(g) 最多取出 limit 条
        return List.of();
    }

    public static void main(String[] args) {
        int acc = 0, drop = 0;
        for (String m : List.of("m1", "m2", "m3")) {
            if (publish(m)) acc++; else drop++;
        }
        System.out.println("accepted=" + acc + " dropped=" + drop);
        System.out.println("A=" + drain("A", 2) + " rem=" + groups.get("A").size() + " B=" + drain("B", 1) + " rem=" + groups.get("B").size());
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'return false;',text:'TODO 1：带背压检查的广播发布逻辑。'},
      {at:'static List<String> drain(',to:'return List.of();',text:'TODO 2：匀速限批消费逻辑。'},
      {at:'public static void main(',to:'groups.get("B").size());',text:'运行测试输出。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static final int CAP = 2;
    static final Map<String, Deque<String>> groups = Map.of("A", new ArrayDeque<>(), "B", new ArrayDeque<>());

    static boolean publish(String msg) {
        for (Deque<String> q : groups.values()) {
            if (q.size() >= CAP) return false;
        }
        for (Deque<String> q : groups.values()) q.addLast(msg);
        return true;
    }

    static List<String> drain(String g, int limit) {
        Deque<String> q = groups.get(g);
        List<String> out = new ArrayList<>();
        while (out.size() < limit && !q.isEmpty()) out.add(q.pollFirst());
        return out;
    }

    public static void main(String[] args) {
        int acc = 0, drop = 0;
        for (String m : List.of("m1", "m2", "m3")) {
            if (publish(m)) acc++; else drop++;
        }
        System.out.println("accepted=" + acc + " dropped=" + drop);
        System.out.println("A=" + drain("A", 2) + " rem=" + groups.get("A").size() + " B=" + drain("B", 1) + " rem=" + groups.get("B").size());
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'return true;',text:'容量校验在前防止单组溢满。'},
       {at:'static List<String> drain(',to:'return out;',text:'按组独立弹出最多 limit 条。'},
       {at:'public static void main(',to:'groups.get("B").size());',text:'验证输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 MiniBroker 的 publish 与 drain 方法。',
       '在操场运行校验输出。',
      ],
      expect:"acc=2 drop=1\nA=['m1', 'm2'] rem=0 B=['m1'] rem=1",
     },
     code:`class MiniBroker:
    def __init__(self, cap: int):
        self.cap = cap
        self.groups = {"A": [], "B": []}

    def publish(self, msg: str) -> bool:
        # TODO 1：任一组 >= self.cap 拒绝，否则全部追加
        return False

    def drain(self, group: str, limit: int) -> list[str]:
        # TODO 2：返回前 limit 条并在原队列剔除
        return []

b = MiniBroker(2)
acc = sum(1 for m in ["m1", "m2", "m3"] if b.publish(m))
print(f"acc={acc} drop={3 - acc}")
print(f"A={b.drain('A', 2)} rem={len(b.groups['A'])} B={b.drain('B', 1)} rem={len(b.groups['B'])}")`,
     explain:[
      {at:'class MiniBroker:',to:'return False',text:'TODO 1：背压保护投递。'},
      {at:'def drain(',to:'return []',text:'TODO 2：限流批消费。'},
      {at:'b = MiniBroker(2)',to:"len(b.groups['B'])}\")",text:'运行检验输出。'},
     ],
     solution:{
      code:`class MiniBroker:
    def __init__(self, cap: int):
        self.cap = cap
        self.groups = {"A": [], "B": []}

    def publish(self, msg: str) -> bool:
        if any(len(q) >= self.cap for q in self.groups.values()):
            return False
        for q in self.groups.values():
            q.append(msg)
        return True

    def drain(self, group: str, limit: int) -> list[str]:
        q = self.groups[group]
        out, self.groups[group] = q[:limit], q[limit:]
        return out

b = MiniBroker(2)
acc = sum(1 for m in ["m1", "m2", "m3"] if b.publish(m))
print(f"acc={acc} drop={3 - acc}")
print(f"A={b.drain('A', 2)} rem={len(b.groups['A'])} B={b.drain('B', 1)} rem={len(b.groups['B'])}")`,
      explain:[
       {at:'class MiniBroker:',to:'return True',text:'满队列即拦截背压，防止无边界内存溢出。'},
       {at:'def drain(',to:'return out',text:'切片分离实现按批交付。'},
       {at:'b = MiniBroker(2)',to:"len(b.groups['B'])}\")",text:'运行验证。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'mq-async-decouple-1',
   q:'电商核心下单链路后需要触发“通知短信 + 加会员积分 + 更新数仓看板”，改用 MQ 异步解耦最直接带来的收益是？',
   options:['缩短主接口响应并隔离下游故障','彻底省掉数据库的主键自增索引','自动把明文密码散列加密存储','让前端不用发网络请求直接下单'],
   why:['','订单依然需要正常主键与数据库持久化落地。','密码散列属于认证模块与消息队列无关。','用户下单前端照常需要请求服务端接口。'],
   answer:0,
   explain:'非强实时一致性副作用（通知、积分、报表）拆到异步 MQ 后，下单延时大降且积分服务临时重启也不会拖死主单成交。',
   interview:'q-4c426a32d66c1d34',
  },
  {
   id:'mq-async-decouple-2',
   q:'面对整点秒杀一瞬间涌进来的 5 万并发订单请求，而后端数据库最高每秒只能扛 3000 写入，消息队列在此扮演的关键角色叫做？',
   options:['削峰填谷缓冲冲击','无损压缩数据体积','分布式锁抢占互斥','负载均衡静态路由'],
   why:['','队列不主要靠缩压缩率解决数据库瞬时并发 IOPS 超标。','分布式锁会串行阻塞而非异步削峰。','直接按轮询把 5 万并发全转给数据库还是会把库直接打垮。'],
   answer:0,
   explain:'MQ 把 1 秒 5 万的脉冲先兜进顺写磁盘队列，后端消费者再匀速按照每秒 2500~3000 笔稳定消化，保住 DB 不被瞬时脉冲砸穿。',
  },
  {
   id:'mq-async-decouple-3',
   type:'multi',
   q:'当业务打算把一条原本简单的同步调用改造成接入独立消息队列集群时，需要额外权衡哪些新引入的复杂性？（多选）',
   options:['消息异步到达导致短暂最终一致','增加队列集群部署和监控运维面','需额外应对重复消费与消息丢失','业务吞吐上限被迫严格限制为 1'],
   why:['','','','消息队列恰恰是用来提高总吞吐的，并不会强制压低并发到 1。'],
   answers:[0,1,2],
   explain:'没有免费午餐：可用性提升的同时引入了排查链路变长、最终一致性延迟和幂等重传等治理成本，小规模低并发没必要过度上 MQ。',
  },
  {
   id:'mq-async-decouple-4',
   type:'judge',
   q:'在发布订阅（Pub-Sub）模式下，同一份 Topic 下面有“积分服务组”和“物流服务组”，只要物流组把某条消息领走处理完了，积分组就再也看不到这条消息了。',
   answer:false,
   explain:'同一消费组内（比如物流组内的 A 和 B 两台机器）之间竞争互斥；而**不同消费组之间相互独立**，每个组各自拥有全量消息消费游标。',
  },
  {
   id:'mq-async-decouple-5',
   type:'fill',
   q:'用户支付完成后希望“立刻页面返回已付款”，后续慢慢给物流、发票、风控发事件，最常用的异步设计思想是核心同步与次要副作用 ____。',
   accepted:['解耦','异步解耦'],
   explain:'分清“必须同步给出结果的主路径”与“可容忍几百毫秒滞后的副路径”，是架构切分的第一步。',
  },
  {
   id:'mq-async-decouple-6',
   q:'消费组发现自己消费太慢、消息在磁盘堆了几百万条（消费积压严重）而下游数据库又不敢硬打，除了优化 SQL 还常用什么架构兜底？',
   options:['限批匀速消费或临时扩容从片','把整个消息队列数据直接清空','把请求改为死循环每微秒重试一次','在代码里写 sleep(60000) 再丢弃'],
   why:['','清空队列等于直接丢失全部线上真实订单通知和流水。','死循环微秒重打会把原本垂死的下游彻底踏平。','盲目休眠后直接丢弃同样造成严重资损。'],
   answer:0,
   explain:'短期止血：修复慢消费 Bug + 临时加机器/加并发分片快速泄洪（或者先转储非核心日志分批回放），绝对不能直接暴力丢弃核心交易消息。',
  },
  {
   id:'mq-async-decouple-7',
   type:'short',
   q:'什么场景适合点对点并发消费，什么场景必须拆分出多个独立的 Consumer Group 发布订阅？举例说明。',
   reference:'同一业务想提高横向并发吞吐时（例如“发短信服务部署 5 台实例一起分摊处理 10 万条短信发送任务”），5 台机器必须加入同一个 Consumer Group 协同分片，避免一个用户连收 5 条一模一样短信。而当同一笔“订单支付成功”事件需要同时驱动“加积分”、“开电子发票”和“通知仓库拣货”三个互不依赖的子系统时，三方应该使用彼此独立的三个 Consumer Group，各自完整消费全量事件并独立维护自己的进度。',
   points:['同业务多实例加同一个 Group 负载均衡避免重复','不同下游系统各自独立 Consumer Group 互不抢食','各自维护消费 Offset 互不连坐阻塞'],
   explain:'组内负载均衡（防重）、组间独立广播（解耦），这一句话统领主流 MQ 设计。',
  },
  {
   id:'mq-async-decouple-8',
   type:'code',
   q:'请编写队列积压告警估算器 BacklogETA：当前待消费积压量为 lag 条，最近采样周期内每秒净入队 rateIn 条、消费者每秒处理 rateOut 条。若无法追平（rateOut <= rateIn 且 lag > 0）返回 -1 表示持续恶化；否则返回追平积压所需的向上取整整数秒数。',
   code:`// TODO: 计算消费积压追平所需秒数`,
   reference:`func BacklogETA(lag, rateIn, rateOut int) int {
	if lag <= 0 {
		return 0
	}
	net := rateOut - rateIn
	if net <= 0 {
		return -1
	}
	return (lag + net - 1) / net
}`,
   references:{
    go:`func BacklogETA(lag, rateIn, rateOut int) int {
	if lag <= 0 {
		return 0
	}
	net := rateOut - rateIn
	if net <= 0 {
		return -1
	}
	return (lag + net - 1) / net
}`,
    java:`int backlogEta(int lag, int rateIn, int rateOut) {
    if (lag <= 0) return 0;
    int net = rateOut - rateIn;
    if (net <= 0) return -1;
    return (lag + net - 1) / net;
}`,
    python:`def backlog_eta(lag: int, rate_in: int, rate_out: int) -> int:
    if lag <= 0:
        return 0
    net = rate_out - rate_in
    if net <= 0:
        return -1
    return (lag + net - 1) // net`,
   },
   points:['lag <= 0 立即返回 0','净消解速率 net <= 0 说明永远追不上返回 -1 报警','整数向上取整公式 (lag + net - 1) / net'],
   explain:'监控台通过 `(lag + net - 1) / net` 一眼就能预估扩容之后还需要几分钟才能把堆积泄干净。',
  },
 ],
};

export const mqReliability:AiLevel={
 id:'mq-reliability',
 title:'消息不丢、幂等消费与死信队列实战',
 summary:'全链路三段防丢（Producer ACK/Broker 落盘/手动 ACK）、幂等防重与 DLQ 隔离毒丸',
 lessons:[
  {
   title:'消息怎么确保不丢？一条路径上藏着三个“丢消息”断点',
   body:'任何环节出岔子都会丢数据，必须逐一封堵三处断点：\n一、**生产者 → Broker（发丢了）**：发消息不能“Fire and Forget 盲发”。必须等待 Broker 返回确认回调 ACK；发失败自动重发，如果连数据库改状态+发消息都要绑定成功，用**本地事务消息表 + 定时扫表补偿**；\n二、**Broker 内部（断电丢了）**：开启**持久化落盘**与**多副本同步确认**（如 Kafka `acks=all` + `min.insync.replicas=2`），主节点挂了从副本里也有全量数据；\n三、**Broker → 消费者（没跑完就提交了）**：千万别“一拿到消息就先自动回 ACK”，要是业务逻辑才跑一半进程崩溃了，消息就凭空蒸发！必须等落库事务彻底成功之后，再**手动提交 ACK / Offset**。',
  },
  {
   title:'既然能重传保不丢，就必然会发重：消费端必须做到“幂等性” + 死信隔离',
   body:'工程界几乎做不到纯粹的零重零丢“Exactly-Once 网络语义”，业界铁律是 **At-Least-Once（至少送达一次不丢）+ Consumer 业务幂等（重复消费也不错乱）**！\n常用幂等防重法：\n1) 数据库唯一索引防重（用全局业务流水 `event_id` 建 `UNIQUE KEY`）；\n2) 状态机 CAS 条件更新（如 `UPDATE orders SET status=\'PAID\' WHERE id=? AND status=\'PENDING\'`）；\n3) Redis `SETNX event_id 1 EX 3600`。\n如果有一条格式永远不对的“毒丸消息”（Poison Pill）连续失败重试了 3~5 次还卡死？果断挪进**死信队列（Dead-Letter Queue, DLQ）**隔离报警，让正常大部队畅通前进！',
   code:`// 可靠消费伪代码标准顺序：
// 1. 检查幂等 key (event_id) 是否已成功处理过 -> 已处理直接 Ack 返回！
// 2. 执行业务写库；若可恢复异常则 Retry++ 稍后重放；若超 maxRetries 转入 DLQ 报警
// 3. 写库彻底成功 -> 记录幂等标记 -> 最后手写 Ack 提交位点！`,
   explain:[
    {at:'// 1. 检查幂等 key',text:'应对网络重发和 Rebalance 导致的重复投递，确保同一笔发券或加款消息跑一万次也只生效 1 次。'},
    {at:'// 2. 执行业务写库',text:'遇到格式损坏的毒丸消息超最大重试次数即挪入死信队列 DLQ，别堵死后面几万条正常数据。'},
    {at:'// 3. 写库彻底成功',text:'只有落盘真正落袋为安，才敢发出最后一个 Manual Ack 提交游标。'},
   ],
  },
  {
   title:'自己动手写：一个含去重幂等 + 重试上限转入死信队列（DLQ）的消费者',
   body:'按你选的语言补全 ReliableConsumer：每次处理 Msg{id, payload, attempt}：若已出现在 processed 集合里直接 Ack 跳过（幂等）；否则执行 handle（若 payload=="bad" 模拟报错），失败次数 < maxRetry 退回重试队列，达到上限投入 dlq 队列避免卡死整组。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 ProcessAll：先幂等判重，再试跑 handler，失败计数超限打入 DLQ，成功记录进 processed 并 Ack。',
       '在操场运行校验重复投递与毒丸死信隔离效果。',
      ],
      expect:'applied=[e1 e2] acked=3 dlq=[bad1]',
     },
     code:`package main

import "fmt"

type Msg struct {
	ID, Body string
	Attempt  int
}

type Consumer struct {
	MaxRetry  int
	Processed map[string]bool
	Applied   []string
	Acked     int
	DLQ       []string
}

func (c *Consumer) ProcessBatch(queue []Msg) {
	for len(queue) > 0 {
		m := queue[0]
		queue = queue[1:]
		// TODO 1：若 c.Processed[m.ID] 为真，幂等命中，只 c.Acked++ 并 continue
		// TODO 2：若 m.Body == "poison" 模拟处理失败：Attempt++；若 Attempt >= MaxRetry 进 c.DLQ，否则 append 回 queue 尾部重试
		// TODO 3：正常执行成功：标记 c.Processed[m.ID]=true、c.Applied 追加 ID、c.Acked++
		_ = m
	}
}

func main() {
	c := &Consumer{MaxRetry: 2, Processed: map[string]bool{}}
	c.ProcessBatch([]Msg{
		{ID: "e1", Body: "ok"},
		{ID: "e1", Body: "ok"}, // 网络重放重复包
		{ID: "bad1", Body: "poison"},
		{ID: "e2", Body: "ok"},
	})
	fmt.Printf("applied=%v acked=%d dlq=%v\\n", c.Applied, c.Acked, c.DLQ)
}`,
     explain:[
      {at:'package main',to:'DLQ       []string',text:'维护已消费幂等表、生效流水、确认数与死信隔离名单。'},
      {at:'func (c *Consumer) ProcessBatch(',to:'_ = m',text:'TODO：完成幂等去重、有限次重试回队与毒丸入死信队列。'},
      {at:'func main() {',to:'c.DLQ)',text:'输入含重复 e1 与毒丸消息 bad1，校验 e1 仅执行 1 次、bad1 入死信不影响 e2。'},
     ],
     solution:{
      code:`package main

import "fmt"

type Msg struct {
	ID, Body string
	Attempt  int
}

type Consumer struct {
	MaxRetry  int
	Processed map[string]bool
	Applied   []string
	Acked     int
	DLQ       []string
}

func (c *Consumer) ProcessBatch(queue []Msg) {
	for len(queue) > 0 {
		m := queue[0]
		queue = queue[1:]
		if c.Processed[m.ID] {
			c.Acked++
			continue
		}
		if m.Body == "poison" {
			m.Attempt++
			if m.Attempt >= c.MaxRetry {
				c.DLQ = append(c.DLQ, m.ID)
			} else {
				queue = append(queue, m)
			}
			continue
		}
		c.Processed[m.ID] = true
		c.Applied = append(c.Applied, m.ID)
		c.Acked++
	}
}

func main() {
	c := &Consumer{MaxRetry: 2, Processed: map[string]bool{}}
	c.ProcessBatch([]Msg{
		{ID: "e1", Body: "ok"},
		{ID: "e1", Body: "ok"},
		{ID: "bad1", Body: "poison"},
		{ID: "e2", Body: "ok"},
	})
	fmt.Printf("applied=%v acked=%d dlq=%v\\n", c.Applied, c.Acked, c.DLQ)
}`,
      explain:[
       {at:'package main',to:'continue',text:'已处理 ID 再次收到立刻直接 Ack 消除重复，保业务幂等。'},
       {at:'if m.Body == "poison" {',to:'c.Acked++',text:'失败消息重排队一次仍不通过立即进 DLQ 剥离报警，后面的正常消息 e2 继续顺利完成。'},
       {at:'func main() {',to:'c.DLQ)',text:'运行验证输出。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 processBatch 实现幂等判重与死信隔离。',
       '在操场运行校验输出。',
      ],
      expect:'applied=[e1, e2] acked=3 dlq=[bad1]',
     },
     code:`import java.util.*;

public class Main {
    static class Msg {
        String id, body; int attempt;
        Msg(String i, String b) { id = i; body = b; }
    }

    public static void main(String[] args) {
        Set<String> processed = new HashSet<>();
        List<String> applied = new ArrayList<>(), dlq = new ArrayList<>();
        int acked = 0, maxRetry = 2;
        Deque<Msg> q = new ArrayDeque<>(List.of(
            new Msg("e1", "ok"), new Msg("e1", "ok"), new Msg("bad1", "poison"), new Msg("e2", "ok")
        ));
        // TODO：循环处理 q，维护 processed 幂等、poison 达 maxRetry 入 dlq、正常记 applied 与 acked
        System.out.println("applied=" + applied + " acked=" + acked + " dlq=" + dlq);
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'new Msg("e2", "ok")',text:'初始化幂等集合、结果收集及含重复与坏包的队列。'},
      {at:'// TODO：',to:'System.out.println("applied="',text:'TODO：补齐幂等跳过、重试回队、死信踢出及正常提交循环。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static class Msg {
        String id, body; int attempt;
        Msg(String i, String b) { id = i; body = b; }
    }

    public static void main(String[] args) {
        Set<String> processed = new HashSet<>();
        List<String> applied = new ArrayList<>(), dlq = new ArrayList<>();
        int acked = 0, maxRetry = 2;
        Deque<Msg> q = new ArrayDeque<>(List.of(
            new Msg("e1", "ok"), new Msg("e1", "ok"), new Msg("bad1", "poison"), new Msg("e2", "ok")
        ));
        while (!q.isEmpty()) {
            Msg m = q.pollFirst();
            if (processed.contains(m.id)) { acked++; continue; }
            if ("poison".equals(m.body)) {
                if (++m.attempt >= maxRetry) dlq.add(m.id);
                else q.addLast(m);
                continue;
            }
            processed.add(m.id);
            applied.add(m.id);
            acked++;
        }
        System.out.println("applied=" + applied + " acked=" + acked + " dlq=" + dlq);
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'while (!q.isEmpty()) {',text:'依次出队检查。'},
       {at:'Msg m = q.pollFirst();',to:'System.out.println("applied="',text:'幂等拦截重放，毒丸重试上限后移出主队列送进 DLQ 人工/独立处理。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 process_batch 函数完成去重、重试和死信隔离。',
       '在操场运行校验输出。',
      ],
      expect:"applied=['e1', 'e2'] acked=3 dlq=['bad1']",
     },
     code:`def process_batch(queue: list[dict], max_retry: int):
    processed, applied, dlq, acked = set(), [], [], 0
    # TODO：循环弹出处理 dict(id, body, attempt)，支持幂等跳过、poison 转 dlq
    return applied, acked, dlq

q = [{"id": "e1", "body": "ok", "attempt": 0}, {"id": "e1", "body": "ok", "attempt": 0},
     {"id": "bad1", "body": "poison", "attempt": 0}, {"id": "e2", "body": "ok", "attempt": 0}]
a, k, d = process_batch(q, 2)
print(f"applied={a} acked={k} dlq={d}")`,
     explain:[
      {at:'def process_batch(',to:'return applied, acked, dlq',text:'TODO：循环消费、去重和隔离毒丸消息。'},
      {at:'q = [',to:'print(f"applied={a} acked={k} dlq={d}")',text:'验证输出。'},
     ],
     solution:{
      code:`def process_batch(queue: list[dict], max_retry: int):
    processed, applied, dlq, acked = set(), [], [], 0
    while queue:
        m = queue.pop(0)
        if m["id"] in processed:
            acked += 1
            continue
        if m["body"] == "poison":
            m["attempt"] += 1
            if m["attempt"] >= max_retry:
                dlq.append(m["id"])
            else:
                queue.append(m)
            continue
        processed.add(m["id"])
        applied.append(m["id"])
        acked += 1
    return applied, acked, dlq

q = [{"id": "e1", "body": "ok", "attempt": 0}, {"id": "e1", "body": "ok", "attempt": 0},
     {"id": "bad1", "body": "poison", "attempt": 0}, {"id": "e2", "body": "ok", "attempt": 0}]
a, k, d = process_batch(q, 2)
print(f"applied={a} acked={k} dlq={d}")`,
      explain:[
       {at:'def process_batch(',to:'return applied, acked, dlq',text:'去重不漏判、多次报错进 DLQ 保护主消费通路顺畅。'},
       {at:'q = [',to:'print(f"applied={a} acked={k} dlq={d}")',text:'运行验证。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'mq-reliability-1',
   q:'为了防止“消费者刚领走消息还没落库自己就意外崩溃宕机，结果消息彻底蒸发”，在消费端配置上关键要改为？',
   options:['落库彻底成功后再手动 Ack','拉取之前就预先提交自动 Ack','把消息队列设置成内存非持久化','关闭一切异常重连与重试设置'],
   why:['','一收就自动 Ack 正是导致“人死消丢”的典型配置坑。','纯内存队列重启全丢，更加危险。','不重试会让偶发网络闪烁永久丢业务消息。'],
   answer:0,
   explain:'将 Auto-Commit 改为在本地数据库事务完全提交成功后手工发送 Manual Ack / Commit Offset，宁可重启后重复收一次也不漏单。',
   interview:'q-e50ed379a12e63dd',
  },
  {
   id:'mq-reliability-2',
   q:'消息队列几乎都默认提供 At-Least-Once（不丢但可能因重传而发重）保证；作为发券或账户记账下游，防止同一笔事件重放导致多发钱，核心靠？',
   options:['靠业务唯一键实现消费端幂等','靠前端弹提示框让客户别重复看','靠管理员每天凌晨手工删数据库','直接拒绝所有重投过来的重试消息'],
   why:['','前端无法控制后端消息中间件的内部网络重投。','手工删库既延迟又高风险，根本拦不住实时多发资损。','消费端不知道某条消息是“第一遍补发”还是“第二遍重放”，直接拒收会真丢单，应按 event_id 查表判重后放过。'],
   answer:0,
   explain:'使用全局事件 ID 建数据库唯一索引或业务前置状态约束（CAS），让任何重放消息只首次生效、后续重放静默幂等返回 Ack。',
   interview:'q-e6c72f010b0cee81',
  },
  {
   id:'mq-reliability-3',
   type:'multi',
   q:'如果一条因为数据格式畸形永远解析失败的消息卡在消费队列头里反复报错重试阻塞大部队，引入死信队列（DLQ）能带来什么好处？（多选）',
   options:['把毒丸消息移出主通路保正常消费','独立告警方便人工定位和订正数据','避免无限死循环重试打满磁盘日志','无需任何代码就能自动猜对坏字段'],
   why:['','','','死信队列只是负责隔离异常、保留现场和告警提醒，并不能替业务凭空修好损毁的原始字段。'],
   answers:[0,1,2],
   explain:'有限次数（如 3 次）失败立即旁路挪进 DLQ，既保住了正常流水的 SLA，又完整保存了出错现场等待人工复盘重放。',
   interview:'q-79e3ddc50f8c1d3d',
  },
  {
   id:'mq-reliability-4',
   type:'judge',
   q:'只要消息生产者开启了同步确认等待 ACK，即使下游消息 Broker 没有把数据多副本同步写到磁盘，也照样百分百防住服务器断电丢失。',
   answer:false,
   explain:'防丢是一个整条链路问题（Producer 确认 -> Broker 持久化与多副本落盘 -> Consumer 手动确认）。Broker 收到但只存单机易失内存里，一断电照样全丢。',
  },
  {
   id:'mq-reliability-5',
   type:'fill',
   q:'在分布式系统里，不管同一条消息重复送达执行 1 次还是 10 次，最终对外产生业务效果都跟恰好执行 1 次完全等价的特性叫做 ____ 性。',
   accepted:['幂等','幂等性','idempotent','Idempotent'],
   explain:'把“唯一事件 ID 判重”和“状态机条件更新”刻进消费逻辑里，才能放心拥抱高可用网络重试。',
  },
  {
   id:'mq-reliability-6',
   q:'订单在本地 MySQL 刚修改为已支付，紧接着调用 MQ 发送消息时因为 MQ 瞬间断网报错了，怎么彻底根治“库改好了消息没发出去”的不一致？',
   options:['本地事务表同事务落地后定时补推','干脆先把 MQ 彻底删掉只写数据库','等用户投诉到客服后再人工补发','在数据库表字段里开启随机休眠等待'],
   why:['','丢掉异步系统就无法触达下游积分与履约服务。','被动等用户投诉是严重生产质量事故。','数据库休眠无助于 MQ 网络恢复和状态一致性。'],
   answer:0,
   explain:'本地消息表（Transactional Outbox）在写业务表同一本地 DB 事务里顺便插一条 outbox 待发记录，保证同生共死，再由独立扫表任务（或 CDC）稳稳推给 MQ 并标已发。',
   interview:'q-c9408c92e3b633e8',
  },
  {
   id:'mq-reliability-7',
   type:'short',
   q:'列出构建“高可靠零丢消息通路”从发送端、Broker 端到消费端各自必须打卡的一条防线。',
   reference:'1) 发送端（Producer）：使用同步发送/确认回调机制确认 Broker 收到 ACK，失败则本地重发或借助数据库本地事务消息表（Outbox）定时补偿；2) 存储端（Broker）：开启消息刷盘持久化以及至少两副本确认（例如 Kafka acks=all 配合 min.insync.replicas>=2）；3) 消费端（Consumer）：关闭一拉就自动提交，严格在本地业务事务提交成功后手动提交 ACK/Offset，并做好唯一 ID 幂等防御。',
   points:['Producer 确认回执 + Outbox 本地消息表防半路发丢','Broker 持久化多副本 acks=all 防单机挂掉丢失','Consumer 关闭自动提交，落库成功后手动 Ack 并兜底幂等'],
   explain:'三段缺一环就可能在特定极小概率断电或崩溃瞬间漏单。',
  },
  {
   id:'mq-reliability-8',
   type:'code',
   q:'请编写幂等消费者守卫 IdempotentApply：传入已生效记录集合 seen、事件 ID、以及业务状态回调函数 apply()；若 seen 已存在则直接跳过返回 false（无需重复执行）；否则尝试运行 apply()，仅当返回无误时将事件记入 seen 并返回 true，若报错则绝不记入 seen（保留下次重试机会）。',
   code:`// TODO: 实现报错不污染幂等集合的安全消费防重`,
   reference:`func IdempotentApply(seen map[string]bool, eventID string, apply func() error) (bool, error) {
	if seen[eventID] {
		return false, nil
	}
	if err := apply(); err != nil {
		return false, err
	}
	seen[eventID] = true
	return true, nil
}`,
   references:{
    go:`func IdempotentApply(seen map[string]bool, eventID string, apply func() error) (bool, error) {
	if seen[eventID] {
		return false, nil
	}
	if err := apply(); err != nil {
		return false, err
	}
	seen[eventID] = true
	return true, nil
}`,
    java:`boolean idempotentApply(Set<String> seen, String eventId, java.util.function.BooleanSupplier apply) {
    if (seen.contains(eventId)) return false;
    if (!apply.getAsBoolean()) throw new RuntimeException("apply failed");
    seen.add(eventId);
    return true;
}`,
    python:`def idempotent_apply(seen: set[str], event_id: str, apply) -> bool:
    if event_id in seen:
        return False
    apply()
    seen.add(event_id)
    return True`,
   },
   points:['先查 seen 已存在安全退出','若业务回调抛错绝不写入 seen，以免吞掉失败导致消息永远无法重试','仅成功完成后落库/登记幂等键'],
   explain:'最致命的坑之一就是在刚收到消息就急着 `SETNX` 占位但没在异常 catch 里删掉——结果业务执行出错了，下一次重试进来却以为自己已经做完了直接跳过！',
  },
 ],
};
