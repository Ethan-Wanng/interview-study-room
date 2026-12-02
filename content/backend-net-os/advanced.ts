import type {AiLevel} from '../journey';

export const noMemoryVm:AiLevel={
 id:'no-memory-vm',
 title:'虚拟内存、Page Cache 与 OOM 防护',
 summary:'虚拟地址映射、内核页缓存脏页刷盘、Swap 抖动与容器 OOM Killer 避坑',
 lessons:[
  {
   title:'为什么每个进程都觉得自己独享好几 GB 连续内存？',
   body:'进程在代码里拿到的指针地址并不是物理内存条编号，而是**虚拟内存地址**。操作系统借助 CPU 里的 MMU + 页表，按 4KB 内存页（Page）把虚拟地址按需映射到真实物理页帧：\n一、隔离与安全：进程 A 写自己的地址 0x400010 绝不会改坏进程 B 的同地址数据；\n二、惰性分配与写时复制（COW）：刚申请 1GB 或 Redis `fork()` 子进程拍 RDB 快照时，操作系统只复制页表让父子进程指向同一批只读物理页，只有谁真的改动某一页才现复制那 4KB；\n三、警惕 Page Cache 吃空看似空闲的 RAM：Linux 会自动把剩余物理内存拿去缓存刚读写过的磁盘文件块（`free -h` 里的 `buff/cache`），所以可用余量别只看 `free`，要看 `available`！',
   code:`# free -h 看真实剩余内存重点盯 available，别被 buff/cache 吓唬
              total        used        free      shared  buff/cache   available
Mem:           15Gi       4.2Gi       0.8Gi       120Mi        10Gi        10.5Gi`,
   explain:[
    {at:'total        used',to:'Mem:',text:'used 仅 4.2Gi，绝大部分看起来“被吃掉”的 10Gi 其实是内核顺手做文件加速的 Page Cache。'},
    {at:'10.5Gi',text:'available 代表只要应用程序真要分配内存，内核可随时瞬间收回 Page Cache 腾出来的安全可用量。'},
   ],
  },
  {
   title:'容器里的 OOM Killer 与内存泄漏常见元凶',
   body:'如果程序持续增长突破容器 cgroup memory limit 限额，Linux 内核会触发 **OOM Killer**（Out-Of-Memory Killer）直接根据 `oom_score` 挑出吃内存大户发 SIGKILL 杀掉（退出码 137）。\n工程排雷三要点：\n一、大文件导入导出**别 `ReadAll` 一把全读进内存**：必须用流式分块读写（Stream Chunk），把内存水位线死锁在几十 KB；\n二、长生命期全局 Map/Cache 如果只往里放不加容量淘汰或 TTL，迟早撑爆 OOM；\n三、JVM / Go 在 Docker 容器里要正确设内存软硬上限（Go 1.19+ 的 `GOMEMLIMIT`、JVM `-XX:MaxRAMPercentage`），别按宿主机总内存去算阈值。',
  },
  {
   title:'自己动手写：一个基于容量上界的页缓冲池（Page Cache / Eviction）',
   body:'按你选的语言补全 BoundedPagePool：模拟操作系统按 4KB 页号缓存磁盘读结果，容量达到 maxPages 满时按先进先出或最近未用淘汰最旧一页后再载入新页，避免无限膨胀 OOM。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 BoundedPool.Access：命中计数 hits++ 并返回；未命中加载并维持 len <= cap，满时先驱逐最旧页。',
       '在操场运行校验容量限制下的命中次数与缺页淘汰顺序。',
      ],
      expect:'hits=1 misses=4 final=[3 4]',
     },
     code:`package main

import "fmt"

type BoundedPool struct {
	cap    int
	pages  []int
	hits   int
	misses int
}

func (p *BoundedPool) Access(pageID int) {
	// TODO 1：如果在 p.pages 中命中 pageID：p.hits++、将其挪到切片末尾（最近刚用）并 return
	// TODO 2：未命中则 p.misses++；若 len(p.pages) >= p.cap 丢弃队头 p.pages[0]，再 append(p.pages, pageID)
}

func main() {
	bp := &BoundedPool{cap: 2}
	for _, id := range []int{1, 2, 1, 3, 4} {
		bp.Access(id)
	}
	fmt.Printf("hits=%d misses=%d final=%v\\n", bp.hits, bp.misses, bp.pages)
}`,
     explain:[
      {at:'package main',to:'misses int',text:'模拟固定页框容量下的页缓存与命中/缺页指标。'},
      {at:'func (p *BoundedPool) Access(',to:'}',text:'TODO：实现 LRU 页命中刷新与满框淘汰最旧页。'},
      {at:'func main() {',to:'bp.pages)',text:'依次访问页 1, 2, 1(命中), 3(淘汰2), 4(淘汰1)，验证剩余 [3 4]。'},
     ],
     solution:{
      code:`package main

import "fmt"

type BoundedPool struct {
	cap    int
	pages  []int
	hits   int
	misses int
}

func (p *BoundedPool) Access(pageID int) {
	for i, id := range p.pages {
		if id == pageID {
			p.hits++
			p.pages = append(append(p.pages[:i], p.pages[i+1:]...), id)
			return
		}
	}
	p.misses++
	if len(p.pages) >= p.cap {
		p.pages = p.pages[1:]
	}
	p.pages = append(p.pages, pageID)
}

func main() {
	bp := &BoundedPool{cap: 2}
	for _, id := range []int{1, 2, 1, 3, 4} {
		bp.Access(id)
	}
	fmt.Printf("hits=%d misses=%d final=%v\\n", bp.hits, bp.misses, bp.pages)
}`,
      explain:[
       {at:'package main',to:'return',text:'遍历检测是否在缓冲框内：命中则将页挪向尾部刷新保鲜度。'},
       {at:'p.misses++',to:'p.pages = append(p.pages, pageID)',text:'缺页时若已满框先把最老冷页踢出，保住绝对物理上限防 OOM。'},
       {at:'func main() {',to:'bp.pages)',text:'运行检验。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 access 方法用 LinkedHashSet/List 实现有界页缓冲池。',
       '在操场运行校验输出。',
      ],
      expect:'hits=1 misses=4 final=[3, 4]',
     },
     code:`import java.util.*;

public class Main {
    static final int cap = 2;
    static final List<Integer> pages = new ArrayList<>();
    static int hits = 0, misses = 0;

    static void access(int pageId) {
        // TODO：命中移到表尾并 hits++；未命中 misses++ 满框淘汰头部页
    }

    public static void main(String[] args) {
        for (int id : List.of(1, 2, 1, 3, 4)) access(id);
        System.out.println("hits=" + hits + " misses=" + misses + " final=" + pages);
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'}',text:'TODO：实现带容量限制的页淘汰与刷新机制。'},
      {at:'public static void main(',to:'System.out.println("hits=" + hits + " misses=" + misses + " final=" + pages);',text:'校验命中数与最终驻留页列表。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static final int cap = 2;
    static final List<Integer> pages = new ArrayList<>();
    static int hits = 0, misses = 0;

    static void access(int pageId) {
        int idx = pages.indexOf(pageId);
        if (idx >= 0) {
            hits++;
            pages.remove(idx);
            pages.add(pageId);
            return;
        }
        misses++;
        if (pages.size() >= cap) pages.remove(0);
        pages.add(pageId);
    }

    public static void main(String[] args) {
        for (int id : List.of(1, 2, 1, 3, 4)) access(id);
        System.out.println("hits=" + hits + " misses=" + misses + " final=" + pages);
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'return;',text:'用移除+尾插更新访问顺序刷新活跃页框。'},
       {at:'misses++;',to:'pages.add(pageId);',text:'超限前优先踢出头端冷页再装入新页。'},
       {at:'public static void main(',to:'System.out.println("hits=" + hits + " misses=" + misses + " final=" + pages);',text:'运行验证。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 BoundedPool.access 完成有界页缓冲命中与驱逐。',
       '在操场运行校验输出。',
      ],
      expect:'hits=1 misses=4 final=[3, 4]',
     },
     code:`class BoundedPool:
    def __init__(self, cap: int):
        self.cap = cap
        self.pages = []
        self.hits = self.misses = 0

    def access(self, page_id: int):
        # TODO：命中刷新末尾，未命中满框弹出头部再写入
        pass

bp = BoundedPool(2)
for pid in [1, 2, 1, 3, 4]:
    bp.access(pid)
print(f"hits={bp.hits} misses={bp.misses} final={bp.pages}")`,
     explain:[
      {at:'class BoundedPool:',to:'pass',text:'TODO：维护固定容量页帧顺序与驱逐策略。'},
      {at:'bp = BoundedPool(2)',to:'print(f"hits={bp.hits} misses={bp.misses} final={bp.pages}")',text:'验证输出。'},
     ],
     solution:{
      code:`class BoundedPool:
    def __init__(self, cap: int):
        self.cap = cap
        self.pages = []
        self.hits = self.misses = 0

    def access(self, page_id: int):
        if page_id in self.pages:
            self.hits += 1
            self.pages.remove(page_id)
            self.pages.append(page_id)
            return
        self.misses += 1
        if len(self.pages) >= self.cap:
            self.pages.pop(0)
        self.pages.append(page_id)

bp = BoundedPool(2)
for pid in [1, 2, 1, 3, 4]:
    bp.access(pid)
print(f"hits={bp.hits} misses={bp.misses} final={bp.pages}")`,
      explain:[
       {at:'class BoundedPool:',to:'return',text:'命中移至表尾保活。'},
       {at:'self.misses += 1',to:'self.pages.append(page_id)',text:'缺页满容淘汰队首再写入新页。'},
       {at:'bp = BoundedPool(2)',to:'print(f"hits={bp.hits} misses={bp.misses} final={bp.pages}")',text:'验证输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'no-memory-vm-1',
   q:'Linux 服务器用 `free -h` 查看时，发现 free 只剩几百 MB 但 buff/cache 占着 10GB，评估“程序还能安全申请多少内存”应该看哪一列？',
   options:['看 free 剩余空闲页数值','看 available 可回收估算值','看 shared 跨进程临时内存','看 swap 已交换出磁盘字节数'],
   why:['Linux 故意拿富余空闲 RAM 做磁盘文件缓存提高性能，这并不意味着真的“缺内存”。','','shared 仅代表 tmpfs 等共享段占用。','swap 是慢速磁盘后备空间而非高速可用物理 RAM。'],
   answer:1,
   explain:'Page Cache 可以在应用需要申请堆内存的瞬间无损释放（脏页回写完即可），available 才是真正反映充裕度的口径。',
  },
  {
   id:'no-memory-vm-2',
   q:'Redis 做 BGSAVE 或传统服务器 `fork()` 出子进程瞬间，虽然主进程占了 8GB 内存，却不会立刻额外暴涨 8GB，底层依赖的技术是？',
   options:['写时复制 Copy-On-Write','自动开启了 GZIP 无损压缩','临时把内存全部卸载进了 CPU','立即断开了一半以上客户端连接'],
   why:['','COW 与内存字典压缩无关。','CPU 缓存容量仅几十 MB，塞不下 GB 级数据。','fork() 对现有 TCP 连接无任何中断副作用。'],
   answer:0,
   explain:'fork() 只复制页表把父子指针指向同一批只读物理页；只有主进程期间真的改写了其中某个 4KB 内存页，内核才会单独复制一页出来。',
   interview:'q-abf6ed0c4ad00169',
  },
  {
   id:'no-memory-vm-3',
   type:'multi',
   q:'线上 Kubernetes 容器出现退出码 Exit 137（OOMKilled），常见排查与预防办法包含哪些？（多选）',
   options:['避免对大文件用 ReadAll 一把加载','把本地进程内存缓存设置容量上限','容器场景配置运行时内存目标上限','多开几十个后台日志轮转协程压惊'],
   why:['','','','额外无界开协程本身也在加大内存与栈分配压力，毫无帮助。'],
   answers:[0,1,2],
   explain:'流式分块读写、给进程内缓存限制最大大小/淘汰数并设置 runtime 软上限（GOMEMLIMIT/MaxRAMPercentage）能有效杜绝 OOMKilled。',
  },
  {
   id:'no-memory-vm-4',
   type:'judge',
   q:'程序代码里直接拿到的 64 位指针数值就是物理内存条上的硬件芯片地址，进程间只要猜中这个数值就能随意互相偷读内存。',
   answer:false,
   explain:'应用访问的全是经过 OS 页表 + MMU 隔离翻译的“虚拟地址”，跨进程天然隔离根本触碰不到别的进程页表。',
  },
  {
   id:'no-memory-vm-5',
   type:'fill',
   q:'当物理内存耗尽突破限额时，Linux 内核会触发 ____ 机制挑选高分占用大户进程直接发 SIGKILL 强制杀掉以保住系统存活。',
   accepted:['OOM Killer','OOM','oom killer','oom-killer'],
   explain:'遇到被莫名重启又不留应用 Panic 日志的进程，检查系统日志 `dmesg | grep -i oom` 十有八九是它下的手。',
  },
  {
   id:'no-memory-vm-6',
   q:'开启了较大的 Swap 磁盘分区却发现数据库在高峰期偶尔极度卡顿掉帧，最可能的原因是？',
   options:['冷热内存页在磁盘频繁换入换出','磁盘驱动器忘记勾选格式化选项','CPU 核心温度下降到了零度以下','终端窗口把字号字体设得太小了'],
   why:['','未格式化连 Swap 文件区都挂载不上去。','高温降频才会变慢，与 Swap 换页机制无关。','终端字号与内核换页延迟毫无关系。'],
   answer:0,
   explain:'磁盘读写比内存慢好几个数量级，哪怕是 NVMe SSD，高并发随机换页（Swap Thrashing）也会瞬间把 P99 拖垮。数据库服务器常关闭或极小化 swappiness。',
  },
  {
   id:'no-memory-vm-7',
   type:'short',
   q:'为什么做 2GB 大 CSV 文件导出或下载时，用“全部读入内存拼接再返回”会拖崩整台服务器？应该怎么重构？',
   reference:'如果在接口里一口气 ReadAll 2GB 文件并 JSON/CSV 编码，单次请求就占用数 GB 堆内存，只要同时来 4 个用户并发导出立刻把容器撑爆触发 OOMKilled；并且首字节响应极慢。重构方案是改用流式分块输出（Streaming / Chunked Response）：数据库游标或磁盘每次只读几百行（如 500 行缓冲），写满一块就立刻 Flush 刷给网络 socket，整条请求周期内存永远平稳在几 MB 之内。',
   points:['全量加载会导致单并发多 GB 峰值并触发 OOMKilled','改成游标分批读取与边读边吐的 Chunked 流式响应','把峰值内存压恒定在固定小缓冲区水平'],
   explain:'“大文件或批量结果一律走流式处理”，是后端内存防爆最核心的第一法则。',
  },
  {
   id:'no-memory-vm-8',
   type:'code',
   q:'请编写流式分块传输辅助函数 StreamChunks：给定总数据长度 totalBytes 与单块缓冲区上限 chunkLimit（>0），逐次返回每批应该读写的字节大小列表，确保任何时候单次驻留内存不超过 chunkLimit。',
   code:`// TODO: 将总量按上限分块切分，保证内存有界`,
   reference:`func StreamChunks(totalBytes, chunkLimit int) []int {
	if totalBytes <= 0 || chunkLimit <= 0 {
		return nil
	}
	var out []int
	for rem := totalBytes; rem > 0; rem -= chunkLimit {
		if rem >= chunkLimit {
			out = append(out, chunkLimit)
		} else {
			out = append(out, rem)
		}
	}
	return out
}`,
   references:{
    go:`func StreamChunks(totalBytes, chunkLimit int) []int {
	if totalBytes <= 0 || chunkLimit <= 0 {
		return nil
	}
	var out []int
	for rem := totalBytes; rem > 0; rem -= chunkLimit {
		if rem >= chunkLimit {
			out = append(out, chunkLimit)
		} else {
			out = append(out, rem)
		}
	}
	return out
}`,
    java:`List<Integer> streamChunks(int totalBytes, int chunkLimit) {
    List<Integer> out = new ArrayList<>();
    if (totalBytes <= 0 || chunkLimit <= 0) return out;
    for (int rem = totalBytes; rem > 0; rem -= chunkLimit) {
        out.add(Math.min(rem, chunkLimit));
    }
    return out;
}`,
    python:`def stream_chunks(total_bytes: int, chunk_limit: int) -> list[int]:
    if total_bytes <= 0 or chunk_limit <= 0:
        return []
    out = []
    rem = total_bytes
    while rem > 0:
        n = min(rem, chunk_limit)
        out.append(n)
        rem -= n
    return out`,
   },
   points:['防零与负数输入越界','每次截取不超过 chunkLimit 的块大小','尾块按剩余实际长度收口，全流程空间复杂度可控'],
   explain:'将任意 GB 级载荷切分成 64KB 恒定小块边读边传，服务器跑 100 路并发导出也安稳如山。',
  },
 ],
};

