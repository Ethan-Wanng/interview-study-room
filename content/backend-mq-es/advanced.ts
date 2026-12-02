import type {AiLevel} from '../journey';

export const mqKafkaPerf:AiLevel={
 id:'mq-kafka-perf',
 title:'Kafka 顺序写、批量压缩、零拷贝与积压治理',
 summary:'为什么机械硬盘也能跑百万 TPS：磁盘顺序 I/O、PageCache、批攒包压缩与 Lag 排查',
 lessons:[
  {
   title:'为什么 Kafka 用磁盘存储却快得像内存一样（百万 TPS 秘密武器）？',
   body:'很多人直觉认为写磁盘一定慢、写内存一定快，其实取决于读写模式：\n**随机磁盘寻道极其缓慢，但纯磁盘“顺序追加写”的速度甚至超过随机内存读写！**\nKafka 把高性能压榨到了极致靠四大内核级优化：\n一、**磁盘顺序写 + 分段日志**：新消息只管往分区文件尾拼，免除机械寻道和随机覆盖擦除；\n二、**重度借用 OS Page Cache**：写入优先进操作系统页缓存再由后台优雅异步刷盘，消费端只要没滞后太久，读热消息直接全命中物理 Page Cache 根本不用碰磁盘；\n三、**发送端微批攒包 + 压缩（Batch + Linger + LZ4/Snappy）**：不发一条小包一次 RPC，把几百条攒一块一次压缩发出，直接把网络 IO 与磁盘空间压下数倍；\n四、**消费端 `sendfile` 零拷贝**：Broker 从 Page Cache 零 CPU 拷贝直发网卡（注意：消费开启 SSL/TLS 加密时需退出用户态加密，无法完全走 sendfile）。',
  },
  {
   title:'线上遭遇几十万上百万消息积压（Lag 报警）怎么科学泄洪？',
   body:'一、确认原因：消费报错卡死、下游数据库突然慢、还是消费组人数挂了几个？\n二、短期泄洪四招：\n1) 若下游无瓶颈且还有空闲分区（如 16 分区只跑了 4 台机），**直接扩容消费实例补满到 16 台**（且增大单批抓取配合幂等批量写 DB）；\n2) 若分区数原本开少了只有 4 个但下面急着消化 200 万条积压：先临时停下非核心旁路处理，或**起一个临时中转 Topic 开 32 个分区，老消费组把积压裸转搬运进去，再起 32 台并发消费实例火速扫尾**；\n3) 非核心历史过时数据（如几小时前实时推送）配合告警按时间位点直接快进跳尾保新！',
   code:`// Producer 攒批核心双阈值控制：只要命中其一立刻打包冲刷给 Broker
// 1. batch.size   >= 16KB（攒够体积阈值立即发走）
// 2. linger.ms    >= 5ms （哪怕包没攒满，最多等 5ms 也必须发出去免增延）`,
   explain:[
    {at:'// 1. batch.size',text:'让大量零碎 JSON 消息在内存缓冲合并成连续大块，一并压缩成一条压缩批次传输。'},
    {at:'// 2. linger.ms',text:'兜底最大等待窗口（如 5ms~20ms），低流量下也能快速触发下发不拖高延时。'},
   ],
  },
  {
   title:'自己动手写：一个双阈值驱动的消息批量攒包器（BatchAccumulator）',
   body:'按你选的语言补全 BatchSender：往缓冲内 Append 消息，当当前攒批的总字节数 >= batchBytes 或者距上批发射已超过 lingerMs 时立刻触发 Flush 发射打包批次（否则暂存合并），提升整体吞吐效率。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 Append：先纳入当前缓冲并检测字节总量或逗留超时是否命中发射条件，触发 Flush 后重置缓冲。',
       '在操场运行校验大小触发与超时触发合并批次数。',
      ],
      expect:'batch1 (size hit)=[m1(60) m2(50)]\nbatch2 (linger hit)=[m3(20)]',
     },
     code:`package main

import "fmt"

type Record struct {
	ID    string
	Bytes int
}

type BatchSender struct {
	MaxBytes int
	LingerMs int64
	buf      []Record
	bufBytes int
	lastAt   int64
}

func (b *BatchSender) Append(r Record, now int64) []string {
	if len(b.buf) == 0 {
		b.lastAt = now
	}
	b.buf = append(b.buf, r)
	b.bufBytes += r.Bytes
	// TODO：若 b.bufBytes >= b.MaxBytes || now-b.lastAt >= b.LingerMs 调用 Flush 返回当前攒批各记录描述并清空 b.buf 与 b.bufBytes
	return nil
}

func (b *BatchSender) Flush() []string {
	var out []string
	for _, r := range b.buf {
		out = append(out, fmt.Sprintf("%s(%d)", r.ID, r.Bytes))
	}
	b.buf = nil
	b.bufBytes = 0
	return out
}

func main() {
	s := &BatchSender{MaxBytes: 100, LingerMs: 10}
	fmt.Println("step1 ->", s.Append(Record{"m1", 60}, 0))
	fmt.Println("batch1 (size hit)=" + fmt.Sprint(s.Append(Record{"m2", 50}, 2)))
	fmt.Println("step3 ->", s.Append(Record{"m3", 20}, 20))
	fmt.Println("batch2 (linger hit)=" + fmt.Sprint(s.Flush()))
}`,
     explain:[
      {at:'package main',to:'b.bufBytes += r.Bytes',text:'记录待发送队列及首条写入时间戳。'},
      {at:'// TODO：',to:'return nil',text:'TODO：一旦达到体积阈值或逗留延时阈值立即调用 Flush 发送整批压缩包。'},
      {at:'func (b *BatchSender) Flush()',to:'return out',text:'整理这批内每条消息并清零缓冲迎接下一轮攒包。'},
      {at:'func main() {',to:'s.Flush()))',text:'模拟前两条攒满 110B >= 100B 立刻打出，第 3 条孤包走尾批。'},
     ],
     solution:{
      code:`package main

import "fmt"

type Record struct {
	ID    string
	Bytes int
}

type BatchSender struct {
	MaxBytes int
	LingerMs int64
	buf      []Record
	bufBytes int
	lastAt   int64
}

func (b *BatchSender) Append(r Record, now int64) []string {
	if len(b.buf) == 0 {
		b.lastAt = now
	}
	b.buf = append(b.buf, r)
	b.bufBytes += r.Bytes
	if b.bufBytes >= b.MaxBytes || now-b.lastAt >= b.LingerMs {
		return b.Flush()
	}
	return nil
}

func (b *BatchSender) Flush() []string {
	var out []string
	for _, r := range b.buf {
		out = append(out, fmt.Sprintf("%s(%d)", r.ID, r.Bytes))
	}
	b.buf = nil
	b.bufBytes = 0
	return out
}

func main() {
	s := &BatchSender{MaxBytes: 100, LingerMs: 10}
	fmt.Println("step1 ->", s.Append(Record{"m1", 60}, 0))
	fmt.Println("batch1 (size hit)=" + fmt.Sprint(s.Append(Record{"m2", 50}, 2)))
	fmt.Println("step3 ->", s.Append(Record{"m3", 20}, 20))
	fmt.Println("batch2 (linger hit)=" + fmt.Sprint(s.Flush()))
}`,
      explain:[
       {at:'package main',to:'return nil',text:'体积或超时任一条件达成即整批发送，大幅压缩网络包请求次数。'},
       {at:'func (b *BatchSender) Flush()',to:'return out',text:'导出并清零重置等待下一波记录。'},
       {at:'func main() {',to:'s.Flush()))',text:'验证输出。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 append 逻辑控制攒批发射时机。',
       '在操场运行校验输出。',
      ],
      expect:'batch1=[m1(60), m2(50)]\nbatch2=[m3(20)]',
     },
     code:`import java.util.*;

public class Main {
    static final int MAX_BYTES = 100;
    static final long LINGER = 10;
    static final List<String> buf = new ArrayList<>();
    static int bytes = 0; static long firstAt = 0;

    static List<String> append(String id, int sz, long now) {
        if (buf.isEmpty()) firstAt = now;
        buf.add(id + "(" + sz + ")");
        bytes += sz;
        // TODO：若 bytes >= MAX_BYTES || now - firstAt >= LINGER 则复制刷新清空并返回
        return List.of();
    }

    public static void main(String[] args) {
        System.out.println("s1=" + append("m1", 60, 0));
        System.out.println("batch1=" + append("m2", 50, 2));
        System.out.println("batch2=" + append("m3", 20, 30));
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'return List.of();',text:'TODO：按容量上限或逗留时间决定是否立即打批发货。'},
      {at:'public static void main(',to:'append("m3", 20, 30));',text:'测试按体积触发与尾条超 linger 触发。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static final int MAX_BYTES = 100;
    static final long LINGER = 10;
    static final List<String> buf = new ArrayList<>();
    static int bytes = 0; static long firstAt = 0;

    static List<String> append(String id, int sz, long now) {
        if (buf.isEmpty()) firstAt = now;
        buf.add(id + "(" + sz + ")");
        bytes += sz;
        if (bytes >= MAX_BYTES || now - firstAt >= LINGER) {
            List<String> out = new ArrayList<>(buf);
            buf.clear();
            bytes = 0;
            return out;
        }
        return List.of();
    }

    public static void main(String[] args) {
        System.out.println("s1=" + append("m1", 60, 0));
        System.out.println("batch1=" + append("m2", 50, 2));
        System.out.println("batch2=" + append("m3", 20, 30));
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'return List.of();',text:'达到阈值立刻拷贝产出并重置计数。'},
       {at:'public static void main(',to:'append("m3", 20, 30));',text:'运行输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 BatchSender.append。',
       '在操场运行校验输出。',
      ],
      expect:"batch1=['m1(60)', 'm2(50)']\nbatch2=['m3(20)']",
     },
     code:`class BatchSender:
    def __init__(self, max_bytes: int, linger_ms: int):
        self.max_bytes, self.linger_ms = max_bytes, linger_ms
        self.buf, self.bytes, self.first_at = [], 0, 0

    def append(self, mid: str, sz: int, now: int) -> list[str]:
        if not self.buf:
            self.first_at = now
        self.buf.append(f"{mid}({sz})")
        self.bytes += sz
        # TODO：达到 max_bytes 或 now - first_at >= linger_ms 时清空并返回本批
        return []

s = BatchSender(100, 10)
print("s1=" + str(s.append("m1", 60, 0)))
print("batch1=" + str(s.append("m2", 50, 2)))
print("batch2=" + str(s.append("m3", 20, 30)))`,
     explain:[
      {at:'class BatchSender:',to:'return []',text:'TODO：判断批大小或逗留超时达标时返回整包清空蓄水池。'},
      {at:'s = BatchSender(',to:'s.append("m3", 20, 30)))',text:'运行检测。'},
     ],
     solution:{
      code:`class BatchSender:
    def __init__(self, max_bytes: int, linger_ms: int):
        self.max_bytes, self.linger_ms = max_bytes, linger_ms
        self.buf, self.bytes, self.first_at = [], 0, 0

    def append(self, mid: str, sz: int, now: int) -> list[str]:
        if not self.buf:
            self.first_at = now
        self.buf.append(f"{mid}({sz})")
        self.bytes += sz
        if self.bytes >= self.max_bytes or now - self.first_at >= self.linger_ms:
            out = list(self.buf)
            self.buf.clear()
            self.bytes = 0
            return out
        return []

s = BatchSender(100, 10)
print("s1=" + str(s.append("m1", 60, 0)))
print("batch1=" + str(s.append("m2", 50, 2)))
print("batch2=" + str(s.append("m3", 20, 30)))`,
      explain:[
       {at:'class BatchSender:',to:'return []',text:'模拟 Producer RecordAccumulator 攒包批量提交。'},
       {at:'s = BatchSender(',to:'s.append("m3", 20, 30)))',text:'验证输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'mq-kafka-perf-1',
   q:'Kafka 把海量消息落到普通硬盘里却比绝大多数人想象快出几个数量级，最底层的物理写入模式功劳是？',
   options:['磁盘文件末尾纯顺序追加写','给每个字节配独立高速缓存盘','跳过操作系统随机覆盖修改文件','让每台主机只存一条超短记录'],
   why:['','无法也无需给每单字节单独挂载物理闪存。','随机覆盖更新正是最拖慢磁盘寻道的性能毒药。','限制存单条毫无实际集群处理价值。'],
   answer:0,
   explain:'现代磁盘连续顺序写的物理带宽高达数百 MB/s，远超需要不断移动磁头或擦写块的随机写，再结合操作系统 Page Cache 更是如虎添翼。',
   interview:'q-809c5b34d0dfaf47',
  },
  {
   id:'mq-kafka-perf-2',
   q:'发送端配置了 `batch.size` 攒包并打开 `compression.type=lz4` 压缩后，以下哪一项不是它直接带来的真实收益？',
   options:['网络带宽和磁盘占用显著变小','整批压缩比单条单独压缩比率更高','每次单条异步请求平均等待耗时降至 0','减少发送 RPC 请求频率与 Broker 压力'],
   why:['节省带宽与磁盘确实是开启整批压缩核心目的之一。','大批文本合在一起找重复字典特征明显，压缩率更高。','','一次发 200 条大幅减少系统调用和请求头封装。'],
   answer:2,
   explain:'注意权衡（Trade-off）：攒批等待 `linger.ms` 提高整体吞吐与压缩比，代价是对单条消息故意引入了微小的几毫秒凑包滞留等待（并非零延）。',
   interview:'q-fbd8a4dce2890044',
  },
  {
   id:'mq-kafka-perf-3',
   type:'multi',
   q:'当生产告警 Kafka 消费端产生了高达 300 万条积压且需要尽快清零时，以下可行的紧急处理策略有哪些？（多选）',
   options:['检查并先修好导致卡慢阻塞的下游异常','把消费实例扩满到等量分区并开启批插','建多分区中转主题倒腾出来多线程加速','直接用 kill -9 循环杀消费机器直到追平'],
   why:['','','','狂杀消费机只会不停触发重平衡停止消费、让积压雪上加霜。'],
   answers:[0,1,2],
   explain:'排障保吞吐是原则：修慢接口 → 扩到分区满配（或临时转运扩多分区Topic加速） → 消费端批读批写 DB。',
   interview:'q-64d6c9192640528c',
  },
  {
   id:'mq-kafka-perf-4',
   type:'judge',
   q:'如果某个 Kafka Topic 从上线到现在总共只有 2 个分区，现在突发积压了两千万条消息；仅仅在当前这一个消费组内把机器从 2 台扩到 16 台，就能立刻获得 8 倍加速消化能力。',
   answer:false,
   explain:'2 个分区最多只有 2 台机器能领到任务干活，另外 14 台全会干瞪眼闲置！此时必须临时中转进拥有 16~32 个分区的临时 Topic 并起等量并发消费端，或者扩分区重启消费者。',
  },
  {
   id:'mq-kafka-perf-5',
   type:'fill',
   q:'消费端刚刚落后生产者一点点时读取消息之所以极快甚至不查物理磁盘，是因为消息还温热地躺在 Linux 内核为我们免费准备的 ____ 缓存中，配合 sendfile 直接出网卡。',
   accepted:['Page Cache','PageCache','页缓存','page cache'],
   explain:'Page Cache 让新鲜消费（几乎 95% 真实在线业务都是实时消费）走纯内存速度吐流。',
   interview:'q-f46b7545e229dd20',
  },
  {
   id:'mq-kafka-perf-6',
   q:'某极低延迟在线金融撮合 Kafka 通道抱怨开启默认大 `linger.ms=50` 后端到端 P99 涨了 50ms，此时如果想优先保单条秒级实时性，应该把 linger.ms 改为？',
   options:['设为 0 或 1 毫秒小批快速推送','调大成 60000 毫秒先攒满整分钟','改成只允许每隔十分钟连一次网','删掉所有分区的历史主副日志文件'],
   why:['','调成 60 秒等于单条消息硬等一分钟才肯飞出去，彻底恶化延迟。','断网十分钟等于中断交易。','清理历史日志跟当前实时推送缓冲逗留无关。'],
   answer:0,
   explain:'低流量延迟敏感型把 `linger.ms` 设成 0 或 1ms（同时在高并发下它只要上一个请求正在飞，后来消息一样自动攒进下个微批），兼顾延时和吞吐。',
  },
  {
   id:'mq-kafka-perf-7',
   type:'short',
   q:'已知 Kafka Broker 的 Topic 原先仅设置了 3 个 Partition，现积压了 500 万条非有序或允许重散列的事件急需 20 分钟内消解，无法直接缩时加倍消化。请给出工程“临时扩容泄洪转运方案”。',
   reference:'因为单组无法超出 3 台并发限制，可采取两级分流转运：1) 快速新建一个包含 30 个 Partition 的临时救急 Topic；2) 改造原 3 分区消费者的消费逻辑极简化——不对 DB 做慢业务，只负责按批快速把消息转发写进新的 30 分区临时 Topic（纯顺序发包每秒可飙上十万）；3) 另起 30 台大集群消费组并发猛吃那 30 个分区的消息落库，瞬间获取 10 倍并发吞吐，消化干净后再切回正常路径下线临时主题。',
   points:['受限于原 Topic 分区数上限，无法直接靠加消费机器加速','建一个高分区数（如 30 分区）临时 Topic','原组做极轻量透传搬运 + 新开 30 路并发真消费完成十倍泄洪'],
   explain:'这是大厂压测和救火面试最常追问的标准“突破分区并发封顶”经典解法。',
  },
  {
   id:'mq-kafka-perf-8',
   type:'code',
   q:'请编写磁盘消费冷热命中判断器 IsHotPageCacheRead：如果目标读取偏移 offset >= latestOffset - pageCacheWindow（表示还处于热点页缓存近期窗口内），返回 true（预计走极速内存 Page Cache 免碰冷盘）；否则返回 false（滞后太多可能回退触发物理慢磁盘回源读取）。',
   code:`// TODO: 判断消费滞后量是否还在内核 Page Cache 热点保护窗口内`,
   reference:`func IsHotPageCacheRead(latestOffset, readOffset, cacheWindow int64) bool {
	if readOffset > latestOffset || cacheWindow < 0 {
		return false
	}
	return latestOffset-readOffset <= cacheWindow
}`,
   references:{
    go:`func IsHotPageCacheRead(latestOffset, readOffset, cacheWindow int64) bool {
	if readOffset > latestOffset || cacheWindow < 0 {
		return false
	}
	return latestOffset-readOffset <= cacheWindow
}`,
    java:`boolean isHotPageCacheRead(long latestOffset, long readOffset, long cacheWindow) {
    return readOffset <= latestOffset && cacheWindow >= 0 && (latestOffset - readOffset) <= cacheWindow;
}`,
    python:`def is_hot_page_cache_read(latest_offset: int, read_offset: int, cache_window: int) -> bool:
    return read_offset <= latest_offset and cache_window >= 0 and (latest_offset - read_offset) <= cache_window`,
   },
   points:['边界防御不允许非法超前或负窗口','滞后差值 <= cacheWindow 说明数据热留在内核 Page Cache 中','滞后过高不仅触发报警还可能诱发磁盘冷读拖慢同盘其他实时读写'],
   explain:'严重积压最怕的恶性循环就是“积压掉出 Page Cache 触发冷读，磁盘随机一卡导致更追不上，积压雪崩扩大”。',
  },
 ],
};

