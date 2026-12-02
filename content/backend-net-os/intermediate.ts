import type {AiLevel} from '../journey';

export const noHttpTls:AiLevel={
 id:'no-http-tls',
 title:'HTTP/1.1 vs HTTP/2、Keep-Alive 与 TLS 握手',
 summary:'队头阻塞、多路复用、HTTPS 非对称协商与对称加密会话复用',
 lessons:[
  {
   title:'从 HTTP/1.1 到 HTTP/2 再到 HTTP/3，每一代到底在优化什么？',
   body:'一、HTTP/1.0：每次请求都要重新三次握手建 TCP、发完即断开，延迟极高；\n二、HTTP/1.1：**Keep-Alive 连接复用**，一条 TCP 连接可连续发多个请求；但同连接上请求必须一问一答排队（**应用层队头阻塞 HoL**），浏览器不得不同一域名开 6 条并发 TCP 连接；\n三、HTTP/2：**二进制分帧 + 单连接多路复用** + 头部压缩 HPACK：一个连接上并发交错发十几个 Stream 帧而不阻塞；但它跑在单条 TCP 上，只要底层丢 1 个 TCP 包，整条连接的所有 HTTP/2 流都要等重传（传输层 TCP 队头阻塞）；\n四、HTTP/3（基于 UDP 的 QUIC）：每个流独立丢包重传互不卡死，还把建连+TLS 握手合在 0~1 RTT 完成。',
  },
  {
   title:'HTTPS 为什么“既用非对称加密又用对称加密”？',
   body:'直接用 RSA / ECDHE 等非对称算法加密全部视频/JSON 太慢（开销大数百倍）；纯用 AES 对称加密又没法在公网上安全传私钥。\nHTTPS（TLS 1.2 / 1.3）结合了两者优点：\n一、握手前半段用**数字证书 + 公钥非对称验签（CA 链防中间人篡改）**配合 ECDHE 算法安全协商出“本次临时共享对称密钥”；\n二、握手完之后传输海量业务正文时，一律改用**高速对称加密（AES-GCM / ChaCha20）**。\nTLS 1.3 还把握手从 2 RTT 压缩到 1 RTT，开启 Session Ticket 甚至能实现 0-RTT 恢复。',
   code:`# TLS 1.3 握手关键路径（只需 1 个 RTT！）
Client ── ClientHello (支持加密套件 + 临时公钥) ──────────► Server
Client ◄── ServerHello + 证书 + 确认签名 + Finished ──────── Server
Client ── (立刻用协商好的对称密钥加密发送 HTTP 请求) ───► Server`,
   explain:[
    {at:'Client ── ClientHello',text:'客户端一上来就附上密钥协商参数，省掉一轮来回。'},
    {at:'Client ◄── ServerHello',text:'服务端一次性返回选中套件、CA 证书链及防篡改签名。'},
    {at:'Client ── (立刻用协商好',text:'仅 1 个往返即可进入高速对称加密通道；后续复用 Session Ticket 更省 CPU。'},
   ],
  },
  {
   title:'自己动手写：一个支持 Keep-Alive 与复用上限的 HTTP 客户端连接池',
   body:'按你选的语言补全 HttpPool：调用 Acquire(host) 获取空闲复用连接；若超过 maxReuse 次数或池空则新建连接记录；调用 Release(host, conn) 若未达复用上限则归还池子复用，否则关闭丢弃。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 HttpPool.Acquire 与 Release：优先复用空闲连接，达到 maxReuse 上限则淘汰新建。',
       '在操场运行校验 4 次请求下实际新建 TCP 连接的次数。',
      ],
      expect:'dialCount=2 reusedCount=2',
     },
     code:`package main

import "fmt"

type Conn struct {
	uses int
}

type HttpPool struct {
	maxReuse int
	idle     map[string][]*Conn
	dials    int
	reuses   int
}

func (p *HttpPool) Acquire(host string) *Conn {
	// TODO 1：若 p.idle[host] 非空，弹出最后一个连接、reuses++ 并返回；否则 dials++ 返回新建 &Conn{}
	return &Conn{}
}

func (p *HttpPool) Release(host string, c *Conn) {
	// TODO 2：c.uses++；若 c.uses < p.maxReuse 放回 p.idle[host] 供下次复用
}

func main() {
	p := &HttpPool{maxReuse: 2, idle: map[string][]*Conn{}}
	for i := 0; i < 4; i++ {
		c := p.Acquire("api.pay")
		p.Release("api.pay", c)
	}
	fmt.Printf("dialCount=%d reusedCount=%d\\n", p.dials, p.reuses)
}`,
     explain:[
      {at:'package main',to:'reuses   int',text:'定义连接及按主机维度的空闲池和连接统计。'},
      {at:'func (p *HttpPool) Acquire(',to:'return &Conn{}',text:'TODO 1：优先从空闲栈借用，无空闲则拨号建连。'},
      {at:'func (p *HttpPool) Release(',to:'}',text:'TODO 2：归还时累加使用次数，未满上限放回复用避免 TIME_WAIT 爆炸。'},
      {at:'func main() {',to:'p.reuses)',text:'连续发起 4 次串行请求且单连接限用 2 次，应仅建 2 次连接、复用 2 次。'},
     ],
     solution:{
      code:`package main

import "fmt"

type Conn struct {
	uses int
}

type HttpPool struct {
	maxReuse int
	idle     map[string][]*Conn
	dials    int
	reuses   int
}

func (p *HttpPool) Acquire(host string) *Conn {
	list := p.idle[host]
	if n := len(list); n > 0 {
		c := list[n-1]
		p.idle[host] = list[:n-1]
		p.reuses++
		return c
	}
	p.dials++
	return &Conn{}
}

func (p *HttpPool) Release(host string, c *Conn) {
	c.uses++
	if c.uses < p.maxReuse {
		p.idle[host] = append(p.idle[host], c)
	}
}

func main() {
	p := &HttpPool{maxReuse: 2, idle: map[string][]*Conn{}}
	for i := 0; i < 4; i++ {
		c := p.Acquire("api.pay")
		p.Release("api.pay", c)
	}
	fmt.Printf("dialCount=%d reusedCount=%d\\n", p.dials, p.reuses)
}`,
      explain:[
       {at:'package main',to:'reuses   int',text:'连接池状态与指标。'},
       {at:'func (p *HttpPool) Acquire(',to:'return &Conn{}',text:'命中空闲池立刻复用连接，省去 TCP+TLS 握手耗时。'},
       {at:'func (p *HttpPool) Release(',to:'}',text:'用完归还并控制单连接生命周期轮转上限。'},
       {at:'func main() {',to:'p.reuses)',text:'验证输出。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 HttpPool 的 acquire 与 release 连接复用逻辑。',
       '在操场运行校验输出。',
      ],
      expect:'dialCount=2 reusedCount=2',
     },
     code:`import java.util.*;

public class Main {
    static final Map<String, Deque<Integer>> idle = new HashMap<>();
    static int dials = 0, reuses = 0, maxReuse = 2;

    static int acquire(String host) {
        // TODO 1：池里有则 pollFirst 并 reuses++；否则 dials++ 返回 0（已用次数）
        return 0;
    }

    static void release(String host, int uses) {
        // TODO 2：uses + 1 < maxReuse 则放回 idle
    }

    public static void main(String[] args) {
        for (int i = 0; i < 4; i++) {
            int c = acquire("api.pay");
            release("api.pay", c);
        }
        System.out.println("dialCount=" + dials + " reusedCount=" + reuses);
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'return 0;',text:'TODO 1：从池子弹出空闲 Keep-Alive 连接或拨号新连接。'},
      {at:'static void release(',to:'}',text:'TODO 2：归还并淘汰超过复用阈值的老连接。'},
      {at:'public static void main(',to:'System.out.println("dialCount=" + dials + " reusedCount=" + reuses);',text:'校验输出。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static final Map<String, Deque<Integer>> idle = new HashMap<>();
    static int dials = 0, reuses = 0, maxReuse = 2;

    static int acquire(String host) {
        Deque<Integer> q = idle.get(host);
        if (q != null && !q.isEmpty()) {
            reuses++;
            return q.pollFirst();
        }
        dials++;
        return 0;
    }

    static void release(String host, int uses) {
        int next = uses + 1;
        if (next < maxReuse) {
            idle.computeIfAbsent(host, k -> new ArrayDeque<>()).addFirst(next);
        }
    }

    public static void main(String[] args) {
        for (int i = 0; i < 4; i++) {
            int c = acquire("api.pay");
            release("api.pay", c);
        }
        System.out.println("dialCount=" + dials + " reusedCount=" + reuses);
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'return 0;',text:'池空时建立新连并计数 dials，池中有空闲连接直接复用并计数 reuses。'},
       {at:'static void release(',to:'}',text:'未超上限归还给后续请求继续复用。'},
       {at:'public static void main(',to:'System.out.println("dialCount=" + dials + " reusedCount=" + reuses);',text:'验证输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 HttpPool 的 acquire 与 release 方法。',
       '在操场运行校验输出。',
      ],
      expect:'dials= 2 reuses= 2',
     },
     code:`class HttpPool:
    def __init__(self, max_reuse: int):
        self.max_reuse = max_reuse
        self.idle = {}
        self.dials = self.reuses = 0

    def acquire(self, host: str) -> int:
        # TODO 1：空闲列表有连接则弹出并 reuses+=1；否则 dials+=1 返回 0
        return 0

    def release(self, host: str, uses: int):
        # TODO 2：uses + 1 < self.max_reuse 时塞回列表
        pass

p = HttpPool(2)
for _ in range(4):
    c = p.acquire("api.pay")
    p.release("api.pay", c)
print("dials=", p.dials, "reuses=", p.reuses)`,
     explain:[
      {at:'class HttpPool:',to:'return 0',text:'TODO 1：复用或新拨连接。'},
      {at:'def release(',to:'pass',text:'TODO 2：超限关闭，未超限放回复用。'},
      {at:'p = HttpPool(2)',to:'print("dials=", p.dials, "reuses=", p.reuses)',text:'运行验证。'},
     ],
     solution:{
      code:`class HttpPool:
    def __init__(self, max_reuse: int):
        self.max_reuse = max_reuse
        self.idle = {}
        self.dials = self.reuses = 0

    def acquire(self, host: str) -> int:
        q = self.idle.get(host)
        if q:
            self.reuses += 1
            return q.pop()
        self.dials += 1
        return 0

    def release(self, host: str, uses: int):
        if uses + 1 < self.max_reuse:
            self.idle.setdefault(host, []).append(uses + 1)

p = HttpPool(2)
for _ in range(4):
    c = p.acquire("api.pay")
    p.release("api.pay", c)
print("dials=", p.dials, "reuses=", p.reuses)`,
      explain:[
       {at:'class HttpPool:',to:'return 0',text:'空闲队列非空即直接复用，减少重复 TCP/TLS 建连。'},
       {at:'def release(',to:'self.idle.setdefault(host, []).append(uses + 1)',text:'控制单连接最多复用 max_reuse 次后自然淘汰换新。'},
       {at:'p = HttpPool(2)',to:'print("dials=", p.dials, "reuses=", p.reuses)',text:'验证输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'no-http-tls-1',
   q:'HTTPS 建立安全通道的过程同时涉及“非对称加密/签名”和“对称加密”，为什么不从头到尾全用非对称加密传输？',
   options:['非对称加解密计算太慢耗 CPU','非对称公钥没法发给浏览器','防火墙会直接阻断所有公钥包','非对称加密每次都会丢一半字节'],
   why:['','服务端公钥原本就可以通过证书公开下发给任何客户端。','防火墙正常放行 443 端口合法 TLS 握手包。','非对称算法本身也是无损数学变换，不会丢字节。'],
   answer:0,
   explain:'非对称密码运算耗时比对称加密 AES 高出几个数量级，所以只在握手协商会话密钥与验签证书身份时用非对称，后续正文一律走 AES/ChaCha20 对称加密。',
   interview:'q-712d081146d2d5cd',
  },
  {
   id:'no-http-tls-2',
   q:'HTTP/2 解决了 HTTP/1.1 在应用层的串行阻塞问题，它主要依靠的核心传输机制是？',
   options:['单连接二进制分帧多路复用','强制给每个请求建立新连接','干脆砍掉所有 HTTP 响应头部','改用明文 FTP 协议并列下载'],
   why:['','单请求新建连接正是被淘汰的 HTTP/1.0 模式。','HTTP/2 用 HPACK 压缩头部而非砍掉头部。','HTTP/2 仍完全遵循 HTTP 语义，不是 FTP。'],
   answer:0,
   explain:'HTTP/2 把报文拆成带 Stream ID 的二进制帧，多个请求与响应帧可以在同一条 TCP 连接上交错乱序传输再按 ID 组装。',
   interview:'q-bae3ef9bd253e77c',
  },
  {
   id:'no-http-tls-3',
   type:'multi',
   q:'HTTPS 客户端在 TLS 握手期间校验服务端证书时，通常会核对哪些要素来防中间人劫持？（多选）',
   options:['证书是否由受信任根 CA 签名','访问域名与证书 SAN 是否匹配','服务器是否配置了彩色背景页','服务端 CPU 型号是否符合要求'],
   why:['','','前端网页主题样式与传输层 TLS 证书安全性无关。','客户端看不到且不关心中转服务器的物理 CPU 型号。'],
   answers:[0,1],
   explain:'CA 信任链签发与域名 SAN 匹配检查（外加有效期验证）是阻止伪造中间人证书的核心防线。',
  },
  {
   id:'no-http-tls-4',
   type:'judge',
   q:'虽然 HTTP/2 支持同一条连接并发十几个请求流，但因为底层仍运行在单一 TCP 上，只要中间丢了 1 个 TCP 包，所有并发流都要暂停等待重传。',
   answer:true,
   explain:'TCP 按字节序严格交付，因此丢一个包会使后面全部包卡在内核缓冲里等待，直到 HTTP/3 改跑 UDP 之上的 QUIC 才消除这个跨流阻塞。',
  },
  {
   id:'no-http-tls-5',
   type:'fill',
   q:'HTTP/1.1 允许在响应头返回 Connection: keep-alive 来维持长连接，让多次 HTTP 请求连续复用同一条 TCP 通道，这项机制通常称为 ____。',
   accepted:['Keep-Alive','keep-alive','持久连接','连接复用'],
   explain:'微服务之间高频调用 API 如果关闭了 Keep-Alive，瞬间就会在三四次握手和 TIME_WAIT 里消耗大量核与端口。',
   interview:'q-467a0dc0db3571c5',
  },
  {
   id:'no-http-tls-6',
   q:'某后端微服务使用内置 HTTP 客户端调用上游每秒 3000 次，却经常出现“连接数打爆且大量句柄停在 TIME_WAIT”，工程代码上最可能疏漏了？',
   options:['忘记重用 Client 或未读取 Body','没有开启系统的桌面图形界面','没有把接口全部改成纯 UDP 广播','把 JSON 缩进换成了单行空格'],
   why:['','服务器本来就不应开桌面图形界面。','普通 REST HTTP/RPC API 改用连接复用即可高效解决。','JSON 缩进空格与 TCP 连接关闭及池复用毫无关系。'],
   answer:0,
   explain:'每次新建 Client（不复用 Transport 连接池）或读 HTTP 响应忘了 `resp.Body.Close()` / 未读空剩余字节，连接无法还回池子导致每次建新连接。',
  },
  {
   id:'no-http-tls-7',
   type:'short',
   q:'结合网络抓包视角，简述 HTTP/1.1 Keep-Alive 依然存在的“队头阻塞”问题与 HTTP/2 的改善方式，以及为什么还需要 HTTP/3。',
   reference:'HTTP/1.1 Keep-Alive 虽复用了同一条 TCP，但规定同一时间管道内响应必须按请求顺序一一返回：只要第 1 个慢查询没吐完，第 2、3 个请求就算早好了也得死等。HTTP/2 通过给帧打上不同 Stream ID 实现一条连接上多路并行交错收发；但单个 TCP 包一旦在公网丢失，整个 TCP 字节流全得等那 1 个包重传完才能递交上层，HTTP/3 借助 QUIC 在 UDP 之上实现流间完全独立的丢包重传控制。',
   points:['1.1 同一连接按序串行排队造成应用层队头阻塞','2.0 二进制分帧和 Stream ID 消除应用层排队','3.0 基于 QUIC/UDP 消除底层单 TCP 丢包连坐阻塞'],
   explain:'每一代协议升级都在精准打击上一代剩下来的网络时延瓶颈。',
  },
  {
   id:'no-http-tls-8',
   type:'code',
   q:'请编写“连接池使用前清理与空闲上限拦截”函数 ReturnToPool：如果请求未发生错误且 bodyDrained 为 true，并且空闲队列当前元素少于 maxIdle 时把 conn 放入空闲切片并返回 true，否则丢弃关闭返回 false。',
   code:`// TODO: 校验连接健康度与空闲上限后决定是否还回连接池`,
   reference:`func ReturnToPool(idle []int, maxIdle int, conn int, err error, bodyDrained bool) ([]int, bool) {
	if err != nil || !bodyDrained || len(idle) >= maxIdle {
		return idle, false
	}
	return append(idle, conn), true
}`,
   references:{
    go:`func ReturnToPool(idle []int, maxIdle int, conn int, err error, bodyDrained bool) ([]int, bool) {
	if err != nil || !bodyDrained || len(idle) >= maxIdle {
		return idle, false
	}
	return append(idle, conn), true
}`,
    java:`boolean returnToPool(List<Integer> idle, int maxIdle, int conn, boolean hasErr, boolean bodyDrained) {
    if (hasErr || !bodyDrained || idle.size() >= maxIdle) return false;
    idle.add(conn);
    return true;
}`,
    python:`def return_to_pool(idle: list[int], max_idle: int, conn: int, has_err: bool, body_drained: bool) -> bool:
    if has_err or not body_drained or len(idle) >= max_idle:
        return False
    idle.append(conn)
    return True`,
   },
   points:['有报错或响应体未读干净则绝不放回复用','空闲池达到 maxIdle 时丢弃防积压死连接','健康未满则安全归还复用'],
   explain:'如果响应流里还有未读字节没读完就贸然把连接还给池子，下一位复用者就会读到上一个响应残留的垃圾数据！',
  },
 ],
};

