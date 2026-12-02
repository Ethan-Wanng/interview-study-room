import type {AiLevel} from '../journey';

export const noZeroCopy:AiLevel={
 id:'no-zero-copy',
 title:'零拷贝 sendfile / mmap 与内核态开销优化',
 summary:'传统 read+write 四次拷贝四次切换剖析、mmap 与 sendfile + DMA SG-Copy 零拷贝路径',
 lessons:[
  {
   title:'为什么普通代码写 `read(file)` + `write(socket)` 传大文件这么费 CPU？',
   body:'假设要从磁盘把一个 1GB 视频文件吐给网卡发走，传统常规代码写两行：\n`buf = read(diskFd); write(sockFd, buf);`\n看一看操作系统背地里默默干了多少苦力：\n**4 次上下文切换 + 4 次数据拷贝**：\n1) read 系统调用：用户态 → 内核态（切换 1），DMA 把磁盘搬进内核 Page Cache（拷贝 1）；\n2) CPU 把内核 Page Cache 搬进应用 buf 数组（拷贝 2），内核态 → 用户态（切换 2）；\n3) write 系统调用：用户态 → 内核态（切换 3），CPU 把应用 buf 拷进内核 Socket 缓冲（拷贝 3）；\n4) DMA 把 Socket 缓冲搬进网卡发送（拷贝 4），内核态 → 用户态（切换 4）。\n发现没？应用拿到数据原封不动吐回去，压根没改动字节，中间两次由 CPU 亲自搬进再搬出用户态的复制纯属浪费生命！',
   code:`传统 read+write：磁盘 ─DMA─► PageCache ─CPU─► AppBuf ─CPU─► SockBuf ─DMA─► 网卡  (4次拷贝, 4次切换)
ZeroCopy sendfile：磁盘 ─DMA─► PageCache ───────────(SG-DMA散播零CPU拷贝)──────────► 网卡  (仅2次DMA拷贝!)`,
   explain:[
    {at:'传统 read+write：',text:'数据先被 CPU 搬到应用进程的用户空间，又立刻被 CPU 原路搬回内核网络缓冲，且还废掉宝贵的 CPU L1/L2 缓存。'},
    {at:'ZeroCopy sendfile：',text:'有了 Linux sendfile + 网卡 SG-DMA，数据根本不进用户空间，CPU 只需传几个字节的偏移描述符，实现零 CPU 拷贝直发网卡！'},
   ],
  },
  {
   title:'mmap vs sendfile：什么时候用哪个？（Kafka 与 RocketMQ 的选择差异）',
   body:'零拷贝并不是完全“0 次拷贝”，而是**让 CPU 0 次搬运字节、尽量跳过用户态**：\n一、**`sendfile`（Kafka 选用）**：文件完全不经用户空间直接传给网卡。一次系统调用（2 次切换），结合现代网卡 Gather-Scatter DMA，只需 2 次纯粹由 DMA 芯片负责的搬运。缺点：应用层碰不到内容本身（如果要应用层先做 GZIP 加密或拼接修改就不行）；\n二、**`mmap`（RocketMQ 选用）**：把内核页缓存的一片磁盘区间直接内存映射进用户进程虚拟地址里（跳过一次内核↔用户拷贝，但还剩 1 次内核缓冲间移动与缺页中断开销）。好处是进程可以像操作内存数组一样直接改里面字节或读小块消息，极其适合频繁随机小读写。',
  },
  {
   title:'自己动手写：一个零拷贝 vs 传统拷贝传输代价模拟器',
   body:'按你选的语言补全 CopyBenchmark：输入若干块传输字节量，对比统计传统 read+write（每块 4 次上下文切换 + 2 次 CPU 内存拷贝 + 2 次 DMA）与 sendfile 零拷贝（整块单次调用 2 次切换 + 0 次 CPU 拷贝 + 2 次 DMA）的 CPU 拷贝总量。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 CompareTransfer：累加传统模型 CPU 拷贝与切换开销对比 sendfile。',
       '在操场运行查看两者消耗差异。',
      ],
      expect:'classic: cpuCopy=2048B switches=8\nzeroCopy: cpuCopy=0B switches=2',
     },
     code:`package main

import "fmt"

type Stat struct {
	cpuBytes int
	switches int
}

func CompareTransfer(chunkSizes []int) (Stat, Stat) {
	var classic, zc Stat
	// TODO 1：传统模式每个块带来 2*sz 字节 CPU 拷贝与 4 次上下文切换
	// TODO 2：sendfile 零拷贝模式 0 字节 CPU 拷贝，且汇总到一次发送总共仅 2 次上下文切换（若 chunkSizes 非空）
	_ = chunkSizes
	return classic, zc
}

func main() {
	c, z := CompareTransfer([]int{512, 512})
	fmt.Printf("classic: cpuCopy=%dB switches=%d\\n", c.cpuBytes, c.switches)
	fmt.Printf("zeroCopy: cpuCopy=%dB switches=%d\\n", z.cpuBytes, z.switches)
}`,
     explain:[
      {at:'package main',to:'var classic, zc Stat',text:'定义对比结构体统计 CPU 搬运与系统态切换开销。'},
      {at:'// TODO 1：',to:'return classic, zc',text:'TODO：分别核算传统循环与零拷贝发送时的拷贝字节与上下文切换。'},
      {at:'func main() {',to:'z.switches)',text:'传入两个 512B 块，直接打印数据对比结果。'},
     ],
     solution:{
      code:`package main

import "fmt"

type Stat struct {
	cpuBytes int
	switches int
}

func CompareTransfer(chunkSizes []int) (Stat, Stat) {
	var classic, zc Stat
	for _, sz := range chunkSizes {
		classic.cpuBytes += sz * 2
		classic.switches += 4
	}
	if len(chunkSizes) > 0 {
		zc.switches = 2
	}
	return classic, zc
}

func main() {
	c, z := CompareTransfer([]int{512, 512})
	fmt.Printf("classic: cpuCopy=%dB switches=%d\\n", c.cpuBytes, c.switches)
	fmt.Printf("zeroCopy: cpuCopy=%dB switches=%d\\n", z.cpuBytes, z.switches)
}`,
      explain:[
       {at:'package main',to:'zc.switches = 2',text:'传统方案每次 read+write 都要白白经过两趟 CPU 内存复制和 4 次切换；sendfile 零 CPU 拷贝一次搞定。'},
       {at:'return classic, zc',to:'z.switches)',text:'运行输出对比数值。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 compareTransfer 方法计算拷贝代价。',
       '在操场运行校验输出。',
      ],
      expect:'classic: cpu=2048 sw=8 | zeroCopy: cpu=0 sw=2',
     },
     code:`import java.util.*;

public class Main {
    static String compareTransfer(int[] chunks) {
        int cCpu = 0, cSw = 0, zCpu = 0, zSw = chunks.length > 0 ? 2 : 0;
        // TODO：累计每个块传统路径造成的 2*sz CPU 拷贝和 4 次状态切换
        return "classic: cpu=" + cCpu + " sw=" + cSw + " | zeroCopy: cpu=" + zCpu + " sw=" + zSw;
    }

    public static void main(String[] args) {
        System.out.println(compareTransfer(new int[]{512, 512}));
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'return "classic:',text:'TODO：对比 FileChannel.transferTo（sendfile 封装）与常规流的开销差距。'},
      {at:'public static void main(',to:'System.out.println(compareTransfer(new int[]{512, 512}));',text:'输出对比报表。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static String compareTransfer(int[] chunks) {
        int cCpu = 0, cSw = 0, zCpu = 0, zSw = chunks.length > 0 ? 2 : 0;
        for (int sz : chunks) {
            cCpu += sz * 2;
            cSw += 4;
        }
        return "classic: cpu=" + cCpu + " sw=" + cSw + " | zeroCopy: cpu=" + zCpu + " sw=" + zSw;
    }

    public static void main(String[] args) {
        System.out.println(compareTransfer(new int[]{512, 512}));
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'return "classic:',text:'统计经典方案多出的两次用户空间往返开销。'},
       {at:'public static void main(',to:'System.out.println(compareTransfer(new int[]{512, 512}));',text:'运行输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 compare_transfer 函数对比两种传输路径。',
       '在操场运行校验输出。',
      ],
      expect:'classic=(2048, 8) zeroCopy=(0, 2)',
     },
     code:`def compare_transfer(chunks: list[int]):
    c_cpu = c_sw = 0
    # TODO：累加经典 2*sz CPU 拷贝与每块 4 次切换，并生成零拷贝统计 (0, 2)
    z = (0, 2 if chunks else 0)
    return (c_cpu, c_sw), z

c, z = compare_transfer([512, 512])
print(f"classic={c} zeroCopy={z}")`,
     explain:[
      {at:'def compare_transfer(',to:'return (c_cpu, c_sw), z',text:'TODO：对比传统缓冲搬运与 os.sendfile 零拷贝路径差异。'},
      {at:'c, z = compare_transfer(',to:'print(f"classic={c} zeroCopy={z}")',text:'验证输出。'},
     ],
     solution:{
      code:`def compare_transfer(chunks: list[int]):
    c_cpu = c_sw = 0
    for sz in chunks:
        c_cpu += sz * 2
        c_sw += 4
    z = (0, 2 if chunks else 0)
    return (c_cpu, c_sw), z

c, z = compare_transfer([512, 512])
print(f"classic={c} zeroCopy={z}")`,
      explain:[
       {at:'def compare_transfer(',to:'return (c_cpu, c_sw), z',text:'累加经典拷贝与上下文切换，对比零 CPU 拷贝优势。'},
       {at:'c, z = compare_transfer(',to:'print(f"classic={c} zeroCopy={z}")',text:'打印结果。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'no-zero-copy-1',
   q:'在 Linux 下使用经典 `read()` 加 `write()` 把一个磁盘文件通过网络原样发给客户端，底层总共发生多少次数据拷贝与态切换？',
   options:['2 次数据拷贝和 2 次态切换','4 次数据拷贝和 4 次态切换','0 次数据拷贝和 1 次态切换','8 次数据拷贝和 2 次态切换'],
   why:['2 次拷贝 2 次切换接近 sendfile 零拷贝最优表现，不是传统 read+write。','','没有任何系统传输能不经过一次复制就把磁盘内容搬去网卡。','单组 read+write 对应 4 次状态切换（进入与返回各两次）及 4 次数据流转。'],
   answer:1,
   explain:'read(进内核→DMA进PageCache→CPU进用户Buf→回用户)；write(进内核→CPU进SockBuf→DMA进网卡→回用户)，共 4 拷贝 4 切换。',
   interview:'q-4d79d9e36de19dab',
  },
  {
   id:'no-zero-copy-2',
   q:'Nginx 发送静态图片和 Kafka 发送百万消息给消费者时之所以吞吐极其惊人，它们绕过用户态内存直发网卡主要依靠 Linux 哪个系统调用？',
   options:['fork 系统调用创建子进程','sendfile 零拷贝系统调用','chmod 修改用户读写权掩码','execve 原地替换新进程映像'],
   why:['fork 用于创建新子进程，不是数据传输通路。','','chmod 用于改动权限位。','execve 负责加载并替换当前进程要跑的可执行代码。'],
   answer:1,
   explain:'sendfile 让内核 Page Cache（配合 SG-DMA）直接由硬件把数据送进网卡队列，全程不经过应用程序用户态缓冲。',
   interview:'q-1ff0f10ea03551b5',
  },
  {
   id:'no-zero-copy-3',
   type:'multi',
   q:'结合架构对比 `mmap` 与 `sendfile` 这两种常见的零拷贝技术，以下哪些表述准确？（多选）',
   options:['sendfile 最适合纯原样文件转发','mmap 让用户可直接按字节读取文件','两者都大幅削减无谓 CPU 拷贝','sendfile 适合边加密修改边吐字节'],
   why:['','','','如果需要进程在用户态读取字节执行加密压缩或文本拼装，无法直接套用纯内核旁路 sendfile，此时应用缓冲或 mmap 更适合。'],
   answers:[0,1,2],
   explain:'Kafka 用 sendfile 实现 broker→consumer 极速直吐（代价是不在 broker 做复杂解压改包），RocketMQ 则靠 mmap 实现高频消息读写。',
  },
  {
   id:'no-zero-copy-4',
   type:'judge',
   q:'“零拷贝（Zero-Copy）”在操作系统语境下的准确含义是：彻底连一次物理搬运都没有，磁盘磁头直接用光速穿透网线。',
   answer:false,
   explain:'零拷贝针对的是“消除 CPU 参与的无意义内存复制”和“绕开应用用户态空间中转”，磁盘与网卡之间依然有硬件 DMA 控制器在默默搬运！',
   interview:'q-4c5f1e650374e6f3',
  },
  {
   id:'no-zero-copy-5',
   type:'fill',
   q:'现代网卡与存储控制器不用劳烦 CPU 一个字节一个字节搬数据，而是由专门的硬件通道直接在内存和外设间整块传送数据，这个控制器叫做 ____（Direct Memory Access）。',
   accepted:['DMA','dma'],
   explain:'释放 CPU 去做业务逻辑计算，把枯燥的字节搬运交给 DMA 控制器，是零拷贝提速的硬件前提。',
  },
  {
   id:'no-zero-copy-6',
   q:'虽然 `sendfile` 与内核 Page Cache 对连续大文件极为友好，但当需要读取一个超过物理内存几十倍的超巨型文件做流式加密时？',
   options:['用流式分块加 TLS 加密或考虑 Direct I/O','用 mmap 把 500GB 文件一次性读满内存','改掉内核版本去掉所有网络层协议','关闭进程线程强制所有协程暂停读取'],
   why:['','超大冷文件走 Page Cache 可能挤掉所有正常热文件缓存甚至耗光可用页。','改掉内核协议会直接丧失网络通信能力。','停掉读取根本完不成加密外发业务。'],
   answer:0,
   explain:'sendfile 不能在内核做自定义应用层加密，超大单次冷读也应避免污染 Page Cache 挤走热点缓存（必要时走分块小缓冲或 Direct I/O）。',
  },
  {
   id:'no-zero-copy-7',
   type:'short',
   q:'结合日常中间件（例如 Kafka 或 Nginx 发送文件），简述 sendfile 开启 SG-DMA 之后的数据通路是如何精简到只剩 2 次硬件拷贝的？',
   reference:'传统路径数据要从 磁盘 -> 内核 PageCache -> 用户空间 Buffer -> 内核 Socket Buffer -> 网卡。开启 sendfile + 网卡 Gather/Scatter DMA 后：1) 第 1 次是 DMA 控制器把磁盘数据搬入内核 Page Cache；2) CPU 不搬数据正文，只把 Page Cache 里的内存地址偏移量和长度描述符塞进 Socket 描述符；3) 第 2 次是网卡 DMA 根据地址描述符直接跨过内核 Socket 拷贝从 Page Cache 把字节收集（Gather）发往网卡。全程零次 CPU 复制、且不涉足应用用户空间。',
   points:['第1次 DMA 把磁盘块搬进内核 Page Cache','CPU 仅向 Socket 写描述符指针与长度，跳过用户态','第2次 SG-DMA 直接依据指针把数据从 Page Cache 送进网卡'],
   explain:'记住两步 DMA 和传指针描述符，这道操作系统面试题就拿了满分。',
  },
  {
   id:'no-zero-copy-8',
   type:'code',
   q:'请编写零拷贝适用性决策函数 CanUseSendfile：如果响应需要经过服务端压缩（needCompress）、应用层加密（needEncrypt）或者文件大小小于 4KB 阈值（size < 4096）时返回 false（走普通流更划算或必需）；仅当直传非加密大文件时返回 true。',
   code:`// TODO: 判断是否适合启用 sendfile 零拷贝通道`,
   reference:`func CanUseSendfile(size int, needCompress, needEncrypt bool) bool {
	if needCompress || needEncrypt || size < 4096 {
		return false
	}
	return true
}`,
   references:{
    go:`func CanUseSendfile(size int, needCompress, needEncrypt bool) bool {
	if needCompress || needEncrypt || size < 4096 {
		return false
	}
	return true
}`,
    java:`boolean canUseSendfile(int size, boolean needCompress, boolean needEncrypt) {
    return !needCompress && !needEncrypt && size >= 4096;
}`,
    python:`def can_use_sendfile(size: int, need_compress: bool, need_encrypt: bool) -> bool:
    return not need_compress and not need_encrypt and size >= 4096`,
   },
   points:['应用需要改写/压缩/加密字节时不能走盲传 sendfile','太小的数据块内嵌写出甚至比发额外系统调用更省','仅直传大文件/静态块启用零拷贝'],
   explain:'小文件有时放进应用缓冲连着 HTTP 响应头拼一个包写出，反而少一次系统调用。',
  },
 ],
};