export const mqEsInverted:AiLevel={
 id:'mq-es-inverted',
 title:'Elasticsearch 倒排索引、分词与 Lucene 分段',
 summary:'为什么 ES 全文关键词检索秒级千万行、Analyzer 分词、Immutable Segment 与 Near-Realtime',
 lessons:[
  {
   title:'为什么关系数据库写 LIKE "%redis%" 会全表扫描慢如蜗牛？',
   body:'在 MySQL 里 B+ 树索引只能按前缀左匹配查找（`WHERE title LIKE "go%"`），一旦写成 `%redis%`（前模糊匹配），B+ 树瞬间失去导航方向只能一行行扫完整张千万级大表！\n**Elasticsearch（底层引擎 Lucene）把搜索颠倒了过来——构建“倒排索引（Inverted Index）”**：\n就像一本书末尾的关键词索引页：\n正排表是“文档 1 → 这段文章含 Redis 和 MySQL”；\n倒排索引直接拆出词项表 **Term Dictionary + Term Index（FST 前缀字典树常驻内存压缩）→ 指向包含这个词的所有有序文档 ID 集合（Posting List，用 Roaring Bitmap 压缩存储并支持极速集合求交/并）**！',
   code:`// 正排文档 vs 倒排索引映射示例
Doc 1: "Go Redis cache"   ──分词──►  "go"    -> [1]
Doc 2: "Java Redis lock"            "redis" -> [1, 2]  (搜 Redis 秒拿 [1, 2]!)
                                    "lock"  -> [2]`,
   explain:[
    {at:'Doc 1: "Go Redis cache"',text:'写入文档时先走 Analyzer 分词器小写归一化/中文分词拆分成一个个独立 Term 词元。'},
    {at:'"redis" -> [1, 2]',to:'"lock"',text:'查询关键字瞬间定位词典，取出所有相关文档编号求交集，无需逐行全文扫描比对！'},
   ],
  },
  {
   title:'Text vs Keyword、以及为什么 ES 是“近实时”（NRT 1 秒后才搜到）？',
   body:'建 ES Mapping 索引字段结构时，必须分清两种核心字符串类型：\n一、`text` 类型：**会经过分词器拆成零散词**，支持全文模糊打分检索（比如文章正文、商品描述），但不能直接用来精确聚合排序；\n二、`keyword` 类型：**不分词整串原样存**，适合精准匹配状态码、手机号、标签、聚合 Group By 与排序！\n另外 ES 写入之所以快而且默认大约 1 秒后才能搜到（Near-Real-Time）：写入新文档先放内存缓冲及防丢 Translog，默认每秒 **Refresh** 生成一块不可变的只读小段（**Segment**）放进文件系统 Page Cache 变得立即可搜索；后台还会异步把碎片小段 **Merge** 合并成大段。',
  },
  {
   title:'自己动手写：一个支持中文/英文分词的迷你倒排索引引擎（含交集查询）',
   body:'按你选的语言补全 InvertedIndex：支持 AddDoc(id, text) 把小写分词后的独立词元纳入倒排表 Posting List；并实现 SearchAnd(terms) 返回**同时包含所有搜索词**的文档 ID 升序列表（求多个 Posting List 的交集）。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 Index.Add 与 SearchAnd：分词小写建立 term -> sorted docIDs 映射，多词求升序交集。',
       '在操场运行校验单个词与多词组合 AND 查询表现。',
      ],
      expect:'search("redis")=[1 2]\nsearch("redis lock")=[2]',
     },
     code:`package main

import (
	"fmt"
	"sort"
	"strings"
)

type InvertedIndex struct {
	postings map[string]map[int]bool
}

func (idx *InvertedIndex) AddDoc(docID int, text string) {
	// TODO 1：把 text 转小写按空格切片分词，去重记入 idx.postings[term][docID] = true
	_ = strings.ToLower
}

func (idx *InvertedIndex) SearchAnd(query string) []int {
	// TODO 2：切分 query 各小写关键词；求出同时出现在所有词 postings 中的 docID 集合并按升序排列返回
	_ = sort.Ints
	return nil
}

func main() {
	idx := &InvertedIndex{postings: map[string]map[int]bool{}}
	idx.AddDoc(1, "Go Redis Cache")
	idx.AddDoc(2, "Java Redis Lock")
	idx.AddDoc(3, "Python MySQL Tx")
	fmt.Printf("search(\\"redis\\")=%v\\n", idx.SearchAnd("redis"))
	fmt.Printf("search(\\"redis lock\\")=%v\\n", idx.SearchAnd("redis lock"))
}`,
     explain:[
      {at:'package main',to:'postings map[string]map[int]bool',text:'定义词项到文档 ID 集合的核心倒排映射字典。'},
      {at:'func (idx *InvertedIndex) AddDoc(',to:'_ = strings.ToLower',text:'TODO 1：文档入库前执行归一化小写分词构建词项倒排表。'},
      {at:'func (idx *InvertedIndex) SearchAnd(',to:'return nil',text:'TODO 2：查找满足多个词交集的全部相关文档编号。'},
      {at:'func main() {',to:'idx.SearchAnd("redis lock"))',text:'写入 3 篇文档后，分别搜单词 "redis" 与组合词 "redis lock" 检验精确命中。'},
     ],
     solution:{
      code:`package main

import (
	"fmt"
	"sort"
	"strings"
)

type InvertedIndex struct {
	postings map[string]map[int]bool
}

func (idx *InvertedIndex) AddDoc(docID int, text string) {
	for _, w := range strings.Fields(strings.ToLower(text)) {
		if idx.postings[w] == nil {
			idx.postings[w] = make(map[int]bool)
		}
		idx.postings[w][docID] = true
	}
}

func (idx *InvertedIndex) SearchAnd(query string) []int {
	terms := strings.Fields(strings.ToLower(query))
	if len(terms) == 0 {
		return nil
	}
	base := idx.postings[terms[0]]
	var out []int
	for id := range base {
		ok := true
		for _, t := range terms[1:] {
			if !idx.postings[t][id] {
				ok = false
				break
			}
		}
		if ok {
			out = append(out, id)
		}
	}
	sort.Ints(out)
	return out
}

func main() {
	idx := &InvertedIndex{postings: map[string]map[int]bool{}}
	idx.AddDoc(1, "Go Redis Cache")
	idx.AddDoc(2, "Java Redis Lock")
	idx.AddDoc(3, "Python MySQL Tx")
	fmt.Printf("search(\\"redis\\")=%v\\n", idx.SearchAnd("redis"))
	fmt.Printf("search(\\"redis lock\\")=%v\\n", idx.SearchAnd("redis lock"))
}`,
      explain:[
       {at:'package main',to:'idx.postings[w][docID] = true',text:'建立词项反向指针集合，查词直接跳定位文档集不必逐文档全文扫描。'},
       {at:'func (idx *InvertedIndex) SearchAnd(',to:'return out',text:'以首词 Posting List 为基集合对其余词项求交集，排序返回一致列表。'},
       {at:'func main() {',to:'idx.SearchAnd("redis lock"))',text:'运行验证输出。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 addDoc 与 searchAnd 方法。',
       '在操场运行校验输出。',
      ],
      expect:'r1=[1, 2]\nr2=[2]',
     },
     code:`import java.util.*;

public class Main {
    static final Map<String, Set<Integer>> idx = new HashMap<>();

    static void addDoc(int id, String text) {
        // TODO 1：转小写按空格切分填入 idx
    }

    static List<Integer> searchAnd(String query) {
        // TODO 2：对各词项 posting 取交集后升序返还
        return List.of();
    }

    public static void main(String[] args) {
        addDoc(1, "Go Redis Cache");
        addDoc(2, "Java Redis Lock");
        addDoc(3, "Python MySQL Tx");
        System.out.println("r1=" + searchAnd("redis"));
        System.out.println("r2=" + searchAnd("redis lock"));
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'return List.of();',text:'TODO：构建词项倒排表并做多词 Set 交集。'},
      {at:'public static void main(',to:'System.out.println("r2=" + searchAnd("redis lock"));',text:'验证输出。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static final Map<String, Set<Integer>> idx = new HashMap<>();

    static void addDoc(int id, String text) {
        for (String w : text.toLowerCase().trim().split("\\s+")) {
            idx.computeIfAbsent(w, k -> new TreeSet<>()).add(id);
        }
    }

    static List<Integer> searchAnd(String query) {
        String[] ts = query.toLowerCase().trim().split("\\s+");
        if (ts.length == 0) return List.of();
        Set<Integer> res = new TreeSet<>(idx.getOrDefault(ts[0], Set.of()));
        for (int i = 1; i < ts.length; i++) res.retainAll(idx.getOrDefault(ts[i], Set.of()));
        return new ArrayList<>(res);
    }

    public static void main(String[] args) {
        addDoc(1, "Go Redis Cache");
        addDoc(2, "Java Redis Lock");
        addDoc(3, "Python MySQL Tx");
        System.out.println("r1=" + searchAnd("redis"));
        System.out.println("r2=" + searchAnd("redis lock"));
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'return new ArrayList<>(res);',text:'使用 TreeSet.retainAll 实现多词项有序交集筛选。'},
       {at:'public static void main(',to:'System.out.println("r2=" + searchAnd("redis lock"));',text:'验证输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 InvertedIndex 的 add_doc 与 search_and。',
       '在操场运行校验输出。',
      ],
      expect:'r1=[1, 2]\nr2=[2]',
     },
     code:`class InvertedIndex:
    def __init__(self):
        self.postings = {}

    def add_doc(self, doc_id: int, text: str):
        # TODO 1：转小写切词存入 postings[term] 集合
        pass

    def search_and(self, query: str) -> list[int]:
        # TODO 2：对全部关键词的 doc_id 集合做交集返回升序列表
        return []

ix = InvertedIndex()
ix.add_doc(1, "Go Redis Cache")
ix.add_doc(2, "Java Redis Lock")
ix.add_doc(3, "Python MySQL Tx")
print("r1=" + str(ix.search_and("redis")))
print("r2=" + str(ix.search_and("redis lock")))`,
     explain:[
      {at:'class InvertedIndex:',to:'return []',text:'TODO：构建反向字典及交集搜索。'},
      {at:'ix = InvertedIndex()',to:'ix.search_and("redis lock")))',text:'测试验证输出。'},
     ],
     solution:{
      code:`class InvertedIndex:
    def __init__(self):
        self.postings = {}

    def add_doc(self, doc_id: int, text: str):
        for w in text.lower().split():
            self.postings.setdefault(w, set()).add(doc_id)

    def search_and(self, query: str) -> list[int]:
        terms = query.lower().split()
        if not terms:
            return []
        res = set(self.postings.get(terms[0], set()))
        for t in terms[1:]:
            res &= self.postings.get(t, set())
        return sorted(res)

ix = InvertedIndex()
ix.add_doc(1, "Go Redis Cache")
ix.add_doc(2, "Java Redis Lock")
ix.add_doc(3, "Python MySQL Tx")
print("r1=" + str(ix.search_and("redis")))
print("r2=" + str(ix.search_and("redis lock")))`,
      explain:[
       {at:'class InvertedIndex:',to:'return sorted(res)',text:'用 set 交集运算符快速求得共有文档列表。'},
       {at:'ix = InvertedIndex()',to:'ix.search_and("redis lock")))',text:'运行输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'mq-es-inverted-1',
   q:'Elasticsearch 对千万篇文章正文执行关键词搜索快得出奇，而不像 `MySQL LIKE "%关键词%"` 全表扫慢得要命，它核心采用的数据结构是？',
   options:['分词映射的倒排索引结构','全局单一的红黑树内存链','随机顺序写死定长数组列表','没有索引直接并发扫全磁盘'],
   why:['','红黑树擅长按单整键前缀排序，不直接处理一篇文章拆成几十个零散词元倒查。','数组全扫描正是导致查询随数据暴涨而变慢的元凶。','不建索引并发直接扫盘延迟不可接受。'],
   answer:0,
   explain:'倒排索引先把文章拆词生成词元到文档 ID 集合的映射（Term → Posting List），查找瞬间直取文档 ID 集合求交并集。',
   interview:'q-f6cf502061f92bbc',
  },
  {
   id:'mq-es-inverted-2',
   q:'在配置 ES 索引字段类型（Mapping）时，如果一个字段存的是“订单状态 PAID / 手机号 / 城市标签”，不希望被分词器拆烂且常用来精确聚合 GroupBy，应该选用？',
   options:['keyword 不分词精确类型','text 全文分词解析类型','blob 未定义二进制流块','auto_date 日期自动转换型'],
   why:['','text 会按空格或符号拆碎字段且默认不开启支持聚合排重的 fielddata。','二进制块不支持普通条件等值聚合统计。','字符串状态码与日期类型不匹配。'],
   answer:0,
   explain:'`keyword` 原样完整作为一个整体建立索引，支持高速等值匹配、排序和 Terms 聚合；`text` 才走 Analyzer 分词供全文检索。',
   interview:'q-50f13c1c6dc21a1d',
  },
  {
   id:'mq-es-inverted-3',
   type:'multi',
   q:'为什么通常把 Elasticsearch 描述为“近实时（Near-Real-Time）搜索引擎”而不像 MySQL 提交后立即 1 毫秒即可查到？（多选）',
   options:['新写文档先滞留内存默认按秒 refresh','segment 段建立前旧检索器感知不到新词','即使写入 translog 也还未建倒排索引','ES 故意把全部数据缓存十年才敢公开'],
   why:['','','','默认 Refresh 间隔一般仅 1 秒而非十年，写后极短时间即可检索。'],
   answers:[0,1,2],
   explain:'新文档先写进内存索引缓存与顺序 Translog 防丢日志；直到大约每秒一次 Refresh（或手动强制 _refresh）将其刷成不可变 Segment 进 PageCache 后，才对搜索查询可见。',
  },
  {
   id:'mq-es-inverted-4',
   type:'judge',
   q:'在 Lucene / Elasticsearch 底层，已经落盘生成出来的倒排索引 Segment 文件是“不可变（Immutable）”的；删除或更新一条文档其实只是打上 `.del` 删除标记或新增新版本，等后台段合并（Merge）时才真正物理踢掉。',
   answer:true,
   explain:'不可变 Segment 带来了零锁并发读、极其有利于长期驻留 OS Page Cache 和压缩率极高三大红利！',
  },
  {
   id:'mq-es-inverted-5',
   type:'fill',
   q:'把输入的完整中文句子（如“清华大学”）按语意拆解为 `["清华", "大学", "清华大学"]` 等独立可搜索词元并做归一化处理的核心 ES 组件称为 ____（Analyzer / 分词器）。',
   accepted:['分词器','Analyzer','analyzer'],
   explain:'中文业务常加装 IK 分词器（细粒度 `ik_max_word` 与粗粒度 `ik_smart`）提升中文召回率。',
   interview:'q-583f8519476cc645',
  },
  {
   id:'mq-es-inverted-6',
   q:'向 ES 写入千万级大批量商品数据做初始化灌库时，觉得默认每秒自动 Refresh 太多太碎了影响导入速率，调优常用的做法是？',
   options:['导入前把 refresh_interval 暂时调长','把主分片和机器硬盘全设为只读权限','把每条记录拆分一百万次单条 HTTP 写','重启系统把物理网线拔了离线传单'],
   why:['','设成只读完全没法写入任何数据。','拆散单条 HTTP 发不仅无益，反而暴增 RPC 往返与段碎片。','拔网线物理断联无法写入集群。'],
   answer:0,
   explain:'全量灌库时把 `refresh_interval` 调大到 `-1` 或 `30s`，并适当把副本数临时调成 `0` 写完再恢复，写入速度可以成倍飙升！',
  },
  {
   id:'mq-es-inverted-7',
   type:'short',
   q:'结合 Lucene 分段模型，说明“Elasticsearch 更新某一条文档时，底层实际是怎么处理原版本与新版索引记录的”？',
   reference:'由于底层已写成的 Segment 文件不可直接原地擦除修改，ES 在执行 Update 文档时：1) 先把老 Segment 里对应那条旧文档在一个 `.del` 删除位图里标记为“已作废逻辑删除”；2) 再作为一条全新的文档（版本号 +1）重新走分词和倒排构建，写进内存缓冲和最新的 Segment 段里。检索命中旧 ID 时会被 `.del` 位图过滤屏蔽；直到后台异步 Segment Merge 将多个零散段合大段时，真正被标记删除的旧数据才被彻底物理清理回收空间。',
   points:['已落盘 Segment 不可变，不支持原地擦改','旧文档只在 .del 墓碑位图中打标逻辑屏蔽','更新本质是标删旧版 + 增量写入新版文档，待 Merge 时物理回收'],
   explain:'正因为更新也要重新分词重造倒排写新段，尽量避免像 MySQL 那样每秒对 ES 同一记录做高频局部微小字段频繁 Update（比如高频点赞计数留给 Redis/DB）。',
  },
  {
   id:'mq-es-inverted-8',
   type:'code',
   q:'请编写简单多关键词分词召回清理函数 NormalizeTerms：把用户搜索串按空白与标点（仅保留字母与数字，其余全视为空格）拆词转小写，同时过滤掉长度小于 2 或属于常见停用词集合（"a","an","the","in","of"）的无用噪声词并保持去重顺序返回。',
   code:`// TODO: 提取干净且去除噪声停用词的标准化关键词序列`,
   reference:`func NormalizeTerms(q string) []string {
	stop := map[string]bool{"a": true, "an": true, "the": true, "in": true, "of": true}
	var cur []byte
	var raw []string
	flush := func() {
		if len(cur) > 0 {
			raw = append(raw, strings.ToLower(string(cur)))
			cur = nil
		}
	}
	for i := 0; i < len(q); i++ {
		c := q[i]
		if (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') {
			cur = append(cur, c)
		} else {
			flush()
		}
	}
	flush()
	seen := map[string]bool{}
	var out []string
	for _, t := range raw {
		if len(t) < 2 || stop[t] || seen[t] {
			continue
		}
		seen[t] = true
		out = append(out, t)
	}
	return out
}`,
   references:{
    go:`func NormalizeTerms(q string) []string {
	stop := map[string]bool{"a": true, "an": true, "the": true, "in": true, "of": true}
	var cur []byte
	var raw []string
	flush := func() {
		if len(cur) > 0 {
			raw = append(raw, strings.ToLower(string(cur)))
			cur = nil
		}
	}
	for i := 0; i < len(q); i++ {
		c := q[i]
		if (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') {
			cur = append(cur, c)
		} else {
			flush()
		}
	}
	flush()
	seen := map[string]bool{}
	var out []string
	for _, t := range raw {
		if len(t) < 2 || stop[t] || seen[t] {
			continue
		}
		seen[t] = true
		out = append(out, t)
	}
	return out
}`,
    java:`List<String> normalizeTerms(String q) {
    Set<String> stop = Set.of("a", "an", "the", "in", "of");
    List<String> out = new ArrayList<>();
    Set<String> seen = new HashSet<>();
    for (String w : q.toLowerCase().split("[^a-z0-9]+")) {
        if (w.length() >= 2 && !stop.contains(w) && seen.add(w)) out.add(w);
    }
    return out;
}`,
    python:`def normalize_terms(q: str) -> list[str]:
    stop = {"a", "an", "the", "in", "of"}
    out, seen = [], set()
    for w in re.split(r"[^a-z0-9]+", q.lower()):
        if len(w) >= 2 and w not in stop and w not in seen:
            seen.add(w)
            out.append(w)
    return out`,
   },
   points:['标准化小写并剔除标点分隔','过滤 stop words 停用词与过短噪声单字','去重保持干净 Term 集合提高精准度与缩减索引体积'],
   explain:'高质量 Analyzer 流水线通常即由 Character Filter（去 HTML）→ Tokenizer（切词）→ Token Filter（小写/停用词/同义词）组成。',
  },
 ],
};