export const noIoEpoll:AiLevel={
 id:'no-io-epoll',
 title:'阻塞 I/O、epoll 多路复用与 Reactor 模型',
 summary:'理解同步阻塞与非阻塞、select/poll/epoll O(1) 就绪回调、LT/ET 与 Reactor 分发',
 lessons:[
  {
   title:'为什么老式“一个连接一个线程”扛不住 C10K（万级并发）？',
   body:'一个网络请求到达服务端拆成两阶段：\n阶段 1：**等待内核网卡收到数据包并拷进内核接收缓冲**（网络漫长等待期）；\n阶段 2：**把数据从内核缓冲拷贝到应用内存并用 CPU 计算**。\n在传统阻塞 I/O（BIO）模型下，一个连接 `recv()` 等不到数据，整个操作系统线程就挂起睡死；想接 1 万个长连接就得建 1 万个线程——光线程栈切页表就把机器压垮了。',
  },
  {
   title:'I/O 多路复用演化：从 select/poll 的 O(N) 到 epoll 的 O(活跃数)',
   body:'既然 1 万个连接同一毫秒通常只有几十个真正有消息到达：\n一、**select / poll**：把这 1 万个 fd 列表每次全量拷贝给内核，让内核从头到尾轮询 O(N) 检查一遍；select 还有默认 1024 上限，连接越多人就越卡；\n二、**Linux epoll** 三板斧（Go netpoller、Nginx、Redis、Netty 底层心脏）：\n1) `epoll_create` 建好一棵内核红黑树 + 一条就绪双链表；\n2) 新连接只需 `epoll_ctl` 挂上红黑树一次，不用每次全量重复传数组；\n3) 当某张网卡触发硬中断收完数据时，回调钩子顺手把那个活跃 fd 挂进就绪链表！\n4) `epoll_wait` 一返回拿到的**全都是真正有数据待处理的活跃 fd**（复杂度仅 O(实际就绪连接数)），单线程 Reactor 事件循环再分派给读/写回调或业务线程池！',
   code:`// Reactor 触发模式两兄弟
// 1. 水平触发 LT（默认）：缓冲区只要还有未读数据，下次 epoll_wait 还会继续提醒你（安全省心）
// 2. 边缘触发 ET（高效）：只在状态变化那一下触发一次！要求设为非阻塞并循环 read 到 EAGAIN 为止`,
   explain:[
    {at:'// 1. 水平触发 LT',text:'LT 模式容错率高，即便一次没把 10KB 全部读完，下一轮还会接着唤醒通知。'},
    {at:'// 2. 边缘触发 ET',text:'ET 减少了大量重复无用通知，但必须把 socket 设成 Non-blocking 并循环读完直报 EAGAIN，不然剩下的半截数据再也不被唤醒！'},
   ],
  },
  {
   title:'自己动手写：一个单线程 Reactor 事件循环分发器（含 ET 模式耗尽循环）',
   body:'按你选的语言补全 Reactor.Step：模拟 epoll 就绪列表一次弹出带有事件标志与接收队列的 fd；若是 ET（边缘触发）必须用循环持续读取完其当前缓冲的所有包直到返回 empty/EAGAIN，而 LT 仅单次读取当前一条再等待下轮继续触发。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 Reactor.PollOnce：根据触发模式 edgeTriggered 决定一次性耗尽缓冲区还是只读一条。',
       '在操场运行校验 ET 单轮全部消费 vs LT 分批消费行为。',
      ],
      expect:'ET cycle1=[p1 p2] rem=0\nLT cycle1=[p1] rem=1',
     },
     code:`package main

import "fmt"

type Sock struct {
	id     string
	chunks []string
}

func DrainOnce(s *Sock, edgeTriggered bool) []string {
	var out []string
	// TODO：若 len(s.chunks) == 0 直接返回；若非 edgeTriggered 只读第 1 块 s.chunks[0]；若为 edgeTriggered 循环读光整个 s.chunks
	return out
}

func main() {
	s1 := &Sock{id: "et", chunks: []string{"p1", "p2"}}
	s2 := &Sock{id: "lt", chunks: []string{"p1", "p2"}}
	fmt.Printf("ET cycle1=%v rem=%d\\n", DrainOnce(s1, true), len(s1.chunks))
	fmt.Printf("LT cycle1=%v rem=%d\\n", DrainOnce(s2, false), len(s2.chunks))
}`,
     explain:[
      {at:'package main',to:'chunks []string',text:'定义模拟套接字及其接收队列。'},
      {at:'func DrainOnce(',to:'return out',text:'TODO：区分 LT（可读读一条）与 ET（循环读到 EAGAIN 耗尽）差异。'},
      {at:'func main() {',to:'len(s2.chunks))',text:'分别按 ET 与 LT 驱动一轮事件循环，观测剩余缓冲数。'},
     ],
     solution:{
      code:`package main

import "fmt"

type Sock struct {
	id     string
	chunks []string
}

func DrainOnce(s *Sock, edgeTriggered bool) []string {
	var out []string
	if len(s.chunks) == 0 {
		return out
	}
	if !edgeTriggered {
		out = append(out, s.chunks[0])
		s.chunks = s.chunks[1:]
		return out
	}
	for len(s.chunks) > 0 {
		out = append(out, s.chunks[0])
		s.chunks = s.chunks[1:]
	}
	return out
}

func main() {
	s1 := &Sock{id: "et", chunks: []string{"p1", "p2"}}
	s2 := &Sock{id: "lt", chunks: []string{"p1", "p2"}}
	fmt.Printf("ET cycle1=%v rem=%d\\n", DrainOnce(s1, true), len(s1.chunks))
	fmt.Printf("LT cycle1=%v rem=%d\\n", DrainOnce(s2, false), len(s2.chunks))
}`,
      explain:[
       {at:'package main',to:'if !edgeTriggered {',text:'空队列安全退出；进入触发模式分流处理。'},
       {at:'out = append(out, s.chunks[0])',to:'return out',text:'LT 每次安全消费一条，剩余交由下轮继续触发提醒。'},
       {at:'for len(s.chunks) > 0 {',to:'return out',text:'ET 模式下必须在当次回调里循环排空全部数据，避免饥饿漏读。'},
       {at:'func main() {',to:'len(s2.chunks))',text:'运行检验输出。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 drainOnce：根据 et 标记完成全排空或单次消费。',
       '在操场运行校验输出。',
      ],
      expect:'ET cycle1=[p1, p2] rem=0\nLT cycle1=[p1] rem=1',
     },
     code:`import java.util.*;

public class Main {
    static List<String> drainOnce(Deque<String> buf, boolean et) {
        List<String> out = new ArrayList<>();
        // TODO：非 ET 仅 poll 一条；ET 循环 poll 光所有数据
        return out;
    }

    public static void main(String[] args) {
        Deque<String> s1 = new ArrayDeque<>(List.of("p1", "p2"));
        Deque<String> s2 = new ArrayDeque<>(List.of("p1", "p2"));
        System.out.println("ET cycle1=" + drainOnce(s1, true) + " rem=" + s1.size());
        System.out.println("LT cycle1=" + drainOnce(s2, false) + " rem=" + s2.size());
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'return out;',text:'TODO：实现水平触发和边缘触发单轮消费模型。'},
      {at:'public static void main(',to:'System.out.println("LT cycle1=" + drainOnce(s2, false) + " rem=" + s2.size());',text:'验证两轮差异。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static List<String> drainOnce(Deque<String> buf, boolean et) {
        List<String> out = new ArrayList<>();
        if (buf.isEmpty()) return out;
        if (!et) {
            out.add(buf.pollFirst());
            return out;
        }
        while (!buf.isEmpty()) out.add(buf.pollFirst());
        return out;
    }

    public static void main(String[] args) {
        Deque<String> s1 = new ArrayDeque<>(List.of("p1", "p2"));
        Deque<String> s2 = new ArrayDeque<>(List.of("p1", "p2"));
        System.out.println("ET cycle1=" + drainOnce(s1, true) + " rem=" + s1.size());
        System.out.println("LT cycle1=" + drainOnce(s2, false) + " rem=" + s2.size());
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'if (buf.isEmpty()) return out;',text:'先处理非空判断边界。'},
       {at:'if (!et) {',to:'return out;',text:'水平触发模式单次消费一条，保留其余包下轮唤醒继续读取。'},
       {at:'while (!buf.isEmpty())',to:'return out;',text:'ET 模式下持续读取直到队列为空模拟遇 EAGAIN。'},
       {at:'public static void main(',to:'System.out.println("LT cycle1=" + drainOnce(s2, false) + " rem=" + s2.size());',text:'运行验证。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 drain_once 区分 ET 与 LT 逻辑。',
       '在操场运行校验输出。',
      ],
      expect:"ET cycle1=['p1', 'p2'] rem=0\nLT cycle1=['p1'] rem=1",
     },
     code:`def drain_once(buf: list[str], et: bool) -> list[str]:
    # TODO：非 et 仅 pop(0) 一条；et 全部弹出清空
    return []

s1, s2 = ["p1", "p2"], ["p1", "p2"]
print(f"ET cycle1={drain_once(s1, True)} rem={len(s1)}")
print(f"LT cycle1={drain_once(s2, False)} rem={len(s2)}")`,
     explain:[
      {at:'def drain_once(',to:'return []',text:'TODO：实现单条读取（LT）与全量排空读取（ET）。'},
      {at:'s1, s2 =',to:'print(f"LT cycle1={drain_once(s2, False)} rem={len(s2)}")',text:'验证输出。'},
     ],
     solution:{
      code:`def drain_once(buf: list[str], et: bool) -> list[str]:
    if not buf:
        return []
    if not et:
        return [buf.pop(0)]
    out = list(buf)
    buf.clear()
    return out

s1, s2 = ["p1", "p2"], ["p1", "p2"]
print(f"ET cycle1={drain_once(s1, True)} rem={len(s1)}")
print(f"LT cycle1={drain_once(s2, False)} rem={len(s2)}")`,
      explain:[
       {at:'def drain_once(',to:'return out',text:'LT 只取一个元素保留其余；ET 一次抽干缓冲区避免饿死剩余包。'},
       {at:'s1, s2 =',to:'print(f"LT cycle1={drain_once(s2, False)} rem={len(s2)}")',text:'运行检查输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'no-io-epoll-1',
   q:'Linux `epoll` 在管理 10 万条高并发长连接时远比 `select / poll` 快得多，最核心的原因在于？',
   options:['靠回调只返有活的活跃链表','把全部网线改成了十万兆光纤','直接在客户端内存运行服务器','用单个整型取代了整个操作系统'],
   why:['','软件层系统调用不改变任何物理介质光纤。','服务器状态依旧驻留服务端进程，与在客户端运行无关。','epoll 是 Linux 内核提供的原生多路复用机制而非取代系统。'],
   answer:0,
   explain:'select/poll 每次调用都要把全量 fd 数组来回拷贝并从头扫 O(N)；epoll 用红黑树长存节点并靠网卡完成回调挂载进就绪队列，每次只返回活跃 fd 复杂度 O(1)。',
   interview:'q-c27a84be9ecfdf3e',
  },
  {
   id:'no-io-epoll-2',
   q:'在 epoll 边缘触发（ET）模式下把某个连接当成普通阻塞 read 只读前 512 字节后就退出回调，后续如果不来新数据会导致？',
   options:['剩下的 1KB 积在缓冲不再唤醒','系统自动再重发一遍完全体提示','内核立即帮你把余下字节发去打印','旧连接会自动提权成为管理员角色'],
   why:['','不会：只在状态由不可读变可读的一瞬唤醒一次，这就是 ET 跟 LT 最大的区别。','内核不会拿用户数据去外发。','I/O 触发模式完全不影响操作系统安全权限。'],
   answer:0,
   explain:'ET 模式像边缘触发器一样只敲一次门；必须设为非阻塞并循环 `read()` 直到返回 `EAGAIN / EWOULDBLOCK` 表示彻底读光为止。',
   interview:'q-79ca7d2d3eb09607',
  },
  {
   id:'no-io-epoll-3',
   type:'multi',
   q:'下列哪些著名高性能开源组件或运行时在底层普遍重度使用 Reactor / epoll / kqueue 多路复用事件模型？（多选）',
   options:['Nginx 反向代理与 Web 服务器','Redis 单线程命令核心','Go 网络轮询器 netpoller','普通单机离线命令行文本编辑器'],
   why:['','','','普通单机同步小工具通常只读写一个终端或本地文件，不需要管理上万并发网络连接。'],
   answers:[0,1,2],
   explain:'Nginx、Redis、Netty、Node.js（libuv）以及 Go 的网络调度器底层全是 I/O 多路复用驱动的非阻塞事件循环。',
   interview:'q-91a8f84073b3f1fe',
  },
  {
   id:'no-io-epoll-4',
   type:'judge',
   q:'所谓“非阻塞 I/O”就是当数据还没到时 `recv` 函数也别傻等，直接报一个未就绪错立刻返回；但若写一个 `while(true)` 死循环空转一直盲问它，会把 CPU 烧满 100%。',
   answer:true,
   explain:'真正的工程解法不是死循环瞎问（Busy Polling），而是把一堆非阻塞 fd 全部交给 `epoll_wait` 阻塞休眠等待，哪个真有数据才醒来处理哪个。',
  },
  {
   id:'no-io-epoll-5',
   type:'fill',
   q:'经典的 ____ 模型（如 Netty 与 Nginx）核心思想是“只用少量 IO 事件监听线程等待多路复用就绪事件，收到事件后再分发（dispatch）给对应的读取器或计算线程池”。',
   accepted:['Reactor','reactor','反应器'],
   explain:'Reactor 模式把网络 I/O 等待的耦合从业务计算线程中彻底拆了出来。',
   interview:'q-c6f65211e594ea8c',
  },
  {
   id:'no-io-epoll-6',
   q:'Go 语言写服务端接口时程序员写起来像同步阻塞的 `conn.Read(buf)`，为什么它却依然跑出和手写 epoll 一样极高的并发？',
   options:['Go 运行时底层悄悄托管成了挂起协程','Go 在编译阶段把网络全改成了本地磁盘','Go 强迫每一个连接必须挂起物理 CPU','Go 在发包之前先停下来等所有用户睡醒'],
   why:['','网络连接依然是网络 socket，不是本地磁盘文件。','Go 让出了 M 物理线程去调度其他就绪 G，没有傻占核空等。','不可能等待人类睡醒再发包。'],
   answer:0,
   explain:'Go Runtime 的 netpoller 在后台把每个 socket 都设成 Non-blocking 挂进 epoll/kqueue，上层读取未就绪时把当前 goroutine 挂起（gopark），底层就绪再唤醒，写起来像同步，跑起来完全异步。',
  },
  {
   id:'no-io-epoll-7',
   type:'short',
   q:'在 Reactor 架构中，为什么一般不要直接在负责 `epoll_wait` 事件循环的主线程里同步跑耗时 200ms 的重 CPU 密码计算或慢 DB 查询？',
   reference:'因为同一个 Reactor EventLoop 线程往往同时盯着几千几万个客户端连接的网络事件分发。如果在回调函数里同步阻塞了 200ms，意味着这 200ms 内整条事件循环完全冻住，其他 9999 个已经收到数据的健康连接全部无人派发，整体 P99 延迟直线爆炸。重计算与阻塞型第三方调用必须丢到独立的 Worker 线程池执行，EventLoop 只负责高速收发与解析分发。',
   points:['单一 EventLoop 线程服务成千上万并发连接','阻塞回调会卡死所有其余就绪连接的网络派发','耗时计算或阻塞库应卸载进后台业务线程池'],
   explain:'Redis 单线程最忌执行耗时命令、Node/Netty EventLoop 严禁阻塞操作，背后全都是同一个道理。',
  },
  {
   id:'no-io-epoll-8',
   type:'code',
   q:'请编写事件派发掩码检查器 HasReadyEvent：已知事件可读标志 READ_MASK=1、可写标志 WRITE_MASK=2、错误标志 ERR_MASK=4；给定就绪位图 mask，判断是否存在可读或错误需要触发读回调（返回 true/false）。',
   code:`// TODO: 检查 epoll 返回事件掩码是否触发读或异常回调`,
   reference:`func ShouldRead(mask int) bool {
	const readMask, errMask = 1, 4
	return mask&(readMask|errMask) != 0
}`,
   references:{
    go:`func ShouldRead(mask int) bool {
	const readMask, errMask = 1, 4
	return mask&(readMask|errMask) != 0
}`,
    java:`boolean shouldRead(int mask) {
    return (mask & (1 | 4)) != 0;
}`,
    python:`def should_read(mask: int) -> bool:
    return (mask & (1 | 4)) != 0`,
   },
   points:['使用位与运算 & 提取特定事件标志位','错误标志 EPOLLERR 也应进入读/关闭收尾路径避免泄漏连接','非零判定返回布尔结果'],
   explain:'遇到对端强行断连发来的 EPOLLERR/EPOLLHUP 时如果不触发读取处理并关闭 fd，fd 会一直在就绪队列上死循环报警 CPU 100%。',
  },
 ],
};
