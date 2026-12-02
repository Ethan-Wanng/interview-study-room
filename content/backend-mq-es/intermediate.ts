import type {AiLevel} from '../journey';

export const mqOrderDelay:AiLevel={
 id:'mq-order-delay',
 title:'局部有序消息、延迟队列与定时补偿',
 summary:'按业务 Key 哈希路由固定 Partition 保证局部有序、时间轮/ZSet 延迟任务实战',
 lessons:[
  {
   title:'全局有序太慢！怎么优雅实现同一笔订单的“局部严格有序”？',
   body:'假如用户下单先发了“创建订单”，0.1 秒后又付完发了“支付订单”，最后申请退货发了“取消订单”。如果三条消息随机散落进 3 个不同队列被 3 个消费者并行跑，万一“取消订单”比“创建订单”先到就彻底乱套了。\n如果全系统只开 1 个队列 1 台机器消费，全局有序了但并发吞吐直接变成几百上千极差。\n正解是**分区局部有序（Partition Key Sharding）**：\n一、发消息时把 **`order_id`（或 `user_id`）哈希取模算入同一个固定 Partition / Queue**，因此同一订单的全部状态事件必定乖乖排在同一个分区内 FIFO 先入先出；\n二、消费端**每个分区同一时刻只允许一个单线程顺次消化**（注意：如果单个单线程内部又丢进多线程协程池去异步跑，序就又乱了！）。',
  },
  {
   title:'订单 15 分钟未支付自动关单：延迟队列怎么实现？',
   body:'每秒全表扫一次 `SELECT * FROM orders WHERE status=\'WAIT\' AND created_at < NOW()-15m`？数据量上百万会把数据库直接拖死！\n主流异步延迟方案有三种：\n一、**RabbitMQ DLX（TTL + 死信交换机）** / RocketMQ 原生多级延迟或任意秒定时消息；\n二、**Redis ZSet 延迟队列**：下单时 `ZADD delay:close_order (now + 900) orderId`，后台协程定时 `ZRANGEBYSCORE` 扫当前到期任务并原子移除消费；\n三、**时间轮（Timing Wheel）**：O(1) 推进刻度，适合超大规模低内存延迟定时调度（如 Netty/Kafka 内部超时控制）。\n记住：**超时关单触发时也要先查或 CAS 检查一下订单是不是已经在上一毫秒刚好完成支付**，避免“刚付完款被关单”！',
   code:`// 按 Key 取模定向投放至固定分区保证局部有序
partIdx := hash(orderID) % numPartitions
broker.SendToPartition(partIdx, event)`,
   explain:[
    {at:'partIdx := hash(orderID)',text:'同一个 orderID 的创建/付款/退款事件算出来的 partIdx 完全一致，必定进同一个分区排队。'},
    {at:'broker.SendToPartition(',text:'不同订单之间依然均匀铺开到全部 Partition 并行跑，既保了每笔单的顺序又不丢并发吞吐！'},
   ],
  },
  {
   title:'自己动手写：一个局部有序分片器 + Redis 风格 ZSet 延迟队列',
   body:'按你选的语言补全 ShardedDelayMQ：1) 按 Sharding Key 哈希分片投递，保证同 Key 事件严格按写入次序消费；2) PollDue(now) 从按 triggerAt 排序的延迟任务列表中安全弹出到期项触发。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 RoutePartition 与 PollDue：确定按 key 取模的有序分区下标，以及弹出所有 triggerAt <= now 的到期延迟事件。',
       '在操场运行校验同订单有序落盘与定时先后出队效果。',
      ],
      expect:'order-1 -> [created paid closed] (all on same partition)\ndue@100=[o1 o2] rem=1',
     },
     code:`package main

import (
	"fmt"
	"sort"
)

type DelayTask struct {
	ID        string
	TriggerAt int64
}

func PartitionOf(key string, parts int) int {
	h := 0
	for i := 0; i < len(key); i++ {
		h = h*31 + int(key[i])
	}
	if h < 0 {
		h = -h
	}
	return h % parts
}

func PollDue(tasks *[]DelayTask, now int64) []string {
	// TODO：把 *tasks 按 TriggerAt 升序（相同则按 ID 升序）排列，弹出所有 TriggerAt <= now 的任务 ID 并留存未到期的
	_ = sort.Slice
	return nil
}

func main() {
	parts := make([][]string, 4)
	p := PartitionOf("order-1", 4)
	for _, ev := range []string{"created", "paid", "closed"} {
		parts[PartitionOf("order-1", 4)] = append(parts[p], ev)
	}
	fmt.Printf("order-1 -> %v (all on same partition)\\n", parts[p])

	tasks := []DelayTask{{ID: "o2", TriggerAt: 100}, {ID: "o3", TriggerAt: 150}, {ID: "o1", TriggerAt: 90}}
	due := PollDue(&tasks, 100)
	fmt.Printf("due@100=%v rem=%d\\n", due, len(tasks))
}`,
     explain:[
      {at:'package main',to:'return h % parts',text:'对业务实体 Key 计算确定性哈希分区，确保同一实体始终落入单一序列。'},
      {at:'func PollDue(',to:'return nil',text:'TODO：按到期时间戳从小到大消费已到期任务（模拟 ZRANGEBYSCORE）。'},
      {at:'func main() {',to:'len(tasks))',text:'验证同单事件严格进同分区排队，及 t=100 时刻恰好弹出 o1、o2 保留未来 o3。'},
     ],
     solution:{
      code:`package main

import (
	"fmt"
	"sort"
)

type DelayTask struct {
	ID        string
	TriggerAt int64
}

func PartitionOf(key string, parts int) int {
	h := 0
	for i := 0; i < len(key); i++ {
		h = h*31 + int(key[i])
	}
	if h < 0 {
		h = -h
	}
	return h % parts
}

func PollDue(tasks *[]DelayTask, now int64) []string {
	list := *tasks
	sort.Slice(list, func(i, j int) bool {
		if list[i].TriggerAt != list[j].TriggerAt {
			return list[i].TriggerAt < list[j].TriggerAt
		}
		return list[i].ID < list[j].ID
	})
	var due []string
	cut := 0
	for cut < len(list) && list[cut].TriggerAt <= now {
		due = append(due, list[cut].ID)
		cut++
	}
	*tasks = list[cut:]
	return due
}

func main() {
	parts := make([][]string, 4)
	p := PartitionOf("order-1", 4)
	for _, ev := range []string{"created", "paid", "closed"} {
		parts[PartitionOf("order-1", 4)] = append(parts[p], ev)
	}
	fmt.Printf("order-1 -> %v (all on same partition)\\n", parts[p])

	tasks := []DelayTask{{ID: "o2", TriggerAt: 100}, {ID: "o3", TriggerAt: 150}, {ID: "o1", TriggerAt: 90}}
	due := PollDue(&tasks, 100)
	fmt.Printf("due@100=%v rem=%d\\n", due, len(tasks))
}`,
      explain:[
       {at:'package main',to:'return h % parts',text:'相同 Sharding Key 确定性映射到同一分区号，消除并发跨区乱序。'},
       {at:'func PollDue(',to:'return due',text:'排序并截断取出所有已到期事件 ID，剩余未到期部分保留待后续检查。'},
       {at:'func main() {',to:'len(tasks))',text:'运行验证。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 partitionOf 与 pollDue 实现有序路由及到期弹出。',
       '在操场运行校验输出。',
      ],
      expect:'order-1=[created, paid, closed]\ndue@100=[o1, o2] rem=1',
     },
     code:`import java.util.*;

public class Main {
    record Task(String id, long at) {}

    static int partitionOf(String key, int parts) {
        return Math.floorMod(key.hashCode(), parts);
    }

    static List<String> pollDue(List<Task> tasks, long now) {
        // TODO：排序并移除返回所有 at <= now 的 id
        return List.of();
    }

    public static void main(String[] args) {
        List<List<String>> parts = new ArrayList<>();
        for (int i = 0; i < 4; i++) parts.add(new ArrayList<>());
        int p = partitionOf("order-1", 4);
        for (String ev : List.of("created", "paid", "closed")) parts.get(partitionOf("order-1", 4)).add(ev);
        System.out.println("order-1=" + parts.get(p));

        List<Task> q = new ArrayList<>(List.of(new Task("o2", 100), new Task("o3", 150), new Task("o1", 90)));
        System.out.println("due@100=" + pollDue(q, 100) + " rem=" + q.size());
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'return List.of();',text:'TODO：按到期时间戳排序收集所有 TriggerAt <= now 的元素并从列表移出。'},
      {at:'public static void main(',to:'System.out.println("due@100="',text:'校验局部有序分区投递和定时队列过滤。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    record Task(String id, long at) {}

    static int partitionOf(String key, int parts) {
        return Math.floorMod(key.hashCode(), parts);
    }

    static List<String> pollDue(List<Task> tasks, long now) {
        tasks.sort(Comparator.comparingLong(Task::at).thenComparing(Task::id));
        List<String> due = new ArrayList<>();
        Iterator<Task> it = tasks.iterator();
        while (it.hasNext()) {
            Task t = it.next();
            if (t.at() > now) break;
            due.add(t.id());
            it.remove();
        }
        return due;
    }

    public static void main(String[] args) {
        List<List<String>> parts = new ArrayList<>();
        for (int i = 0; i < 4; i++) parts.add(new ArrayList<>());
        int p = partitionOf("order-1", 4);
        for (String ev : List.of("created", "paid", "closed")) parts.get(partitionOf("order-1", 4)).add(ev);
        System.out.println("order-1=" + parts.get(p));

        List<Task> q = new ArrayList<>(List.of(new Task("o2", 100), new Task("o3", 150), new Task("o1", 90)));
        System.out.println("due@100=" + pollDue(q, 100) + " rem=" + q.size());
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'return due;',text:'使用 Math.floorMod 避免负数哈希，到期扫描后迭代安全删除。'},
       {at:'public static void main(',to:'System.out.println("due@100="',text:'运行输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 poll_due 函数弹出到期延迟事件。',
       '在操场运行校验输出。',
      ],
      expect:"order-1=['created', 'paid', 'closed']\ndue=['o1', 'o2'] rem=1",
     },
     code:`def partition_of(key: str, parts: int) -> int:
    return sum(ord(c) for c in key) % parts

def poll_due(tasks: list[tuple[int, str]], now: int) -> list[str]:
    # TODO：按到期时间排序弹出所有 <= now 的 id 并原地更新 tasks
    return []

parts = [[] for _ in range(4)]
p = partition_of("order-1", 4)
for ev in ["created", "paid", "closed"]:
    parts[partition_of("order-1", 4)].append(ev)
print("order-1=" + str(parts[p]))

q = [(100, "o2"), (150, "o3"), (90, "o1")]
print("due=" + str(poll_due(q, 100)), "rem=" + str(len(q)))`,
     explain:[
      {at:'def partition_of(',to:'return []',text:'TODO：按到期时间戳排序弹出已到期项目。'},
      {at:'parts = [',to:'print("due="',text:'验证分区有序和延迟触发。'},
     ],
     solution:{
      code:`def partition_of(key: str, parts: int) -> int:
    return sum(ord(c) for c in key) % parts

def poll_due(tasks: list[tuple[int, str]], now: int) -> list[str]:
    tasks.sort()
    due = [tid for at, tid in tasks if at <= now]
    tasks[:] = [(at, tid) for at, tid in tasks if at > now]
    return due

parts = [[] for _ in range(4)]
p = partition_of("order-1", 4)
for ev in ["created", "paid", "closed"]:
    parts[partition_of("order-1", 4)].append(ev)
print("order-1=" + str(parts[p]))

q = [(100, "o2"), (150, "o3"), (90, "o1")]
print("due=" + str(poll_due(q, 100)), "rem=" + str(len(q)))`,
      explain:[
       {at:'def partition_of(',to:'return due',text:'筛选并原地保留未到期部分。'},
       {at:'parts = [',to:'print("due="',text:'验证输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'mq-order-delay-1',
   q:'在保证同一笔订单的“创建 -> 支付 -> 发货”事件按先后顺序落库，同时又不把全站并发降为单机单线程，工程标准做法是？',
   options:['用订单号算模进固定单一分区','在每个客户端上强迫倒数三十秒','放弃消息队列全用人工邮件核对','把全站消息全部发进同一单区队列'],
   why:['','倒计时等待不仅延迟极高，在多实例下依然会因为不同耗时发生乱序。','无法支撑互联网实时自动履约系统。','全站退化成单分区会让千万业务丧失水平横向扩展吞吐能力。'],
   answer:0,
   explain:'将 Sharding Key（如 order_id）哈希路由进同一 Partition 且由单个消费线程顺次拉取，兼顾了同一订单的严格时序和不同订单的高并发扩展。',
   interview:'q-cab215c3ebd54bc6',
  },
  {
   id:'mq-order-delay-2',
   q:'虽然“创建、支付、取消”已经按 order_id 进了同一个 Partition，但消费者从这个分区一口气拉出三条消息后丢进内部 8 线程并发池处理，结果依然可能？',
   options:['在消费者内存池内再次乱序完成','把消息的字体颜色变成半透明白','让数据库触发器主动删掉系统日志','强制让磁盘容量自动扩大四倍空间'],
   why:['','线程调度与终端显示字体颜色无关。','多线程执行先后不改变数据库已有触发器内容。','与物理磁盘容量大小毫不相干。'],
   answer:0,
   explain:'一旦离开单一顺序消费线程撒进多 Worker 协程/线程池，快慢线程交叉就会前脚“取消”跑赢“创建”！需要严格按Key分内存队列分别串行跑。',
  },
  {
   id:'mq-order-delay-3',
   type:'multi',
   q:'业务要做“下单 15 分钟未付款自动关闭订单”，以下哪些是比每秒全表扫数据库更合理的工程方案？（多选）',
   options:['利用 Redis ZSet 存到期时间戳','利用 MQ 的延迟消息或死信队列','用后台批处理每秒扫千万全表行数','在用户浏览页面里用 JS 倒计时搞定'],
   why:['','','每秒扫千万行全表会直接拖死数据库 IO。','用户下单后可能直接锁屏杀掉 App 或关掉浏览器，前端定时器不可信且极易失效。'],
   answers:[0,1],
   explain:'延迟队列与 Redis ZSet 按 score 轮询（或时间轮）都能优雅替代伤库的周期全表扫描，最后关单前记得加数据库乐观 CAS 状态检查。',
   interview:'q-a8b7c63e068c6143',
  },
  {
   id:'mq-order-delay-4',
   type:'judge',
   q:'触发 15 分钟超时自动关单的延迟消息刚到点准备更新数据库关单时，直接强制 `UPDATE orders SET status = CLOSED WHERE id = ?` 即可，不用判断当前状态是不是还是 WAIT_PAY。',
   answer:false,
   explain:'千万不能无条件覆盖！用户万一就在 14 分 59 秒零点几毫秒前刚好付款成功了，无条件覆盖会把已付款订单直接关单引发严重资损，必须加 `AND status = WAIT_PAY`。',
  },
  {
   id:'mq-order-delay-5',
   type:'fill',
   q:'像 Netty 的 HashedWheelTimer 以及 Kafka 内部大量超时任务管理那样，用一个固定刻度环形数组按嘀嗒指针推进从而实现 O(1) 插入超时任务的结构叫 ____（时间轮）。',
   accepted:['时间轮','TimingWheel','Timing Wheel','timing wheel'],
   explain:'时间轮免除了优先队列堆插入 O(log N) 开销，极度适合千万级海量的网络与延迟任务调度。',
  },
  {
   id:'mq-order-delay-6',
   q:'如果采用 RabbitMQ 的 TTL + 死信队列来模拟多种任意延迟时间（一个队里既有延迟 5 秒的消息又有延迟 1 小时的消息），会碰到的著名坑在于？',
   options:['队头大 TTL 会堵死后面已到期消息','消息体积变小到零字节直接被吞','队列每天零点准时把内容转成 XML','消费端网卡会被改写成单向发包模式'],
   why:['','RabbitMQ 仅检查队列最头部消息有没有到期；只要排最前面的“1小时任务”没到期，后面明明只设了 5 秒的消息照样过不来出队！','RabbitMQ 不会擅自转码消息正文成 XML。','队列超时机制不影响物理网卡收发双向状态。'],
   answer:0,
   explain:'因为 FIFO 队列只有队首检查机制（队头阻塞），要用 RabbitMQ 做多梯度延迟得按固定档位分别建不同队列，或装 delayed-message-exchange 插件。',
  },
  {
   id:'mq-order-delay-7',
   type:'short',
   q:'如果某个超高热度 VIP 商家一天发起 10 万条变更全按 `merchant_id` 投向同一个 Partition，造成单分区爆堵“数据倾斜”，有哪些改善方向？',
   reference:'局部有序如果只用固定大维度 Key（如大商家 ID）很容易把单个分区流量打满而其余分区吃闲饭。改进方法：1) 尽量把有序粒度下沉到真实所需的最小实体（比如拆到 order_id 而不是 merchant_id，能拆散几百倍）；2) 如果业务容忍“打散后再加随机盐分片（如 key + rand(0..3)）”或局部并行聚合，即可把单热点均匀打到多个空闲分区；3) 检查该单分区消费者内部是否做了耗时同步 RPC，先靠异步批处理与合并写减少单个分区处理耗时。',
   points:['有序 Sharding Key 尽可能下沉细粒度到最小所需实体','非严格全关联场景对超热大 Key 加后缀打散多分区','优化该单分区消费者批处理写吞吐能力'],
   explain:'设计分区键的关键：既要满足刚好必要的最小因果先后顺序，又避免把大热实体硬捏进独木桥。',
  },
  {
   id:'mq-order-delay-8',
   type:'code',
   q:'请编写局部有序分区分配验证器 VerifyKeyAffinity：给定多条事件记录 `{Key, Seq}` 与分区总数 numParts，判断所有相同 Key 的事件是否全都在同一分区且序列号严格递增（若发现跨分区乱序或序号倒流立即返回 false）。',
   code:`// TODO: 验证按 Key 哈希路由后同 Key 分区与序列一致性`,
   reference:`func VerifyKeyAffinity(events []struct{ Key string; Part, Seq int }) bool {
	seenPart := make(map[string]int)
	lastSeq := make(map[string]int)
	for _, ev := range events {
		if prevP, ok := seenPart[ev.Key]; ok {
			if prevP != ev.Part || ev.Seq <= lastSeq[ev.Key] {
				return false
			}
		} else {
			seenPart[ev.Key] = ev.Part
		}
		lastSeq[ev.Key] = ev.Seq
	}
	return true
}`,
   references:{
    go:`func VerifyKeyAffinity(events []struct{ Key string; Part, Seq int }) bool {
	seenPart := make(map[string]int)
	lastSeq := make(map[string]int)
	for _, ev := range events {
		if prevP, ok := seenPart[ev.Key]; ok {
			if prevP != ev.Part || ev.Seq <= lastSeq[ev.Key] {
				return false
			}
		} else {
			seenPart[ev.Key] = ev.Part
		}
		lastSeq[ev.Key] = ev.Seq
	}
	return true
}`,
    java:`boolean verifyKeyAffinity(List<String[]> events) {
    Map<String, Integer> seenPart = new HashMap<>(), lastSeq = new HashMap<>();
    for (String[] ev : events) {
        String k = ev[0];
        int p = Integer.parseInt(ev[1]), s = Integer.parseInt(ev[2]);
        if (seenPart.containsKey(k) && (seenPart.get(k) != p || s <= lastSeq.get(k))) return false;
        seenPart.putIfAbsent(k, p);
        lastSeq.put(k, s);
    }
    return true;
}`,
    python:`def verify_key_affinity(events: list[tuple[str, int, int]]) -> bool:
    seen_part, last_seq = {}, {}
    for k, p, s in events:
        if k in seen_part and (seen_part[k] != p or s <= last_seq[k]):
            return False
        seen_part.setdefault(k, p)
        last_seq[k] = s
    return True`,
   },
   points:['记录每个 Key 第一次归属的分区号','同 Key 后续事件分区必须完全匹配且 Seq 严格增大','出现乱序或跨分片分裂立即判错返回 false'],
   explain:'局部有序的核心不变量就是：“同实体全进同一分区，且同分区内序号单调递增”。',
  },
 ],
};