export const noTroubleshoot:AiLevel={
 id:'no-troubleshoot',
 title:'高 CPU、TIME_WAIT 与网络排障实战',
 summary:'pprof / perf 火焰图找热点、TCP 异常指标定位与 tcpdump 抓包排错路线图',
 lessons:[
  {
   title:'CPU 突然飙升到 100% 时，别瞎猜：5 步锁定病根',
   body:'一、`top -H -p <pid>`（或 `pidstat`）：看看是业务应用自己跑死循环，还是别人进程、还是系统内核态（`%sy` 过高常对应频繁锁竞争/系统调用/上下文切换，或 GC 狂扫 `gc`）；\n二、拉性能火焰图（Go 用 `go tool pprof` / Java 用 `async-profiler` + JFR / Python 用 `py-spy`）：火焰图**横向越宽的函数越吃 CPU**（平顶山峰就是罪魁祸首，常见元凶是死循环正则回溯、无效 JSON 全量序列化、未加缓存的暴力遍历）；\n三、如果接口卡慢但 CPU 只有 5% 怎么回事？那叫**阻塞等待**（Off-CPU）：线程全堵在等慢 SQL、下游 RPC 超时、或发生了锁冲突/死锁！此时查协程堆栈/Thread Dump 一抓一个准。',
  },
  {
   title:'网络连接发不出去、偶尔 RST 重置：排查四件套',
   body:'怀疑网络抽风别互相推锅，按“由近及远”四步取证：\n一、先看 DNS 与端口可达：`dig domain` 看解析对了没；`nc -zv ip port` / `curl -v` 测连通；\n二、`ss -s` 与 `netstat -s`（或 `nstat`）：看 `TIME_WAIT` 是不是几万条耗光了本地临时端口，看有没有全连接队列溢出（`ListenDrops` / `TCPExtListenOverflows`）或大量重传；\n三、用 `tcpdump -i any port 8080 -w cap.pcap` 抓包放 Wireshark 分析：到底是谁发了第一个 `[FIN]` 还是冷不丁丢了个 `[RST]` 重置了连接；谁回复迟了 3000ms！',
   code:`# 排障实操命令速查表
top -H -p 1842                  # 看单个进程内吃 CPU 最高的具体线程
ss -s                           # 一行总览 Established / TimeWait / Closed 等套接字规模
tcpdump -i eth0 host 10.0.1.5 -nn -c 200 -w debug.pcap   # 不反解域名直接抓取关键目标 200 个包`,
   explain:[
    {at:'top -H -p 1842',text:'定位具体哪条子线程一直在空转；结合 printf "%x" 把线程 TID 转十六进制去 JVM thread dump 里搜。'},
    {at:'ss -s',text:'毫秒判断是否存在端口耗尽级别的 TIME_WAIT 或 CLOSE_WAIT（后者通常是自己代码忘了调用 Close()！）。'},
    {at:'tcpdump -i eth0',text:'用事实说话的终极武器：抓下来发了什么包、隔了几毫秒回的包，一目了然。'},
   ],
  },
  {
   title:'自己动手写：一个线上状态指标异常诊断器',
   body:'按你选的语言补全 DiagnoseIncident：输入一段模拟采样指标（cpuPct、closeWaitCount、listenDrops、gcPct），按诊断规则识别最主要根因标签（优先级：全连接溢出 `"accept_queue_overflow"` > 自身忘记关连接 `"fd_leak_close_wait"` > GC 抖动/CPU 打满 `"gc_or_cpu_thrash"` > 正常 `"healthy"`）。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 Diagnose：按指标阈值判断故障类别并返回精准建议标签。',
       '在操场运行校验不同线上故障样本下的诊断输出。',
      ],
      expect:'case1 -> fd_leak_close_wait\ncase2 -> accept_queue_overflow\ncase3 -> gc_or_cpu_thrash\ncase4 -> healthy',
     },
     code:`package main

import "fmt"

type Metrics struct {
	CpuPct         int
	GcPct          int
	CloseWaitCount int
	ListenDrops    int
}

func Diagnose(m Metrics) string {
	// TODO：
	// 1) ListenDrops > 0 -> "accept_queue_overflow"
	// 2) CloseWaitCount > 500 -> "fd_leak_close_wait"
	// 3) CpuPct >= 85 || GcPct >= 30 -> "gc_or_cpu_thrash"
	// 4) 否则 -> "healthy"
	return ""
}

func main() {
	fmt.Println("case1 ->", Diagnose(Metrics{CpuPct: 20, CloseWaitCount: 1200}))
	fmt.Println("case2 ->", Diagnose(Metrics{CpuPct: 40, ListenDrops: 12}))
	fmt.Println("case3 ->", Diagnose(Metrics{CpuPct: 95, GcPct: 40}))
	fmt.Println("case4 ->", Diagnose(Metrics{CpuPct: 25}))
}`,
     explain:[
      {at:'package main',to:'ListenDrops    int',text:'定义覆盖内核丢包、连接泄漏与计算/GC 压力的核查维度。'},
      {at:'func Diagnose(',to:'return ""',text:'TODO：依照线上常见故障根因优先级给出确诊标签。'},
      {at:'func main() {',to:'Diagnose(Metrics{CpuPct: 25}))',text:'输入四类典型故障样本检查自动归因结果。'},
     ],
     solution:{
      code:`package main

import "fmt"

type Metrics struct {
	CpuPct         int
	GcPct          int
	CloseWaitCount int
	ListenDrops    int
}

func Diagnose(m Metrics) string {
	if m.ListenDrops > 0 {
		return "accept_queue_overflow"
	}
	if m.CloseWaitCount > 500 {
		return "fd_leak_close_wait"
	}
	if m.CpuPct >= 85 || m.GcPct >= 30 {
		return "gc_or_cpu_thrash"
	}
	return "healthy"
}

func main() {
	fmt.Println("case1 ->", Diagnose(Metrics{CpuPct: 20, CloseWaitCount: 1200}))
	fmt.Println("case2 ->", Diagnose(Metrics{CpuPct: 40, ListenDrops: 12}))
	fmt.Println("case3 ->", Diagnose(Metrics{CpuPct: 95, GcPct: 40}))
	fmt.Println("case4 ->", Diagnose(Metrics{CpuPct: 25}))
}`,
      explain:[
       {at:'package main',to:'return "healthy"',text:'ListenDrops 说明握手完成队列溢满；CloseWait 飙高十有八九是对方断了而本地应用忘记 Close() 句柄；CPU/GC 飙高抓火焰图找热点分配。'},
       {at:'func main() {',to:'Diagnose(Metrics{CpuPct: 25}))',text:'运行检验输出。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 diagnose 判断线上异常状态。',
       '在操场运行校验输出。',
      ],
      expect:'case1 -> fd_leak_close_wait\ncase2 -> accept_queue_overflow\ncase3 -> gc_or_cpu_thrash\ncase4 -> healthy',
     },
     code:`public class Main {
    static String diagnose(int cpu, int gc, int closeWait, int listenDrops) {
        // TODO：listenDrops > 0 -> accept_queue_overflow；closeWait > 500 -> fd_leak_close_wait；cpu>=85||gc>=30 -> gc_or_cpu_thrash；其余 healthy
        return "";
    }

    public static void main(String[] args) {
        System.out.println("case1 -> " + diagnose(20, 0, 1200, 0));
        System.out.println("case2 -> " + diagnose(40, 0, 0, 12));
        System.out.println("case3 -> " + diagnose(95, 40, 0, 0));
        System.out.println("case4 -> " + diagnose(25, 0, 0, 0));
    }
}`,
     explain:[
      {at:'public class Main {',to:'return "";',text:'TODO：编写排障自动决策树。'},
      {at:'public static void main(',to:'System.out.println("case4 -> " + diagnose(25, 0, 0, 0));',text:'校验四组情况输出。'},
     ],
     solution:{
      code:`public class Main {
    static String diagnose(int cpu, int gc, int closeWait, int listenDrops) {
        if (listenDrops > 0) return "accept_queue_overflow";
        if (closeWait > 500) return "fd_leak_close_wait";
        if (cpu >= 85 || gc >= 30) return "gc_or_cpu_thrash";
        return "healthy";
    }

    public static void main(String[] args) {
        System.out.println("case1 -> " + diagnose(20, 0, 1200, 0));
        System.out.println("case2 -> " + diagnose(40, 0, 0, 12));
        System.out.println("case3 -> " + diagnose(95, 40, 0, 0));
        System.out.println("case4 -> " + diagnose(25, 0, 0, 0));
    }
}`,
      explain:[
       {at:'public class Main {',to:'return "healthy";',text:'按内核丢包、句柄泄漏和高压计算层级判断。'},
       {at:'public static void main(',to:'System.out.println("case4 -> " + diagnose(25, 0, 0, 0));',text:'运行验证。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 diagnose 函数。',
       '在操场运行校验输出。',
      ],
      expect:'case1 -> fd_leak_close_wait\ncase2 -> accept_queue_overflow\ncase3 -> gc_or_cpu_thrash\ncase4 -> healthy',
     },
     code:`def diagnose(cpu: int, gc: int, close_wait: int, listen_drops: int) -> str:
    # TODO：按队列溢出、CloseWait 泄漏、CPU/GC 高压顺序诊断
    return ""

print("case1 ->", diagnose(20, 0, 1200, 0))
print("case2 ->", diagnose(40, 0, 0, 12))
print("case3 ->", diagnose(95, 40, 0, 0))
print("case4 ->", diagnose(25, 0, 0, 0))`,
     explain:[
      {at:'def diagnose(',to:'return ""',text:'TODO：实现线上故障归因判断逻辑。'},
      {at:'print("case1 ->",',to:'print("case4 ->", diagnose(25, 0, 0, 0))',text:'运行核对输出。'},
     ],
     solution:{
      code:`def diagnose(cpu: int, gc: int, close_wait: int, listen_drops: int) -> str:
    if listen_drops > 0:
        return "accept_queue_overflow"
    if close_wait > 500:
        return "fd_leak_close_wait"
    if cpu >= 85 or gc >= 30:
        return "gc_or_cpu_thrash"
    return "healthy"

print("case1 ->", diagnose(20, 0, 1200, 0))
print("case2 ->", diagnose(40, 0, 0, 12))
print("case3 ->", diagnose(95, 40, 0, 0))
print("case4 ->", diagnose(25, 0, 0, 0))`,
      explain:[
       {at:'def diagnose(',to:'return "healthy"',text:'四级判定规则。'},
       {at:'print("case1 ->",',to:'print("case4 ->", diagnose(25, 0, 0, 0))',text:'验证输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'no-troubleshoot-1',
   q:'登录线上一台机器发现本机出现了大量停滞在 `CLOSE_WAIT` 状态的 TCP 连接，这最直接指向的问题是？',
   options:['自己代码收包后忘 Close()','物理光纤被挖掘机挖断','远端服务器故意不发送 FIN','域名解析服务器配置写错'],
   why:['','光纤断掉根本收不到对端通知进入 CLOSE_WAIT。','恰好是因为对方已经发完了 FIN 而我方迟迟不发自己的 FIN 才停在 CLOSE_WAIT！','域名解析失败连接根本建不起来。'],
   answer:0,
   explain:'TIME_WAIT 常属于正常主动断链后的等待；CLOSE_WAIT 堆积则是被动收到了对端 FIN 却在自己代码逻辑里漏调连接 `Close()`，铁定存在资源泄漏。',
   interview:'q-94fc03cdda96b367',
  },
  {
   id:'no-troubleshoot-2',
   q:'利用 CPU 性能采样生成的“火焰图”（Flame Graph）排查接口变慢或高 CPU 时，判定核心消耗元凶重点应看火焰的？',
   options:['横向平顶最宽的那一层函数','竖向叠得颜色最红最深的一层','文件创建时间最靠近零点的层','函数英文字母最长的那一条记录'],
   why:['','高度代表调用栈深度，不等于真正耗在计算时间最多（且颜色多为随机区分）。','创建时间与运行时热点毫无关系。','函数命名长短不决定耗时比重。'],
   answer:0,
   explain:'火焰图横轴代表样本占比宽度：顶部平缓延展的“平顶山头”意味着 CPU 大把时间都在这个函数体内执行（Self Time 高）。',
   interview:'q-076449b355ef6734',
  },
  {
   id:'no-troubleshoot-3',
   type:'multi',
   q:'在排查某服务偶发报错“connection reset by peer”或超时问题时，有价值的取证抓包动作包含哪些？（多选）',
   options:['用 tcpdump 按目标 IP/端口抓 pcap','统计 ss -s 看状态数量分布','查接口链路日志里慢请求耗时','核对上下游连接池及空闲超时设置'],
   why:['','','',''],
   answers:[0,1,2,3],
   explain:'结合抓包时序（谁先发的 RST/FIN）、连接状态分布、链路耗时日志与两端 IdleTimeout 参数校验，可以客观还原并消除断连重置。',
   interview:'q-b515960b47d0fb77',
  },
  {
   id:'no-troubleshoot-4',
   type:'judge',
   q:'发现服务器 P99 响应时间飙到 5 秒但 CPU 使用率只有 3% 时，这说明 CPU 性能还非常富裕，多半是请求被阻塞在等锁、慢 SQL 或下游外部超时上。',
   answer:true,
   explain:'CPU 低延迟却极高（Off-CPU 阻塞）是典型的 I/O 或锁卡死特征，此时应该去看 Thread Dump / Goroutine Profile 或慢查询日志，而非盲看 CPU 火焰图。',
  },
  {
   id:'no-troubleshoot-5',
   type:'fill',
   q:'在 Linux 命令行下抓取指定网卡或端口的真实 TCP 报文导出成 `.pcap` 文件再用 Wireshark 剖析的经典抓包工具命令叫做 ____。',
   accepted:['tcpdump','Tcpdump'],
   explain:'加上 `-nn` 禁用域名反解、加上 `-w file.pcap` 原封存盘再拉回本地图形剖析，非常高效。',
  },
  {
   id:'no-troubleshoot-6',
   q:'排查发现 `top` 里 `%sy`（系统内核态 CPU 占比）高达 60% 以上而非正常的 `%us` 用户态为主，最常见的原因在于？',
   options:['频繁触发系统调用与锁上下文切换','应用程序里加了太多中文注释文字','前端页渲染出来的图片颜色太多样','数据库表主键用了自增的大整数'],
   why:['','注释不进编译后的二进制文件运行态。','前端图片渲染算力发生在浏览器本机。','自增 BIGINT 在存储中完全常规高性能。'],
   answer:0,
   explain:'海量无锁/抢锁自旋、极端频繁的小块读写系统调用或过度开数千线程引发内核调度风暴，会把 `%sy` 拉到异常高位。',
  },
  {
   id:'no-troubleshoot-7',
   type:'short',
   q:'对比 `TIME_WAIT` 过多与 `CLOSE_WAIT` 过多在代码排障上的本质区别，各自对应的解决思路是什么？',
   reference:'TIME_WAIT 出现在主动发 FIN 断开连接的一方（这是 TCP 正常的 2MSL 收尾），大量堆积通常是因为高并发下“疯狂建短连接又不断主动关闭”（如未复用 HTTP/Redis 连接池）；解决思路是客户端启用并正确归还连接池。CLOSE_WAIT 出现在被动收到对端 FIN 断开的一方：对端都通知不发了，我方本该紧跟着 close() 释放句柄，却卡在 CLOSE_WAIT，100% 是自己代码处理完读/写异常后忘了调用 `close()` 关闭 socket，引发文件描述符泄漏；必须排查补齐连接关闭路径。',
   points:['TIME_WAIT 在主动关闭端：常因高频短连接未复用，靠连接池消除','CLOSE_WAIT 在被动接收 FIN 端：因代码漏调 close 导致句柄泄漏','用 defer/try-with-resources 确保所有分支安全回收关闭'],
   explain:'看到 CLOSE_WAIT 飙高，马上回代码查 HTTP response 或 socket 哪里漏了 close。',
  },
  {
   id:'no-troubleshoot-8',
   type:'code',
   q:'请编写“线上请求百毫秒毛刺追踪过滤器”SlowTraceFilter：给定所有采样链路 `{TraceID, DurationMs}`，筛出耗时大于等于 thresholdMs 的慢链路并按耗时从高到低降序返回它们的 TraceID。',
   code:`// TODO: 筛出超阈值的慢请求并按耗时降序输出`,
   reference:`func SlowTraceIDs(traces []struct{ ID string; Ms int }, threshold int) []string {
	var hits []struct{ ID string; Ms int }
	for _, t := range traces {
		if t.Ms >= threshold {
			hits = append(hits, t)
		}
	}
	sort.Slice(hits, func(i, j int) bool { return hits[i].Ms > hits[j].Ms })
	out := make([]string, len(hits))
	for i, h := range hits {
		out[i] = h.ID
	}
	return out
}`,
   references:{
    go:`func SlowTraceIDs(traces []struct{ ID string; Ms int }, threshold int) []string {
	var hits []struct{ ID string; Ms int }
	for _, t := range traces {
		if t.Ms >= threshold {
			hits = append(hits, t)
		}
	}
	sort.Slice(hits, func(i, j int) bool { return hits[i].Ms > hits[j].Ms })
	out := make([]string, len(hits))
	for i, h := range hits {
		out[i] = h.ID
	}
	return out
}`,
    java:`List<String> slowTraceIds(List<Map.Entry<String, Integer>> traces, int threshold) {
    return traces.stream()
        .filter(e -> e.getValue() >= threshold)
        .sorted((a, b) -> Integer.compare(b.getValue(), a.getValue()))
        .map(Map.Entry::getKey)
        .toList();
}`,
    python:`def slow_trace_ids(traces: list[tuple[str, int]], threshold: int) -> list[str]:
    hits = [t for t in traces if t[1] >= threshold]
    hits.sort(key=lambda t: -t[1])
    return [t[0] for t in hits]`,
   },
   points:['按阈值过滤掉正常高速请求','按耗时降序锁定影响最大的 P99 样本','输出对应 TraceID 供日志链路直查'],
   explain:'排障时从最长 P99 TraceID 逆向翻查每个子 Span 的 SQL 与 RPC 耗时，能快速拆解究竟慢在哪里。',
  },
 ],
};