export const noProcThread:AiLevel={
 id:'no-proc-thread',
 title:'进程、线程、协程与并发竞态控制',
 summary:'调度开销、用户态协程 M:N 调度与 Worker Pool 并发限流实战',
 lessons:[
  {
   title:'进程、线程、协程：开销与隔离性差在哪里？',
   body:'一、进程（Process）：拥有独立虚拟地址空间、文件表等全套内核资源。隔离最强（一个崩不影响另一个），但创建慢、进程间通信（IPC 管道/Socket/共享内存）与上下文切换切页表最贵；\n二、线程（Thread）：操作系统调度最小单位，同一进程下共享堆内存。比进程轻很多，但每个原生线程通常吃 1~8MB 默认栈，开几万个线程会把内存撑爆、切换也得陷进内核态；\n三、用户态协程（Goroutine / Python asyncio 协程 / Java 虚拟线程）：运行态栈初始仅几 KB，遇到网络 IO 阻塞时由**语言运行时在用户态毫秒切走**去跑别的任务，内核线程继续干活不空转，单机轻松扛下十万并发连接！',
  },
  {
   title:'并发不是越多越好：无界开协程会直接把内存与下游打死',
   body:'假设来 10 万个请求，你写了 `for _, task := range tasks { go doRPC(task) }` 一把全放出去，立刻会发生两件事：\n1) 瞬间建 10 万个连接把下游数据库/API 直接打挂，而且自身堆内存 OOM；\n2) 这时必须用**固定 worker 数量的有界并发池（Worker Pool / Semaphore）**，把同时飞出去的并发请求压在可控水位（比如 16 或 64 个并发）！\n只要多个任务读写同一块内存变量，哪怕只写 `count++`（它其实是读、加一、写回三步汇编指令），也必须用 Mutex 互斥锁或 Atomic 原子操作保护。',
   code:`// 固定并发度的 Worker Pool 核心思路
jobs := make(chan Job, len(tasks))
for w := 0; w < maxWorkers; w++ { // 限定死最多同时跑 maxWorkers 个任务
    go func() { for j := range jobs { handle(j) } }()
}`,
   explain:[
    {at:'jobs := make(chan Job',text:'把待处理任务放入有界队列管道，而不是给每个任务新开一个不受限协程。'},
    {at:'for w := 0; w < maxWorkers',to:'handle(j)',text:'控制同时运行的 Worker 上限，兼顾吞吐和保护内存/下游不崩。'},
   ],
  },
  {
   title:'自己动手写：一个带互斥保护与结果有序收集的有界 Worker Pool',
   body:'按你选的语言补全 BoundedSum：限制最大并发 worker 数同时平方加工整数任务数组，安全汇总所有结果总和与已处理个数（零竞态数据竞争）。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 RunPool：用固定个 goroutine 消费任务通道，配合 Mutex / atomic 或结果通道安全求和。',
       '在操场运行校验总和（1^2+2^2+3^2+4^2=30）与并发上限下跑通。',
      ],
      expect:'sum=30 done=4',
     },
     code:`package main

import (
	"fmt"
	"sync"
)

func RunPool(nums []int, workers int) (int, int) {
	ch := make(chan int, len(nums))
	for _, n := range nums {
		ch <- n
	}
	close(ch)
	var wg sync.WaitGroup
	var mu sync.Mutex
	total, count := 0, 0
	// TODO：启动 workers 个 worker 从 ch 取出 n，算出 n*n 并用 mu 加锁累加进 total 与 count
	_ = wg
	_ = mu
	return total, count
}

func main() {
	s, c := RunPool([]int{1, 2, 3, 4}, 2)
	fmt.Printf("sum=%d done=%d\\n", s, c)
}`,
     explain:[
      {at:'package main',to:'total, count := 0, 0',text:'预填充任务队列管道并关闭写端，准备阻塞组和保护锁。'},
      {at:'// TODO：',to:'return total, count',text:'TODO：起固定数量的工人并发消费队列并在锁保护下汇合统计。'},
      {at:'func main() {',to:'fmt.Printf("sum=%d done=%d\\n", s, c)',text:'2 个工人协作处理 4 个任务并验证结果无丢失无竞态。'},
     ],
     solution:{
      code:`package main

import (
	"fmt"
	"sync"
)

func RunPool(nums []int, workers int) (int, int) {
	ch := make(chan int, len(nums))
	for _, n := range nums {
		ch <- n
	}
	close(ch)
	var wg sync.WaitGroup
	var mu sync.Mutex
	total, count := 0, 0
	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for n := range ch {
				sq := n * n
				mu.Lock()
				total += sq
				count++
				mu.Unlock()
			}
		}()
	}
	wg.Wait()
	return total, count
}

func main() {
	s, c := RunPool([]int{1, 2, 3, 4}, 2)
	fmt.Printf("sum=%d done=%d\\n", s, c)
}`,
      explain:[
       {at:'package main',to:'for w := 0; w < workers; w++ {',text:'只派生固定数目的协程避免并发失控。'},
       {at:'wg.Add(1)',to:'wg.Wait()',text:'先在锁外算好耗时逻辑 n*n，仅更新共享汇总时极短持锁，最后 Wait 等齐。'},
       {at:'return total, count',to:'fmt.Printf("sum=%d done=%d\\n", s, c)',text:'验证输出。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 runPool：用固定线程池处理任务并以 AtomicInteger 安全汇总平方和。',
       '在操场运行校验输出。',
      ],
      expect:'sum=30 done=4',
     },
     code:`import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

public class Main {
    static String runPool(List<Integer> nums, int workers) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(workers);
        AtomicInteger total = new AtomicInteger(), done = new AtomicInteger();
        // TODO：提交所有 n*n 任务到 pool 并 awaitTermination 等全部跑完后 shutdown
        pool.shutdown();
        return "sum=" + total.get() + " done=" + done.get();
    }

    public static void main(String[] args) throws Exception {
        System.out.println(runPool(List.of(1, 2, 3, 4), 2));
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'pool.shutdown();',text:'TODO：向固定线程池提交所有计算任务、关闭提交通道并阻塞等待完成。'},
      {at:'return "sum="',to:'System.out.println(runPool(List.of(1, 2, 3, 4), 2));',text:'运行验证原子汇总结算结果。'},
     ],
     solution:{
      code:`import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

public class Main {
    static String runPool(List<Integer> nums, int workers) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(workers);
        AtomicInteger total = new AtomicInteger(), done = new AtomicInteger();
        for (int n : nums) {
            pool.submit(() -> {
                total.addAndGet(n * n);
                done.incrementAndGet();
            });
        }
        pool.shutdown();
        pool.awaitTermination(5, TimeUnit.SECONDS);
        return "sum=" + total.get() + " done=" + done.get();
    }

    public static void main(String[] args) throws Exception {
        System.out.println(runPool(List.of(1, 2, 3, 4), 2));
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'pool.awaitTermination(5, TimeUnit.SECONDS);',text:'使用 CAS 原子类无锁累加，并在 shutdown 后同步等待池内任务悉数完结。'},
       {at:'return "sum="',to:'System.out.println(runPool(List.of(1, 2, 3, 4), 2));',text:'验证输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 run_pool：使用 ThreadPoolExecutor 限定最大并发 worker 数完成计算并累加。',
       '在操场运行校验输出。',
      ],
      expect:'sum=30 done=4',
     },
     code:`from concurrent.futures import ThreadPoolExecutor

def run_pool(nums: list[int], workers: int):
    # TODO：用 ThreadPoolExecutor(max_workers=workers) 映射计算 x*x
    return 0, 0

s, c = run_pool([1, 2, 3, 4], 2)
print(f"sum={s} done={c}")`,
     explain:[
      {at:'from concurrent.futures',to:'return 0, 0',text:'TODO：用线程池限定最大工作线程并发度收集所有结果。'},
      {at:'s, c = run_pool(',to:'print(f"sum={s} done={c}")',text:'验证输出。'},
     ],
     solution:{
      code:`from concurrent.futures import ThreadPoolExecutor

def run_pool(nums: list[int], workers: int):
    with ThreadPoolExecutor(max_workers=workers) as pool:
        results = list(pool.map(lambda x: x * x, nums))
    return sum(results), len(results)

s, c = run_pool([1, 2, 3, 4], 2)
print(f"sum={s} done={c}")`,
      explain:[
       {at:'from concurrent.futures',to:'return sum(results), len(results)',text:'map 结果按各自子任务收集后主线程单处聚合，免除手工写锁竞争。'},
       {at:'s, c = run_pool(',to:'print(f"sum={s} done={c}")',text:'验证输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'no-proc-thread-1',
   q:'用户态协程（如 Go goroutine / Java 虚拟线程）之所以能在一台机器上轻松并发十万个网络请求，主要归功于？',
   options:['微栈占用且阻塞时用户态切换','不需要占用计算机物理内存条','强行禁止了所有函数递归调用','把网络接口速率自动升级千倍'],
   why:['','协程栈与任务上下文依然运行在计算机物理内存中。','现代协程支持按需扩容分段或连续栈，允许正常递归。','语言运行时无法篡改网卡硬件物理带宽上限。'],
   answer:0,
   explain:'协程初始栈只有几 KB，遇到网络读写阻塞自动让出绑定载体线程去跑其他就绪协程，避免了内核态上下文切换与兆级栈膨胀。',
   interview:'q-adac1ec35e7f941e',
  },
  {
   id:'no-proc-thread-2',
   q:'两个并发线程同时执行同一份不加锁的 `counter = counter + 1` 各一万次，最终结果常常小于两万的原因是？',
   options:['读改写三条底层指令发生交叉覆盖','处理器缓存把奇数故意随机丢弃','操作系统的虚拟内存只认第一个人','编译器为了省电只运行了五千次'],
   why:['','CPU 缓存一致协议不会无缘无故乱丢数据，问题是多条非原子微操作交错。','两个线程均可见同一共享进程变量。','编译器会忠实保留逻辑循环次数，不会私自偷工减料。'],
   answer:0,
   explain:'A 与 B 同时读到旧值 10，各自加 1 后都写回 11，丢失了其中一次自增；需靠 Mutex 互斥或原子指令 `atomic.Add` 保护。',
   interview:'q-e589589dbad27964',
  },
  {
   id:'no-proc-thread-3',
   type:'multi',
   q:'在进程与线程的核心差异对比中，以下哪些说法符合现代操作系统设计？（多选）',
   options:['同进程内各线程共享堆内存空间','多进程彼此地址空间完全隔离','进程崩溃一般不会波及独立进程','线程切换必须比进程切换慢十倍'],
   why:['','','','同进程内共享页表不需要刷 TLB，线程切换通常比跨进程切换更快而非更慢。'],
   answers:[0,1,2],
   explain:'进程重隔离、独立页表和资源表；线程同属一家共享堆内存、通信零拷贝但一荣俱荣（一处野指针崩全进程挂）。',
  },
  {
   id:'no-proc-thread-4',
   type:'judge',
   q:'用协程写微服务批量拉取下游接口时，只要协程够轻，就可以毫无顾忌地在一个循环里直接新开 50 万个并发请求冲向下游。',
   answer:false,
   explain:'即便本机协程撑得住，瞬间并发 50 万个网络请求也会把下游连接池、端口与本机内存直接冲垮，必须配合有界 Worker Pool 或信号量限流。',
  },
  {
   id:'no-proc-thread-5',
   type:'fill',
   q:'当线程 T1 拿着锁 A 等锁 B、同时线程 T2 拿着锁 B 等锁 A 时，双方互不相让永久卡住的状态叫做 ____。',
   accepted:['死锁','deadlock','Deadlock'],
   explain:'打破互锁最实用的一招是按全局统一固定顺序获取多把锁（比如规定永远先锁 ID 小的那把，再锁 ID 大的）。',
   interview:'q-d1acf4f9a611ff20',
  },
  {
   id:'no-proc-thread-6',
   q:'在有并发加锁的场景里，想同时读多写少的情况下尽量不互斥卡住大批并发读线程，应优先选用？',
   options:['普通独占写锁全部请求排队','读写锁读共享写独占模型','每次把整个进程重起一遍更新','让读写双方各自轮流睡眠三秒'],
   why:['独占锁连同时在场的两百个只读请求都要傻傻排队。','','重启进程代价极其巨大且丢会话态。','睡眠等待大幅拉高响应延时且仍可能冲突。'],
   answer:1,
   explain:'读写锁（RWMutex / ReentrantReadWriteLock）允许任意多个读线程并行进入临界区，只在写操作来临才短时独占排他。',
   interview:'q-c2e4202d9e1de1d3',
  },
  {
   id:'no-proc-thread-7',
   type:'short',
   q:'线上排查疑似并发“死锁”卡住的接口时，从哪些现象判断并列出两条在编码时预防死锁的原则？',
   reference:'现象特征：特定接口请求一直挂起不返回直到超时，但 CPU 占用却很低、甚至接近 0%，打印 Goroutine Stack / Thread Dump 能看到多个协程分别停在获取两把锁等待对方持有的栈帧上。预防原则：1) 严格加锁顺序一致（按 key 或对象主键升序依次拿锁）；2) 缩小锁粒度、尽量不在持有锁的过程中同步调外网 RPC；3) 必要时用带超时机制的 TryLock 避免永久等待。',
   points:['现象为 CPU 低但调用栈停在相互 wait 锁上','多锁严格按全局固定顺序加锁','绝不持锁发起漫长外网阻塞请求'],
   explain:'发生死锁时请求不动也不耗 CPU，极易和硬件死机搞混，抓一张运行堆栈 Dump 一秒即可认出。',
  },
  {
   id:'no-proc-thread-8',
   type:'code',
   q:'请编写“防死锁固定顺序双账户转账锁辅助”函数 TransferWithOrder：给定转出/转入账户 ID（fromID, toID）与对应锁定函数 lockAccount(id)，为消除双向并发死锁风险，始终先按 ID 较小者锁定、再按较大者锁定并执行 body，若两者相等只锁一次或跳过转账返回。',
   code:`// TODO: 按升序加锁顺序执行防死锁转账逻辑`,
   reference:`func TransferOrder(fromID, toID int) (int, int) {
	if fromID <= toID {
		return fromID, toID
	}
	return toID, fromID
}`,
   references:{
    go:`func TransferOrder(fromID, toID int) (int, int) {
	if fromID <= toID {
		return fromID, toID
	}
	return toID, fromID
}`,
    java:`int[] transferOrder(int fromId, int toId) {
    return fromId <= toId ? new int[]{fromId, toId} : new int[]{toId, fromId};
}`,
    python:`def transfer_order(from_id: int, to_id: int) -> tuple[int, int]:
    return (from_id, to_id) if from_id <= to_id else (to_id, from_id)`,
   },
   points:['比较两个资源 ID 大小','固定先锁编号小的再锁编号大的','打破环形等待必要条件彻底杜绝交叉互锁'],
   explain:'无论用户 A 转给 B 还是 B 同时转给 A，两方永远按 min(A,B) -> max(A,B) 的唯一顺序排队拿锁，不可能出现循环依赖。',
  },
 ],
};