export const mqKafkaArch:AiLevel={
 id:'mq-kafka-arch',
 title:'Kafka Topic / Partition / Consumer Group 与 Rebalance',
 summary:'分区日志追加存储、ISR 副本同步机制、消费组分区分配与再均衡抖动防治',
 lessons:[
  {
   title:'Kafka 的三大核心概念：Topic、Partition 与 Segment',
   body:'Kafka 不像传统内存队列那样“被消费完就立马删掉”，而是把每个逻辑 Topic 切成多个物理 **Partition（分区）** 分布在不同 Broker 节点上：\n一、每个分区本质上就是一个**只往末尾追加写（Append-Only Log）**的磁盘日志文件，按固定大小切成多份 Segment 段配合 `.index` 稀疏索引文件；\n二、每个分区有一个 Leader 副本（负责全部读写）和若干 Follower 副本。保持与 Leader 步调紧跟不掉队的副本名单叫 **ISR（In-Sync Replicas）**。',
  },
  {
   title:'Consumer Group 分区规则与让人头疼的 Rebalance（再均衡）',
   body:'Kafka 规定了一条极其关键的铁律：\n**同一 Consumer Group 内，一个 Partition 在同一时刻最多只能分配给唯一 1 个消费者实例！**\n所以：\n1) 如果一个 Topic 只有 4 个分区，你在同一个消费组里拉起 6 台消费机器，多出来的 2 台机器只能**彻底闲着坐冷板凳**（想加并发得先扩分区数）；\n2) 当组内有机器上下线、扩容或消费某条大耗时数据太久**超过 `max.poll.interval.ms` 没及时回来继续 poll** 被 Coordinator 踢出群组时，全组都会触发一次 **Rebalance（重平衡重新切分区）**——如果老式策略会短暂停掉全部消费几秒甚至陷入连续震荡风暴（Stop-The-World），推荐升级 CooperativeStickyAssignor 协作粘性策略减少停顿与抖动！',
   code:`// Kafka 核心铁律：
// numConsumers <= numPartitions 时横向加机器才能吃满新增分片；
// max.poll.records 设小些或异步处理超时别拖死单次 poll 间隔触发无谓 Rebalance！`,
   explain:[
    {at:'// numConsumers <= numPartitions',text:'同一个组内，并发消费者上限受限于目标 Topic 的物理分区个数。'},
    {at:'// max.poll.records',text:'一次拉太多又处理太慢会触发心跳/拉取间隔超时，导致健康机器被误判掉线从而引发连环重平衡。'},
   ],
  },
  {
   title:'自己动手写：一个 Kafka 消费组分区分配器与消费位点追踪器',
   body:'按你选的语言补全 AssignRange 与 CommitOffset：1) 将 P 个 Partition 用 Range 或 RoundRobin 均分给 C 个存活消费者（若 C > P 多余消费者得到空列表）；2) 提交最新消费 Offset（仅支持单调递增推进，防旧偏移覆盖回退）。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 AssignPartitions（把 0..numParts-1 均匀分配给存活实例下标）与 SafeCommit（只允许提交大于当前值的新 offset）。',
       '在操场运行校验 5 个分区分别分配给 2 个 vs 6 个消费者的分配视图。',
      ],
      expect:'2 consumers -> [[0 2 4] [1 3]]\n6 consumers -> [[0] [1] [2] [3] [4] []]\noffset=12',
     },
     code:`package main

import "fmt"

func AssignPartitions(numParts, numConsumers int) [][]int {
	res := make([][]int, numConsumers)
	// TODO 1：遍历分区 p := 0..numParts-1，按轮询 p % numConsumers 分配进对应消费者列表
	return res
}

func SafeCommit(offsets map[int]int64, part int, next int64) {
	// TODO 2：仅当 next > offsets[part] 时更新提交位点，防止过期回调倒退 offset
}

func main() {
	fmt.Println("2 consumers ->", AssignPartitions(5, 2))
	fmt.Println("6 consumers ->", AssignPartitions(5, 6))
	offs := map[int]int64{0: 10}
	SafeCommit(offs, 0, 12)
	SafeCommit(offs, 0, 8) // 过期回退提交必须被忽略
	fmt.Printf("offset=%d\\n", offs[0])
}`,
     explain:[
      {at:'package main',to:'return res',text:'TODO 1：按分区总数均匀轮询分配至活跃 Consumer 实例。'},
      {at:'func SafeCommit(',to:'}',text:'TODO 2：单调递增位点守卫，禁止乱序旧位点覆写。'},
      {at:'func main() {',to:'offs[0])',text:'验证消费者多于分区时产生空转闲置机器，及位点防回退保护。'},
     ],
     solution:{
      code:`package main

import "fmt"

func AssignPartitions(numParts, numConsumers int) [][]int {
	res := make([][]int, numConsumers)
	if numConsumers <= 0 {
		return res
	}
	for p := 0; p < numParts; p++ {
		c := p % numConsumers
		res[c] = append(res[c], p)
	}
	return res
}

func SafeCommit(offsets map[int]int64, part int, next int64) {
	if next > offsets[part] {
		offsets[part] = next
	}
}

func main() {
	fmt.Println("2 consumers ->", AssignPartitions(5, 2))
	fmt.Println("6 consumers ->", AssignPartitions(5, 6))
	offs := map[int]int64{0: 10}
	SafeCommit(offs, 0, 12)
	SafeCommit(offs, 0, 8)
	fmt.Printf("offset=%d\\n", offs[0])
}`,
      explain:[
       {at:'package main',to:'return res',text:'边界检查存活消费实例数避免除零。'},
       {at:'for p := 0; p < numParts; p++ {',to:'return res',text:'依次轮询指派，确保分区不重不漏、多余消费者自然分不到分区空闲等待。'},
       {at:'func SafeCommit(',to:'}',text:'仅允许更高游标推进提交，消除重复消费范围扩大。'},
       {at:'func main() {',to:'offs[0])',text:'运行验证输出。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 assignPartitions 与 safeCommit 实现分区均衡及位点提交保护。',
       '在操场运行校验输出。',
      ],
      expect:'2c=[[0, 2, 4], [1, 3]]\n6c=[[0], [1], [2], [3], [4], []] off=12',
     },
     code:`import java.util.*;

public class Main {
    static List<List<Integer>> assignPartitions(int numParts, int numConsumers) {
        List<List<Integer>> res = new ArrayList<>();
        for (int i = 0; i < numConsumers; i++) res.add(new ArrayList<>());
        // TODO 1：把 0..numParts-1 均分给 res 各组
        return res;
    }

    static void safeCommit(Map<Integer, Long> offs, int part, long next) {
        // TODO 2：仅当 next > 当前记录时推进 offset
    }

    public static void main(String[] args) {
        System.out.println("2c=" + assignPartitions(5, 2));
        Map<Integer, Long> m = new HashMap<>(Map.of(0, 10L));
        safeCommit(m, 0, 12); safeCommit(m, 0, 8);
        System.out.println("6c=" + assignPartitions(5, 6) + " off=" + m.get(0));
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'return res;',text:'TODO 1：分配 Kafka 分区列表。'},
      {at:'static void safeCommit(',to:'}',text:'TODO 2：单调提交位移保护。'},
      {at:'public static void main(',to:'m.get(0));',text:'运行校验输出。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static List<List<Integer>> assignPartitions(int numParts, int numConsumers) {
        List<List<Integer>> res = new ArrayList<>();
        for (int i = 0; i < numConsumers; i++) res.add(new ArrayList<>());
        if (numConsumers <= 0) return res;
        for (int p = 0; p < numParts; p++) res.get(p % numConsumers).add(p);
        return res;
    }

    static void safeCommit(Map<Integer, Long> offs, int part, long next) {
        if (next > offs.getOrDefault(part, -1L)) offs.put(part, next);
    }

    public static void main(String[] args) {
        System.out.println("2c=" + assignPartitions(5, 2));
        Map<Integer, Long> m = new HashMap<>(Map.of(0, 10L));
        safeCommit(m, 0, 12); safeCommit(m, 0, 8);
        System.out.println("6c=" + assignPartitions(5, 6) + " off=" + m.get(0));
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'offs.put(part, next);',text:'均衡映射分区给存活成员，且位点只增不退。'},
       {at:'public static void main(',to:'m.get(0));',text:'运行测试。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 assign_partitions 与 safe_commit。',
       '在操场运行校验输出。',
      ],
      expect:'2c=[[0, 2, 4], [1, 3]]\n6c=[[0], [1], [2], [3], [4], []] off=12',
     },
     code:`def assign_partitions(num_parts: int, num_consumers: int) -> list[list[int]]:
    res = [[] for _ in range(num_consumers)]
    # TODO 1：轮询分派 0..num_parts-1
    return res

def safe_commit(offs: dict[int, int], part: int, nxt: int):
    # TODO 2：仅当 nxt > offs.get(part, -1) 更新
    pass

print("2c=" + str(assign_partitions(5, 2)))
m = {0: 10}
safe_commit(m, 0, 12); safe_commit(m, 0, 8)
print("6c=" + str(assign_partitions(5, 6)), "off=" + str(m[0]))`,
     explain:[
      {at:'def assign_partitions(',to:'return res',text:'TODO 1：分配分区号到活跃实例。'},
      {at:'def safe_commit(',to:'pass',text:'TODO 2：单调前推 Offset。'},
      {at:'print("2c="',to:'"off=" + str(m[0]))',text:'测试运行。'},
     ],
     solution:{
      code:`def assign_partitions(num_parts: int, num_consumers: int) -> list[list[int]]:
    res = [[] for _ in range(num_consumers)]
    if num_consumers <= 0:
        return res
    for p in range(num_parts):
        res[p % num_consumers].append(p)
    return res

def safe_commit(offs: dict[int, int], part: int, nxt: int):
    if nxt > offs.get(part, -1):
        offs[part] = nxt

print("2c=" + str(assign_partitions(5, 2)))
m = {0: 10}
safe_commit(m, 0, 12); safe_commit(m, 0, 8)
print("6c=" + str(assign_partitions(5, 6)), "off=" + str(m[0]))`,
      explain:[
       {at:'def assign_partitions(',to:'offs[part] = nxt',text:'实现轮询均衡与单调提交保护。'},
       {at:'print("2c="',to:'"off=" + str(m[0]))',text:'验证输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'mq-kafka-arch-1',
   q:'一个 Kafka Topic 一共只设置了 4 个 Partition，即使在这个 Consumer Group 里火速扩容起到了 8 台消费节点机器，并发能力仍停在 4 台的原因是？',
   options:['单分区同组同刻只归单个消费端','因为 8 台机器网线插错位置了','多出来的机器在强制做系统升级','消息队列协议限制机器不能超四台'],
   why:['','集群网络连通正常，属于 Kafka 分区独占排他调度设计。','新加入实例只是在组内处于 Standby 候补空转而非跑系统升级。','可以启动任意台机器但其中 4 台必然拿不到分区。'],
   answer:0,
   explain:'Kafka 同一个 Consumer Group 下，每条分区只能由唯一一个消费成员消费（以保障区内消费偏移协调与基本顺序），多出分区数的实例全部空闲备着。',
   interview:'q-fdd9d1567fb96ff8',
  },
  {
   id:'mq-kafka-arch-2',
   q:'消费组线上无故反复触发 Rebalance（分区频繁被来回收回再重新分派、消息大片卡顿和重复消费），代码里最常见的真凶是？',
   options:['单批处理太久超过 poll 间隔阈值','数据库表字段使用了中文字符','日志文件的后缀改为了 json 格式','前端浏览器开着开发者控制台'],
   why:['','数据库字符集不触发 Kafka 协调器把消费进程踢掉。','日志命名后缀不影响消费者和 Broker 心跳间隔。','客户端界面控制台与服务端 Kafka 消费组无关联。'],
   answer:0,
   explain:'若一批消息拉取 500 条每条耗时 1 秒共需 500 秒才回来调用下次 `poll()`，早超出了 `max.poll.interval.ms`（默认 300s），Coordinator 会判定该节点假死并踢出去重新均衡！',
   interview:'q-9b6c6aae2bfba860',
  },
  {
   id:'mq-kafka-arch-3',
   type:'multi',
   q:'为了同时避免 Kafka 主节点突然物理掉电引发已确认消息永久丢失，推荐在关键资金/订单场景启用哪些配置搭配？（多选）',
   options:['生产者设 acks=all 等待同步副本','设 min.insync.replicas 至少为 2','设置 topic 副本因子大于等于 3','取消所有落盘仅纯内存暂存数据'],
   why:['','','','取消落盘且纯内存会直接违背防丢失原则，一断电即全失。'],
   answers:[0,1,2],
   explain:'`acks=all` + `min.insync.replicas=2` + `replication.factor=3` 是 Kafka 生产高可靠零丢数据铁三角，允许挂掉 1 台机器依然丝毫无损。',
   interview:'q-81119323c2239050',
  },
  {
   id:'mq-kafka-arch-4',
   type:'judge',
   q:'Kafka 某个 Partition 内的消息一旦被某个 Consumer Group 成功消费并提交了 Offset，这条消息会立刻像传统队列那样从 Broker 磁盘里物理删掉，导致其他消费组无法再回溯重放。',
   answer:false,
   explain:'Kafka 把分区数据按照 `retention.ms`（默认 7 天）或体积上限留存在磁盘日志文件段中；消费只推进各自组在 `__consumer_offsets` 里的读游标，随时可 Reset 位点回放历史数据。',
  },
  {
   id:'mq-kafka-arch-5',
   type:'fill',
   q:'在 Kafka 分区多副本体系中，与 Leader 保持同步心跳且紧跟最新数据的全部存活副本集合叫做 ____（In-Sync Replicas）。',
   accepted:['ISR','isr','In-Sync Replicas'],
   explain:'Leader 突然挂掉后，控制器会从 ISR 列表中选出新 Leader，从而避免落后太多数据的老旧节点上位引发大片数据缺口。',
   interview:'q-051a5cf2e2d57304',
  },
  {
   id:'mq-kafka-arch-6',
   q:'遇到老式 Rebalance（Eager 模式）每次一扩缩容都要把整个组几十台机器全部暂停收回全部区再统一重发引发长时间中断时，应切换成？',
   options:['增量协作粘性分配策略','每毫秒不断杀死并重启全部消费者','把全局全部 Topic 合并到一个单区','关闭全部心跳检测并取消超时设置'],
   why:['','不停杀进程反而会雪崩般死循环触发无限重平衡。','单区方案直接摧毁了集群横向并发吞吐上限。','取消心跳监控会导致真正挂死的消费者死占着分区永远不释放，那个分区彻底卡死没人管。'],
   answer:0,
   explain:'CooperativeStickyAssignor（增量协作粘性）尽量保留绝大多数节点原本持有的健康分区继续消费，只做最小局部增量调整迁出一部分分区给新机器，大幅消除 STW 抖动。',
  },
  {
   id:'mq-kafka-arch-7',
   type:'short',
   q:'解释什么情况下会导致线上 Kafka Consumer Group 陷入“死循环重平衡风暴”，以及至少列出两种代码/配置上的防治手段。',
   reference:'当消费者拉取了一批消息但业务处理太慢，导致两轮调用 poll() 的时间间隔超过了 max.poll.interval.ms 时，Broker Coordinator 认为该成员已死而踢出群组触发 Rebalance；而那批消息又被重新分给下一台同样也会超时的节点，如此循环永无止境地触发重平衡与重复消费。防治措施：1) 调小 max.poll.records（例如从 500 改为 50）缩短单批处理时间，或调大 max.poll.interval.ms；2) 将耗时 I/O 卸入异步可控有界工作池处理（注意维护好局部暂停与提交语义）防止主轮询心跳停滞；3) 采用 CooperativeStickyAssignor 减震。',
   points:['poll 间隔超 max.poll.interval.ms 被踢引发连续重平衡与重复消费','调小单次 max.poll.records 或适当放宽超时阈值','优化单条消费速度（批写库/限并发）并选用协作粘性分配器'],
   explain:'遇到 Kafka 消息不断从零点重复推来推去，多半就是超了最大 poll 间隔正在死循环被踢。',
  },
  {
   id:'mq-kafka-arch-8',
   type:'code',
   q:'请编写“消费组健康扩缩容评估器”EffectiveConcurrency：给定 Topic 分区数 numPartitions 以及消费组实例数 numConsumers，返回实际能参与拉取工作的有效消费者数量、以及闲置浪费的实例数。',
   code:`// TODO: 计算 Kafka 消费组有效工作数与闲置数`,
   reference:`func EffectiveConcurrency(numPartitions, numConsumers int) (active, idle int) {
	if numPartitions < 0 || numConsumers <= 0 {
		return 0, 0
	}
	if numConsumers <= numPartitions {
		return numConsumers, 0
	}
	return numPartitions, numConsumers - numPartitions
}`,
   references:{
    go:`func EffectiveConcurrency(numPartitions, numConsumers int) (active, idle int) {
	if numPartitions < 0 || numConsumers <= 0 {
		return 0, 0
	}
	if numConsumers <= numPartitions {
		return numConsumers, 0
	}
	return numPartitions, numConsumers - numPartitions
}`,
    java:`int[] effectiveConcurrency(int numPartitions, int numConsumers) {
    if (numPartitions < 0 || numConsumers <= 0) return new int[]{0, 0};
    int active = Math.min(numPartitions, numConsumers);
    return new int[]{active, numConsumers - active};
}`,
    python:`def effective_concurrency(num_parts: int, num_consumers: int) -> tuple[int, int]:
    if num_parts < 0 or num_consumers <= 0:
        return 0, 0
    active = min(num_parts, num_consumers)
    return active, num_consumers - active`,
   },
   points:['有效工作数被 Partition 上限封顶 min(P, C)','超出分区数的消费者全部处于 idle 空跑状态','为扩容上限预设提供依据（分区数决定并发生命天花板）'],
   explain:'新建关键高并发 Topic 时预估未来扩容上限提前设好合适 Partition 数（如 8/16/32）非常重要，后期强行扩分区会改变原本按 Key 哈希路由的结果。',
  },
 ],
};
