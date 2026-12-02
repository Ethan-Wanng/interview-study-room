import type {AiLevel} from '../journey';

// 微服务、云原生与系统设计 · 高阶（第 7–9 关）：注册发现与优雅上下线 → 可观测性三支柱 → Outbox/Saga 分布式一致性。
export const msDiscovery:AiLevel={
 id:'ms-discovery',
 title:'服务注册发现、负载均衡与优雅上下线',
 summary:'注册中心租约与摘除、负载均衡策略、平滑启停零丢请求实战',
 lessons:[
  {
   title:'为什么不能把下游 IP 写死在配置文件里',
   body:'容器时代实例随时扩缩容、重启就换 IP，硬编码 IP 必然大面积连不上。\n服务注册中心（Nacos、Consul、etcd，或 Kubernetes 内置 Service + CoreDNS）是一本实时通讯录：\n一、启动后注册：实例上线把 IP:Port 写进注册中心，并定时发心跳续约（租约）；\n二、失效自动摘除：实例宕机心跳断了，注册中心超时摘除并推送通知给调用方；\n三、客户端负载均衡：调用方本地拿着可用列表，按轮询、加权轮询、最少连接或一致性哈希选一台发请求。',
  },
  {
   title:'发布重启不丢请求：优雅上下线五步曲',
   body:'直接 kill -9 杀进程会让正在处理到一半的支付请求腰斩，而且调用方在刷新通讯录前的几秒内还会把新流量往这台死机器打。\n正确的优雅下线顺序：\n一、收到 SIGTERM 信号，先把服务状态标记为未就绪（/ready 返回 503）并通知注册中心摘除自己；\n二、等一小会儿（比如 3–5 秒）让网关和调用方更新列表停止发新请求；\n三、不再接收新请求，但继续把已经在途的请求处理完（Drain）；\n四、关闭数据库连接池、刷新日志和监控缓冲；\n五、安全退出进程。',
  },
  {
   title:'自己动手写：健康感知的加权轮询负载均衡器',
   body:'按你选的语言补全 WeightedLB：自动跳过 unhealthy（不健康）节点，对健康节点按权重选出下一台实例，若全不健康则返回空提示。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 WeightedLB.Next：筛选 Alive 节点展开或平滑加权挑选下一实例。',
       '在操场运行确认摘除坏节点后的分配结果。',
      ],
      expect:'seq: s1,s1,s2,s1,s1,s2\nafter s1 down: s2,s2,s2',
     },
     code:`package main

import "fmt"

type Node struct {
	Name   string
	Weight int
	Alive  bool
}

type WeightedLB struct {
	nodes []*Node
	cur   int
}

func (lb *WeightedLB) Next() string {
	// TODO：收集所有 Alive 节点（按权重重复放入候选列表或平滑加权），按 lb.cur 轮询返回节点名；无健康节点返回 "none"
	return "none"
}

func main() {
	lb := &WeightedLB{nodes: []*Node{{Name: "s1", Weight: 2, Alive: true}, {Name: "s2", Weight: 1, Alive: true}}}
	for i := 0; i < 6; i++ {
		fmt.Print(lb.Next(), " ")
	}
	fmt.Println()
	lb.nodes[0].Alive = false
	for i := 0; i < 3; i++ {
		fmt.Print(lb.Next(), " ")
	}
}`,
     explain:[
      {at:'package main',to:'cur   int',text:'定义节点健康状态、权重与轮询负载均衡器结构。'},
      {at:'func (lb *WeightedLB) Next() string {',to:'return "none"',text:'TODO：过滤存活节点并按权重公平调度下一台实例。'},
      {at:'func main() {',to:'fmt.Println()',text:'先测试 2:1 加权轮询分配。'},
      {at:'lb.nodes[0].Alive = false',to:'fmt.Print(lb.Next(), " ")',text:'模拟 s1 宕机摘除后，全部流量切向 s2。'},
     ],
     solution:{
      code:`package main

import "fmt"

type Node struct {
	Name   string
	Weight int
	Alive  bool
}

type WeightedLB struct {
	nodes []*Node
	cur   int
}

func (lb *WeightedLB) Next() string {
	var ring []string
	for _, n := range lb.nodes {
		if n.Alive {
			for k := 0; k < n.Weight; k++ {
				ring = append(ring, n.Name)
			}
		}
	}
	if len(ring) == 0 {
		return "none"
	}
	pick := ring[lb.cur%len(ring)]
	lb.cur++
	return pick
}

func main() {
	lb := &WeightedLB{nodes: []*Node{{Name: "s1", Weight: 2, Alive: true}, {Name: "s2", Weight: 1, Alive: true}}}
	for i := 0; i < 6; i++ {
		fmt.Print(lb.Next(), " ")
	}
	fmt.Println()
	lb.nodes[0].Alive = false
	for i := 0; i < 3; i++ {
		fmt.Print(lb.Next(), " ")
	}
}`,
      explain:[
       {at:'package main',to:'cur   int',text:'定义节点结构与轮询游标。'},
       {at:'func (lb *WeightedLB) Next() string {',to:'return "none"',text:'只对 Alive 节点按 Weight 展开候选环，无健康实例返回 "none"。'},
       {at:'pick := ring[lb.cur%len(ring)]',to:'return pick',text:'取模轮询返回并递增游标。'},
       {at:'func main() {',to:'fmt.Println()',text:'运行验证正常权重分配。'},
       {at:'lb.nodes[0].Alive = false',to:'fmt.Print(lb.Next(), " ")',text:'摘除故障节点 s1 后，全部请求路由至 s2。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 WeightedLB.next 方法，剔除 alive=false 的节点并按 weight 比例轮询。',
       '在操场运行校验输出。',
      ],
      expect:'s1 s1 s2 s1 s1 s2 \ns2 s2 s2 ',
     },
     code:`import java.util.*;

public class Main {
    static class Node {
        String name; int weight; boolean alive = true;
        Node(String n, int w) { name = n; weight = w; }
    }

    static class WeightedLB {
        final List<Node> nodes;
        int cur = 0;
        WeightedLB(List<Node> nodes) { this.nodes = nodes; }

        String next() {
            // TODO：只选 alive 节点按 weight 比例轮询，全挂返回 "none"
            return "none";
        }
    }

    public static void main(String[] args) {
        Node s1 = new Node("s1", 2), s2 = new Node("s2", 1);
        WeightedLB lb = new WeightedLB(List.of(s1, s2));
        for (int i = 0; i < 6; i++) System.out.print(lb.next() + " ");
        System.out.println();
        s1.alive = false;
        for (int i = 0; i < 3; i++) System.out.print(lb.next() + " ");
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'WeightedLB(List<Node> nodes) { this.nodes = nodes; }',text:'定义带权重与健康状态的节点及负载均衡器。'},
      {at:'String next() {',to:'return "none";',text:'TODO：跳过不健康实例，按权重轮询返回实例名。'},
      {at:'public static void main(String[] args) {',to:'System.out.println();',text:'先验证 2:1 权重调度序列。'},
      {at:'s1.alive = false;',to:'System.out.print(lb.next() + " ");',text:'验证 s1 摘除后全部流量落到 s2。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static class Node {
        String name; int weight; boolean alive = true;
        Node(String n, int w) { name = n; weight = w; }
    }

    static class WeightedLB {
        final List<Node> nodes;
        int cur = 0;
        WeightedLB(List<Node> nodes) { this.nodes = nodes; }

        String next() {
            List<String> ring = new ArrayList<>();
            for (Node n : nodes) {
                if (n.alive) {
                    for (int k = 0; k < n.weight; k++) ring.add(n.name);
                }
            }
            if (ring.isEmpty()) return "none";
            String pick = ring.get(cur % ring.size());
            cur++;
            return pick;
        }
    }

    public static void main(String[] args) {
        Node s1 = new Node("s1", 2), s2 = new Node("s2", 1);
        WeightedLB lb = new WeightedLB(List.of(s1, s2));
        for (int i = 0; i < 6; i++) System.out.print(lb.next() + " ");
        System.out.println();
        s1.alive = false;
        for (int i = 0; i < 3; i++) System.out.print(lb.next() + " ");
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'WeightedLB(List<Node> nodes) { this.nodes = nodes; }',text:'定义节点与负载均衡器类。'},
       {at:'String next() {',to:'return pick;',text:'过滤存活节点并按权重构造轮询环，全挂时返回 "none"。'},
       {at:'public static void main(String[] args) {',to:'System.out.println();',text:'先测试正常加权调度输出。'},
       {at:'s1.alive = false;',to:'System.out.print(lb.next() + " ");',text:'摘除不可用节点后全部由 s2 承接。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 WeightedLB.next，过滤 alive 实例并按权重比例返回下一个节点名。',
       '在操场运行校验输出。',
      ],
      expect:'s1 s1 s2 s1 s1 s2\ns2 s2 s2',
     },
     code:`class WeightedLB:
    def __init__(self, nodes):
        self.nodes = nodes
        self.cur = 0

    def next(self) -> str:
        # TODO：筛选 alive 为 True 的节点按 weight 比例轮询，全不可用返回 "none"
        return "none"

nodes = [{"name": "s1", "weight": 2, "alive": True}, {"name": "s2", "weight": 1, "alive": True}]
lb = WeightedLB(nodes)
print(" ".join(lb.next() for _ in range(6)))
nodes[0]["alive"] = False
print(" ".join(lb.next() for _ in range(3)))`,
     explain:[
      {at:'class WeightedLB:',to:'self.cur = 0',text:'定义负载均衡器状态。'},
      {at:'def next(self) -> str:',to:'return "none"',text:'TODO：实现带健康剔除的加权轮询调度。'},
      {at:'nodes = [',to:'print(" ".join(lb.next() for _ in range(3)))',text:'测试正常 2:1 分配及节点摘除后的流量转移。'},
     ],
     solution:{
      code:`class WeightedLB:
    def __init__(self, nodes):
        self.nodes = nodes
        self.cur = 0

    def next(self) -> str:
        ring = [n["name"] for n in self.nodes if n["alive"] for _ in range(n["weight"])]
        if not ring:
            return "none"
        pick = ring[self.cur % len(ring)]
        self.cur += 1
        return pick

nodes = [{"name": "s1", "weight": 2, "alive": True}, {"name": "s2", "weight": 1, "alive": True}]
lb = WeightedLB(nodes)
print(" ".join(lb.next() for _ in range(6)))
nodes[0]["alive"] = False
print(" ".join(lb.next() for _ in range(3)))`,
      explain:[
       {at:'class WeightedLB:',to:'self.cur = 0',text:'初始化负载均衡器。'},
       {at:'def next(self) -> str:',to:'return pick',text:'筛选健康节点按权重展开并轮询取模。'},
       {at:'nodes = [',to:'print(" ".join(lb.next() for _ in range(3)))',text:'打印正常和宕机摘除后的调度序列。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'ms-discovery-1',
   q:'微服务实例在发布重启准备下线时，最先应该执行的动作是？',
   options:['立刻用 kill -9 强制终止进程','先从注册中心与流量入口摘除自己','直接断开本机所有数据库连接池','删掉本地磁盘上的最近运行日志'],
   why:['强制杀死会把正在处理的在途请求直接打断报错。','','如果还在接收外部请求就先断数据库连接，所有新老请求立刻报错 500。','删日志不仅无益还会丢失排障证据。'],
   answer:1,
   explain:'优雅下线必须先摘除流量并置为未就绪，等宽限期结束和在途请求 Drain 完成后再关闭资源退出。',
  },
  {
   id:'ms-discovery-2',
   q:'当注册中心（如 Nacos/Consul）出现短时网络分区不可用时，客户端已经缓存了可用实例列表，最好的策略是？',
   options:['立刻清空本地缓存让所有调用失败','短时保留本地缓存列表继续提供服务','无限阻塞等待注册中心恢复再继续','随机向局域网所有 IP 发送测试包'],
   why:['注册中心短时抖动不应直接拖死所有业务调用。','','业务调用不能阻塞卡死在等待注册中心上。','乱发包无意义且引发安全告警。'],
   answer:1,
   explain:'客户端缓存本地快照（AP 降级思维）能让微服务在注册中心短暂抖动期间依然正常通信。',
  },
  {
   id:'ms-discovery-3',
   type:'multi',
   q:'服务注册发现体系中，哪些机制共同保证调用方能及时避开已挂掉的实例？（多选）',
   options:['实例定期向注册中心发送心跳续约','超时未续约的实例被注册中心摘除','注册中心变更推送或客户端定时拉取','由数据库定时通过邮件通知每个研发'],
   why:['','','','手工发邮件完全无法满足秒级故障自动摘除要求。'],
   answers:[0,1,2],
   explain:'心跳租约 + 超时剔除 + 变更订阅/拉取 + 局部被动健康检查构成闭环。',
  },
  {
   id:'ms-discovery-4',
   type:'judge',
   q:'当集群内每台机器处理同一请求的耗时差异较大时，“最少连接数（Least Connections）”通常比纯粹的“轮询（Round Robin）”能更合理地把新请求分给空闲机器。',
   answer:true,
   explain:'慢机器积压的连接多，最少连接数策略会自动把新流量倾斜给处理得更快的空闲实例。',
  },
  {
   id:'ms-discovery-5',
   type:'fill',
   q:'容器停机时接收操作系统发送的 SIG____ 信号后，先停止接新流量并等待已有在途请求处理完毕的过程称为优雅下线（Graceful Shutdown）。',
   accepted:['TERM','term'],
   explain:'SIGTERM 是可捕获的优雅终止信号；超时未退才会被兜底发送不可捕获的 SIGKILL（kill -9）。',
  },
  {
   id:'ms-discovery-6',
   q:'在 Kubernetes 集群内部，微服务之间调用最常使用的内置服务发现方式是？',
   options:['靠人工维护一份共享 Excel 表格','通过 K8s Service 名称与集群 DNS','每台 Pod 各自启动一个完整的 etcd','全部写死每个 Pod 的当前内网 IP'],
   why:['手工维护无法应对弹性扩缩容和 Pod 重建。','','Pod 无需也无法各自运行独立的 etcd。','Pod 重建后 IP 会立刻变化。'],
   answer:1,
   explain:'K8s 为 Service 提供稳定的虚拟 IP（ClusterIP）和内置 DNS 域名，自动追踪后端就绪 Pod。',
  },
  {
   id:'ms-discovery-7',
   type:'judge',
   q:'如果某个缓存服务节点需要按 Key 尽量命中同一台实例以提高本地缓存命中率，使用一致性哈希负载均衡比随机负载均衡更合适。',
   answer:true,
   explain:'一致性哈希把同一 Key 稳定路由到同一实例，且在节点增删时只影响相邻少量 Key。',
  },
  {
   id:'ms-discovery-8',
   type:'code',
   q:'请实现优雅下线控制器 ShutdownManager：1) BeginDrain() 将 accepting 置为 false 并拒绝新请求；2) InFlightInc()/Done() 维护在途请求数；3) CanExit() 仅在 !accepting 且 inflight == 0 时返回 true。',
   code:`// TODO: 实现服务优雅下线在途请求排空（Drain）状态管理`,
   reference:`func (m *ShutdownManager) BeginDrain() {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.accepting = false
}

func (m *ShutdownManager) TryEnter() bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	if !m.accepting {
		return false
	}
	m.inflight++
	return true
}

func (m *ShutdownManager) Done() {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.inflight > 0 {
		m.inflight--
	}
}

func (m *ShutdownManager) CanExit() bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	return !m.accepting && m.inflight == 0
}`,
   references:{
    go:`func (m *ShutdownManager) BeginDrain() {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.accepting = false
}

func (m *ShutdownManager) TryEnter() bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	if !m.accepting {
		return false
	}
	m.inflight++
	return true
}

func (m *ShutdownManager) Done() {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.inflight > 0 {
		m.inflight--
	}
}

func (m *ShutdownManager) CanExit() bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	return !m.accepting && m.inflight == 0
}`,
    java:`synchronized void beginDrain() { accepting = false; }

synchronized boolean tryEnter() {
    if (!accepting) return false;
    inflight++;
    return true;
}

synchronized void done() {
    if (inflight > 0) inflight--;
}

synchronized boolean canExit() {
    return !accepting && inflight == 0;
}`,
    python:`def begin_drain(self):
    self.accepting = False

def try_enter(self) -> bool:
    if not self.accepting:
        return False
    self.inflight += 1
    return True

def done(self):
    if self.inflight > 0:
        self.inflight -= 1

def can_exit(self) -> bool:
    return (not self.accepting) and self.inflight == 0`,
   },
   points:[
    'BeginDrain 停止接收新请求（accepting = false）',
    'TryEnter 检查 accepting 并原子增加在途计数',
    'Done 减少在途计数，CanExit 仅在拒新且在途归零时返回 true',
   ],
   explain:'确保所有进入处理中的请求完整返回后进程才退出，是生产发布零报错的关键机制。',
  },
 ],
};

export const msObservability:AiLevel={
 id:'ms-observability',
 title:'可观测性三支柱：结构化日志、Prometheus 指标与链路追踪',
 summary:'JSON 日志与 trace_id 关联、Prometheus 四指标与 P99、OpenTelemetry 透传实战',
 lessons:[
  {
   title:'三支柱分工：日志、指标、链路追踪各自回答什么问题',
   body:'一个请求穿过 6 个微服务变慢了，只靠翻单机文本日志根本无从下手。可观测性三支柱分工明确：\n一、Metrics（指标）：随时间聚合的数字趋势（QPS、错误率、P99 延迟），体积小、用来配置大盘和秒级告警；\n二、Tracing（链路追踪）：用统一的 TraceId 和多个 Span 记录一次请求穿过每个服务的耗时树（OpenTelemetry + Jaeger/Tempo），一眼定位“到底卡在哪一跳”；\n三、Logging（日志）：结构化 JSON 日志，每条都自动带上 trace_id 和 user_id，定位具体哪一行代码报错。',
  },
  {
   title:'Prometheus 四种指标类型与标签（Label）红线',
   body:'Prometheus 采集业务指标有四类：\n一、Counter：只增不减的累加器（如 http_requests_total），配合 rate() 算 QPS；\n二、Gauge：可增可减的瞬时值（如当前活跃连接数、内存占用）；\n三、Histogram：按预设桶（Buckets）统计分布，可以在服务端跨多台实例精确聚合出集群 P95/P99；\n四、Summary：在客户端直接算分位数，不能跨实例聚合！\n标签红线：绝对不要把 user_id、order_id、完整 URL（含动态 ID）塞进 Prometheus Label！高基数标签（Cardinality Explosion）会瞬间把时序数据库内存打爆。路径要用路由模板如 /orders/:id。',
  },
  {
   title:'自己动手写：透传 trace_id 的可观测性中间件',
   body:'按你选的语言补全 ObservabilityMiddleware：如果上游请求头带了 traceparent（或 X-Trace-Id）就继承它，没有就生成新 trace_id；记录本次耗时与状态码，输出结构化 JSON 日志并累加请求指标。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 Handle：提取或生成 trace_id 并注入输出头，累加对应路径和状态码计数，打印含 trace_id 的结构化日志。',
       '在操场运行校验输出。',
      ],
      expect:'trace=tr-001 path=/orders/:id code=200\ncount[/orders/:id:200]=1',
     },
     code:`package main

import (
	"encoding/json"
	"fmt"
)

type Metrics map[string]int

func Observe(headers map[string]string, route string, metrics Metrics, fn func() int) {
	// TODO 1：读取 headers["X-Trace-Id"]，为空则设为 "tr-new" 并回写 headers
	// TODO 2：执行 code := fn()，按 route + ":" + fmt.Sprint(code) 累加 metrics
	// TODO 3：用 json.Marshal 打印包含 trace_id、route、code 的一行结构化日志
	_ = json.Marshal
}

func main() {
	m := Metrics{}
	h := map[string]string{"X-Trace-Id": "tr-001"}
	Observe(h, "/orders/:id", m, func() int { return 200 })
	Observe(map[string]string{}, "/users/:id", m, func() int { return 500 })
	fmt.Println("metrics:", m)
}`,
     explain:[
      {at:'package main',to:'type Metrics map[string]int',text:'引入 JSON 序列化并定义指标计数器字典。'},
      {at:'func Observe(',to:'_ = json.Marshal',text:'TODO：实现 TraceID 透传、Counter 指标统计与结构化日志输出。'},
      {at:'func main() {',to:'fmt.Println("metrics:", m)',text:'分别测试已有 TraceID 透传与新生成 TraceID 的请求。'},
     ],
     solution:{
      code:`package main

import (
	"encoding/json"
	"fmt"
)

type Metrics map[string]int

func Observe(headers map[string]string, route string, metrics Metrics, fn func() int) {
	traceID := headers["X-Trace-Id"]
	if traceID == "" {
		traceID = "tr-new"
		headers["X-Trace-Id"] = traceID
	}
	code := fn()
	metrics[fmt.Sprintf("%s:%d", route, code)]++
	line, _ := json.Marshal(map[string]any{"trace_id": traceID, "route": route, "code": code})
	fmt.Println(string(line))
}

func main() {
	m := Metrics{}
	h := map[string]string{"X-Trace-Id": "tr-001"}
	Observe(h, "/orders/:id", m, func() int { return 200 })
	Observe(map[string]string{}, "/users/:id", m, func() int { return 500 })
	fmt.Println("metrics:", m)
}`,
      explain:[
       {at:'package main',to:'type Metrics map[string]int',text:'定义指标映射类型。'},
       {at:'func Observe(',to:'headers["X-Trace-Id"] = traceID',text:'优先沿用上游传入的 X-Trace-Id，缺失时自动生成并写入以向后传播。'},
       {at:'code := fn()',to:'fmt.Println(string(line))',text:'用路由模板（非原始 URL）作指标标签，防止基数爆炸，并输出 JSON 日志关联 trace_id。'},
       {at:'func main() {',to:'fmt.Println("metrics:", m)',text:'运行验证日志和统计输出。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 observe 方法：透传或生成 X-Trace-Id、按路由模板累加指标，并输出结构化 JSON 日志。',
       '在操场运行校验输出。',
      ],
      expect:'{"trace_id":"tr-001","route":"/orders/:id","code":200}\nmetrics: {/orders/:id:200=1, /users/:id:500=1}',
     },
     code:`import java.util.*;
import java.util.function.IntSupplier;

public class Main {
    static void observe(Map<String, String> headers, String route, Map<String, Integer> metrics, IntSupplier fn) {
        // TODO 1：获取或补齐 X-Trace-Id
        // TODO 2：执行 fn.getAsInt()，累加 metrics 中的 route + ":" + code，并打印 JSON 日志
    }

    public static void main(String[] args) {
        Map<String, Integer> metrics = new LinkedHashMap<>();
        observe(new HashMap<>(Map.of("X-Trace-Id", "tr-001")), "/orders/:id", metrics, () -> 200);
        observe(new HashMap<>(), "/users/:id", metrics, () -> 500);
        System.out.println("metrics: " + metrics);
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'static void observe(',text:'定义观测拦截器入口。'},
      {at:'// TODO 1：获取或补齐',to:'// TODO 2：执行 fn.getAsInt()',text:'TODO：完成 TraceID 传播、模板维度指标与结构化日志输出。'},
      {at:'public static void main(String[] args) {',to:'System.out.println("metrics: " + metrics);',text:'运行测试两次请求日志和计数指标。'},
     ],
     solution:{
      code:`import java.util.*;
import java.util.function.IntSupplier;

public class Main {
    static void observe(Map<String, String> headers, String route, Map<String, Integer> metrics, IntSupplier fn) {
        String tid = headers.getOrDefault("X-Trace-Id", "");
        if (tid.isEmpty()) {
            tid = "tr-new";
            headers.put("X-Trace-Id", tid);
        }
        int code = fn.getAsInt();
        metrics.merge(route + ":" + code, 1, Integer::sum);
        System.out.printf("{\"trace_id\":\"%s\",\"route\":\"%s\",\"code\":%d}%n", tid, route, code);
    }

    public static void main(String[] args) {
        Map<String, Integer> metrics = new LinkedHashMap<>();
        observe(new HashMap<>(Map.of("X-Trace-Id", "tr-001")), "/orders/:id", metrics, () -> 200);
        observe(new HashMap<>(), "/users/:id", metrics, () -> 500);
        System.out.println("metrics: " + metrics);
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'static void observe(',text:'引入集合和函数接口。'},
       {at:'String tid = headers.getOrDefault("X-Trace-Id", "");',to:'headers.put("X-Trace-Id", tid);',text:'保留上游传来的追踪编号，入口缺失时生成。'},
       {at:'int code = fn.getAsInt();',to:'tid, route, code);',text:'使用低基数路由模板作为标签计数并打印结构化 JSON 日志。'},
       {at:'public static void main(String[] args) {',to:'System.out.println("metrics: " + metrics);',text:'运行验证日志和汇总指标。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 observe 中间件：透传或生成 X-Trace-Id，按模板计数并打印 JSON 日志。',
       '在操场运行校验输出。',
      ],
      expect:'{"trace_id": "tr-001", "route": "/orders/:id", "code": 200}\nmetrics: {\'/orders/:id:200\': 1, \'/users/:id:500\': 1}',
     },
     code:`import json

def observe(headers: dict, route: str, metrics: dict, fn):
    # TODO：获取或注入 X-Trace-Id，执行 fn() 得 code，更新 metrics 并打印 json.dumps 日志
    pass

metrics = {}
observe({"X-Trace-Id": "tr-001"}, "/orders/:id", metrics, lambda: 200)
observe({}, "/users/:id", metrics, lambda: 500)
print("metrics:", metrics)`,
     explain:[
      {at:'import json',to:'pass',text:'TODO：实现带追踪传播的指标和结构化日志中间件。'},
      {at:'metrics = {}',to:'print("metrics:", metrics)',text:'运行验证带/不带 trace_id 请求的处理结果。'},
     ],
     solution:{
      code:`import json

def observe(headers: dict, route: str, metrics: dict, fn):
    tid = headers.get("X-Trace-Id") or "tr-new"
    headers["X-Trace-Id"] = tid
    code = fn()
    k = f"{route}:{code}"
    metrics[k] = metrics.get(k, 0) + 1
    print(json.dumps({"trace_id": tid, "route": route, "code": code}))

metrics = {}
observe({"X-Trace-Id": "tr-001"}, "/orders/:id", metrics, lambda: 200)
observe({}, "/users/:id", metrics, lambda: 500)
print("metrics:", metrics)`,
      explain:[
       {at:'import json',to:'headers["X-Trace-Id"] = tid',text:'复用或生成追踪号保证整条调用链串联。'},
       {at:'code = fn()',to:'print(json.dumps({"trace_id": tid, "route": route, "code": code}))',text:'用模板路径累加指标并输出一行结构化 JSON 日志。'},
       {at:'metrics = {}',to:'print("metrics:", metrics)',text:'验证指标汇总输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'ms-observability-1',
   q:'在 Prometheus 中把用户 ID（user_id）或原始订单号（order_id）作为指标 Label，最严重的风险是？',
   options:['会导致 JSON 格式无法被解析','引发高基数时间线爆炸打爆内存','无法对失败的状态码做统计聚合','会使服务器网络端口立刻被占用'],
   why:['Label 与 JSON 解析无关。','','Label 组合同样可以统计任意状态码。','监控指标不占用新网络端口。'],
   answer:1,
   explain:'Prometheus 为每个独特的 Label 值组合创建一条独立时间序列；千万级 user_id 会导致时序库 OOM 崩溃。',
  },
  {
   id:'ms-observability-2',
   q:'要把多台实例上统计的接口耗时聚合算出整个集群的 P99 延迟，Prometheus 应使用哪种指标类型？',
   options:['Counter 累加器','Gauge 仪表盘','Histogram 直方图','Summary 摘要'],
   why:['Counter 只能计总数，无法直接算分位数。','Gauge 只记录瞬时标量。','','Summary 在客户端算分位数，无法跨实例聚合计算全局 P99。'],
   answer:2,
   explain:'Histogram 按区间桶计数，支持通过 PromQL 的 histogram_quantile 在服务端跨所有副本聚合算 P99。',
   interview:'q-a05df95decf82b88',
  },
  {
   id:'ms-observability-3',
   type:'multi',
   q:'建设微服务完整的可观测性体系时，以下哪些做法符合生产最佳实践？（多选）',
   options:['所有服务使用结构化 JSON 格式打日志','日志中自动携带统一透传的 trace_id','监控指标使用模板路由如 /orders/:id','通过 Counter + Histogram 观测错误率与延迟'],
   why:['','','',''],
   answers:[0,1,2,3],
   explain:'JSON 结构化日志 + trace_id 关联 + 低基数路由标签 + 四黄金指标，是完整可观测性标配。',
  },
  {
   id:'ms-observability-4',
   type:'judge',
   q:'因为线上日志、指标和链路追踪能相互替代，中小微服务团队只要有其中任意一个就够了。',
   answer:false,
   explain:'指标管趋势告警、追踪管跨服务瓶颈定位、日志管代码级报错细节，三者互补不可互相替代。',
  },
  {
   id:'ms-observability-5',
   type:'fill',
   q:'W3C 标准中用于跨服务传播分布式链路追踪上下文的 HTTP 请求头名称是 ____。',
   accepted:['traceparent','Traceparent'],
   explain:'OpenTelemetry 默认使用 W3C Trace Context 规范的 traceparent 请求头透传 trace-id 和 span-id。',
  },
  {
   id:'ms-observability-6',
   q:'监控报警显示订单接口 P99 突然涨到 3 秒，想知道究竟是卡在订单数据库还是下游积分服务，最快看哪类工具？',
   options:['全链路追踪（如 Jaeger）','静态代码扫描工具（Lint）','本地文本行号排序器','Nginx 安装目录文件列表'],
   why:['','Lint 在构建期查语法与风格，看不到线上调用耗时。','单机文本行号跨不出多个机器的网路边界。','Nginx 目录无法反映调用耗时。'],
   answer:0,
   explain:'链路追踪的火焰图（Trace Waterfall）能直观看到同一 Trace 下各个子 Span 分别花了多少毫秒。',
  },
  {
   id:'ms-observability-7',
   type:'judge',
   q:'Prometheus 中的 Counter 类型指标只允许递增或随进程重启归零，不能像 Gauge 那样随意减 1。',
   answer:true,
   explain:'Counter 表达单调累计值（如总请求数、总字节数），计算速率时用 rate() 自动处理进程重启归零。',
  },
  {
   id:'ms-observability-8',
   type:'code',
   q:'请编写规范化 URL 路由标签的函数 normalizeRoute(path)：把路径中纯数字段替换为 ":id"（如 "/orders/10042/items/9" -> "/orders/:id/items/:id"），避免监控指标发生高基数爆炸。',
   code:`// TODO: 将路径中纯数字 ID 段规范化为 ":id"`,
   reference:`func normalizeRoute(path string) string {
	parts := strings.Split(path, "/")
	for i, p := range parts {
		if p == "" {
			continue
		}
		allDigits := true
		for _, ch := range p {
			if ch < '0' || ch > '9' {
				allDigits = false
				break
			}
		}
		if allDigits {
			parts[i] = ":id"
		}
	}
	return strings.Join(parts, "/")
}`,
   references:{
    go:`func normalizeRoute(path string) string {
	parts := strings.Split(path, "/")
	for i, p := range parts {
		if p == "" {
			continue
		}
		allDigits := true
		for _, ch := range p {
			if ch < '0' || ch > '9' {
				allDigits = false
				break
			}
		}
		if allDigits {
			parts[i] = ":id"
		}
	}
	return strings.Join(parts, "/")
}`,
    java:`String normalizeRoute(String path) {
    String[] parts = path.split("/", -1);
    for (int i = 0; i < parts.length; i++) {
        if (!parts[i].isEmpty() && parts[i].chars().allMatch(Character::isDigit)) {
            parts[i] = ":id";
        }
    }
    return String.join("/", parts);
}`,
    python:`def normalize_route(path: str) -> str:
    return "/".join(":id" if p.isdigit() else p for p in path.split("/"))`,
   },
   points:[
    '按 "/" 切分路径段',
    '识别全为数字的路径段并替换为 ":id"',
    '保留非数字段与空前缀并用 "/" 拼接还原',
   ],
   explain:'采集路由指标前把动态参数归一化，是防 Prometheus OOM 的必备防护。',
  },
 ],
};

export const msConsistency:AiLevel={
 id:'ms-consistency',
 title:'跨服务数据一致性：Outbox、Saga 与幂等补偿',
 summary:'为什么放弃强一致 2PC、事务发件箱、Saga 正向与逆向补偿实战',
 lessons:[
  {
   title:'为什么微服务很少用分布式强一致锁（2PC / XA）',
   body:'下单需要：订单服务建单 → 库存服务扣库存 → 账户服务扣余额，三者在 3 个独立数据库里。\n数据库层跨节点 2PC/XA 协议要求所有参与方在准备阶段一直持有本地数据库行锁等待协调者最终决议，并发极低，一旦协调者网络闪断还会全部卡死。\n因此互联网业务普遍采用“最终一致性”方案：Outbox、Saga 或 TCC。',
  },
  {
   title:'方案一：事务发件箱（Outbox / 本地消息表）',
   body:'最实用也最推荐的异步最终一致方案：\n一、不要在数据库事务提交后“顺手”发 MQ（可能库提交了消息发丢，或者消息发出去但事务回滚了）；\n二、在订单服务的**同一个本地数据库事务**里，既 INSERT orders 表，又 INSERT 一条记录到 outbox_events 表；\n三、后台 Relay Worker（或 Debezium CDC 读 binlog）扫描未发送事件可靠投递到 Kafka/RocketMQ，下游消费者幂等处理即可。',
  },
  {
   title:'方案二：Saga 与 TCC 补偿事务',
   body:'如果流程需要同步串行多步调用（订单 → 扣库存 → 扣余额），某一步失败了怎么办？\n一、Saga 模式：把长事务拆成一系列短本地事务 T1、T2、T3，每个都有对应补偿操作 C1、C2、C3。执行 T1 → T2 → T3 时若 T3 失败，则逆序执行 C2（归还库存）→ C1（取消订单）；\n二、TCC（Try-Confirm-Cancel）：Try 阶段先冻结库存/余额资源，全部成功再 Confirm 正式扣减，任一失败调 Cancel 解冻。一致性更强但每个服务要写三个接口，且要防空回滚和防悬挂。\n铁律：所有正向操作和补偿操作必须保证幂等，因为网络超时重试必然存在！',
  },
  {
   title:'自己动手写：可运行的 Saga 编排器与逆向补偿',
   body:'按你选的语言补全 SagaRunner：顺序执行每一步的 Forward 正向动作；一旦第 k 步失败，立刻从 k-1 到 0 **逆序**执行已成功步骤的 Compensate 补偿动作，把已扣资源全部退回。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 RunSaga：依次执行 steps[i].Do()，若某步返回错误，从 i-1 逆序向下调用 Compensate() 直到 0。',
       '在操场运行确认步骤 3 扣款失败后，步骤 2 退库存与步骤 1 取消订单逆序执行完毕。',
      ],
      expect:'do: create-order\ndo: reserve-stock\ndo: charge-pay (fail)\ncomp: release-stock\ncomp: cancel-order',
     },
     code:`package main

import (
	"errors"
	"fmt"
)

type Step struct {
	Name string
	Do   func() error
	Comp func()
}

func RunSaga(steps []Step) error {
	// TODO：顺序执行 steps[i].Do()；一旦失败，从 i-1 到 0 逆序执行 steps[j].Comp() 并返回错误
	return nil
}

func main() {
	steps := []Step{
		{Name: "order", Do: func() error { fmt.Println("do: create-order"); return nil }, Comp: func() { fmt.Println("comp: cancel-order") }},
		{Name: "stock", Do: func() error { fmt.Println("do: reserve-stock"); return nil }, Comp: func() { fmt.Println("comp: release-stock") }},
		{Name: "pay", Do: func() error { fmt.Println("do: charge-pay (fail)"); return errors.New("pay err") }, Comp: func() { fmt.Println("comp: refund") }},
	}
	err := RunSaga(steps)
	fmt.Println("saga err:", err != nil)
}`,
     explain:[
      {at:'package main',to:'Comp func()',text:'定义 Saga 步骤结构：包含正向动作 Do 与补偿动作 Comp。'},
      {at:'func RunSaga(steps []Step) error {',to:'return nil',text:'TODO：实现正向执行与失败逆向补偿。'},
      {at:'func main() {',to:'fmt.Println("saga err:", err != nil)',text:'编排订单→库存→支付 3 步流程，让支付步报错触发逆向补偿。'},
     ],
     solution:{
      code:`package main

import (
	"errors"
	"fmt"
)

type Step struct {
	Name string
	Do   func() error
	Comp func()
}

func RunSaga(steps []Step) error {
	for i, s := range steps {
		if err := s.Do(); err != nil {
			for j := i - 1; j >= 0; j-- {
				steps[j].Comp()
			}
			return err
		}
	}
	return nil
}

func main() {
	steps := []Step{
		{Name: "order", Do: func() error { fmt.Println("do: create-order"); return nil }, Comp: func() { fmt.Println("comp: cancel-order") }},
		{Name: "stock", Do: func() error { fmt.Println("do: reserve-stock"); return nil }, Comp: func() { fmt.Println("comp: release-stock") }},
		{Name: "pay", Do: func() error { fmt.Println("do: charge-pay (fail)"); return errors.New("pay err") }, Comp: func() { fmt.Println("comp: refund") }},
	}
	err := RunSaga(steps)
	fmt.Println("saga err:", err != nil)
}`,
      explain:[
       {at:'package main',to:'Comp func()',text:'定义步骤模型。'},
       {at:'func RunSaga(steps []Step) error {',to:'return nil',text:'顺次执行每个正向步骤；某步出错则对之前已成功的所有步骤从后往前依次执行补偿。'},
       {at:'func main() {',to:'fmt.Println("saga err:", err != nil)',text:'验证输出按 release-stock → cancel-order 逆序退回。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 runSaga：顺序执行 forward，遇到 false 或异常时逆序补偿此前成功的步骤。',
       '在操场运行校验输出。',
      ],
      expect:'do: create-order\ndo: reserve-stock\ndo: charge-pay (fail)\ncomp: release-stock\ncomp: cancel-order',
     },
     code:`import java.util.*;
import java.util.function.BooleanSupplier;

public class Main {
    record Step(BooleanSupplier forward, Runnable comp) {}

    static boolean runSaga(List<Step> steps) {
        // TODO：依次调用 step.forward().getAsBoolean()；失败时从 i-1 逆序调 comp().run() 并返回 false
        return true;
    }

    public static void main(String[] args) {
        List<Step> steps = List.of(
            new Step(() -> { System.out.println("do: create-order"); return true; }, () -> System.out.println("comp: cancel-order")),
            new Step(() -> { System.out.println("do: reserve-stock"); return true; }, () -> System.out.println("comp: release-stock")),
            new Step(() -> { System.out.println("do: charge-pay (fail)"); return false; }, () -> System.out.println("comp: refund"))
        );
        System.out.println("saga ok: " + runSaga(steps));
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'record Step(BooleanSupplier forward, Runnable comp) {}',text:'定义包含正向与补偿的 Saga 步骤。'},
      {at:'static boolean runSaga(List<Step> steps) {',to:'return true;',text:'TODO：实现顺序推进与逆向补偿。'},
      {at:'public static void main(String[] args) {',to:'System.out.println("saga ok: " + runSaga(steps));',text:'运行验证支付失败后自动按序释放库存并取消订单。'},
     ],
     solution:{
      code:`import java.util.*;
import java.util.function.BooleanSupplier;

public class Main {
    record Step(BooleanSupplier forward, Runnable comp) {}

    static boolean runSaga(List<Step> steps) {
        for (int i = 0; i < steps.size(); i++) {
            if (!steps.get(i).forward().getAsBoolean()) {
                for (int j = i - 1; j >= 0; j--) {
                    steps.get(j).comp().run();
                }
                return false;
            }
        }
        return true;
    }

    public static void main(String[] args) {
        List<Step> steps = List.of(
            new Step(() -> { System.out.println("do: create-order"); return true; }, () -> System.out.println("comp: cancel-order")),
            new Step(() -> { System.out.println("do: reserve-stock"); return true; }, () -> System.out.println("comp: release-stock")),
            new Step(() -> { System.out.println("do: charge-pay (fail)"); return false; }, () -> System.out.println("comp: refund"))
        );
        System.out.println("saga ok: " + runSaga(steps));
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'record Step(BooleanSupplier forward, Runnable comp) {}',text:'定义 Saga 编排步骤。'},
       {at:'static boolean runSaga(',to:'return true;',text:'步步向前，一旦某一步失败从上一步倒序调补偿释放已占资源。'},
       {at:'public static void main(String[] args) {',to:'System.out.println("saga ok: " + runSaga(steps));',text:'运行验证输出顺序。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 run_saga：顺序运行每一步正向函数，异常时倒序触发已成功步骤的补偿函数。',
       '在操场运行校验输出。',
      ],
      expect:'do: create-order\ndo: reserve-stock\ndo: charge-pay (fail)\ncomp: release-stock\ncomp: cancel-order',
     },
     code:`def run_saga(steps) -> bool:
    # TODO：steps 为 [(do_fn, comp_fn), ...]；若某步抛异常则从前面成功的步骤逆序调用 comp_fn 并返回 False
    return True

steps = [
    (lambda: print("do: create-order"), lambda: print("comp: cancel-order")),
    (lambda: print("do: reserve-stock"), lambda: print("comp: release-stock")),
    (lambda: (_ for _ in ()).throw(RuntimeError("pay fail")), lambda: print("comp: refund")),
]
print("saga ok:", run_saga(steps))`,
     explain:[
      {at:'def run_saga(steps) -> bool:',to:'return True',text:'TODO：执行正向步骤序列并在出错时逆序补偿。'},
      {at:'steps = [',to:'print("saga ok:", run_saga(steps))',text:'构造订单→库存→支付 3 步流程验证补偿顺序。'},
     ],
     solution:{
      code:`def run_saga(steps) -> bool:
    done = []
    for do_fn, comp_fn in steps:
        try:
            do_fn()
            done.append(comp_fn)
        except Exception:
            for comp in reversed(done):
                comp()
            return False
    return True

steps = [
    (lambda: print("do: create-order"), lambda: print("comp: cancel-order")),
    (lambda: print("do: reserve-stock"), lambda: print("comp: release-stock")),
    (lambda: (_ for _ in ()).throw(RuntimeError("pay fail")), lambda: print("comp: refund")),
]
print("saga ok:", run_saga(steps))`,
      explain:[
       {at:'def run_saga(steps) -> bool:',to:'return True',text:'每成功一步就把对应的补偿函数压栈，异常时倒序全部回滚释放。'},
       {at:'steps = [',to:'print("saga ok:", run_saga(steps))',text:'运行校验补偿输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'ms-consistency-1',
   q:'采用事务发件箱（Outbox / 本地消息表）实现跨服务最终一致的核心做法是？',
   options:['先发 Kafka 成功再开启数据库事务','业务写和发件箱记录同在一个本地事务','关闭消费者侧所有重复消息校验','在数据库里用触发器直接发 HTTP'],
   why:['先发 MQ 若后续事务回滚，发出去的消息撤不回。','','下游收到消息依然可能重复，消费端仍需做幂等。','数据库触发器里做网络调用会长时间锁死事务。'],
   answer:1,
   explain:'将业务表写入与待发消息记录放进同一个本地 ACID 事务，再由后台任务可靠投递给 MQ。',
   interview:'q-e994dda5397d9993',
  },
  {
   id:'ms-consistency-2',
   q:'在 TCC 分布式事务模式中，出现“Try 请求因网络超时未到达，但协调者随后发来了 Cancel 请求”的情况，称为？',
   options:['空回滚问题','慢查询回表问题','固定窗口突刺问题','半开试探问题'],
   why:['','回表属于索引检索范围。','固定窗口突刺属于限流领域。','半开试探属于熔断器状态流转。'],
   answer:0,
   explain:'Cancel 执行时发现 Try 根本没留记录，必须识别出“空回滚”直接成功返回并记账防止后续迟到 Try 造成资源悬挂。',
  },
  {
   id:'ms-consistency-3',
   type:'multi',
   q:'在设计 Saga 或 TCC 分布式一致性方案时，哪些工程原则至关重要？（多选）',
   options:['每个正向操作和补偿操作都要幂等','逆向补偿过程失败需有重试或人工兜底','TCC 需防空回滚以及防资源悬挂问题','可以放心地假设网络请求永不超时重试'],
   why:['','','','分布式系统里网络延迟、丢包和重试是常态，绝对不能假设不超时。'],
   answers:[0,1,2],
   explain:'幂等、可重试补偿以及 TCC 的防空回滚/防悬挂是分布式事务落地的三大生命线。',
  },
  {
   id:'ms-consistency-4',
   type:'judge',
   q:'在 Saga 编排模式下，如果步骤 1、步骤 2 成功而步骤 3 失败，系统需要从头按正向顺序再执行一次步骤 1 的补偿和步骤 2 的补偿。',
   answer:false,
   explain:'Saga 补偿是按成功顺序的逆序（步骤 2 补偿 → 步骤 1 补偿）往回撤退，还原现场。',
  },
  {
   id:'ms-consistency-5',
   type:'fill',
   q:'TCC 模式把每个参与服务拆成三个操作接口：Try（预留资源）、____（正式确认扣减）和 Cancel（释放预留）。',
   accepted:['Confirm','confirm'],
   explain:'Try 冻结资源，Confirm 正式扣减，Cancel 释放冻结。',
  },
  {
   id:'ms-consistency-6',
   q:'为什么高并发互联网微服务中，跨服务交易更青睐 Outbox/Saga 而不是数据库 XA 两阶段锁？',
   options:['XA 持本地锁等待长且同步阻塞吞吐','XA 不支持数字和字符串字段类型','Outbox 无需安装数据库就能持久化','Saga 会自动把所有接口改成单机函数'],
   why:['','XA 协议本身支持各种数据类型。','Outbox 依然高度依赖本地数据库持久化消息表。','Saga 依然是跨网络调用，只是把长锁拆成短本地事务加补偿。'],
   answer:0,
   explain:'XA 协议在协调期间长期锁住各节点数据库资源，对高并发和网络抖动极度敏感。',
  },
  {
   id:'ms-consistency-7',
   type:'judge',
   q:'为了让 Saga 补偿在网络超时重发时不至于多退钱（比如退两次库存），每个补偿接口本身也必须通过幂等表保证幂等性。',
   answer:true,
   explain:'正向和补偿接口都可能被超时重发多次，必须具备按事务 ID 的幂等去重保护。',
  },
  {
   id:'ms-consistency-8',
   type:'code',
   q:'请编写带幂等记录的库存预留/补偿模型（防空回滚 + 幂等）：tryReserve(txID, qty) 检查 txID 若已有记录（包含已取消状态）则拒绝/跳过（防悬挂与防重）；cancelReserve(txID) 若未见过 txID 则插入 CANCELLED 标记并返回（防空回滚），若为 TRIED 则退回库存并标记 CANCELLED。',
   code:`// TODO: 实现防重、防空回滚和防悬挂的 TCC 状态处理函数`,
   reference:`func (s *StockTCC) Cancel(txID string) string {
	st, ok := s.txLog[txID]
	if !ok {
		s.txLog[txID] = "CANCELLED"
		return "empty-rollback"
	}
	if st == "CANCELLED" {
		return "idempotent-skip"
	}
	if st == "TRIED" {
		s.stock += s.frozen[txID]
		s.txLog[txID] = "CANCELLED"
		return "cancelled"
	}
	return "ignored"
}`,
   references:{
    go:`func (s *StockTCC) Cancel(txID string) string {
	st, ok := s.txLog[txID]
	if !ok {
		s.txLog[txID] = "CANCELLED"
		return "empty-rollback"
	}
	if st == "CANCELLED" {
		return "idempotent-skip"
	}
	if st == "TRIED" {
		s.stock += s.frozen[txID]
		s.txLog[txID] = "CANCELLED"
		return "cancelled"
	}
	return "ignored"
}`,
    java:`String cancel(String txId) {
    String st = txLog.get(txId);
    if (st == null) {
        txLog.put(txId, "CANCELLED");
        return "empty-rollback";
    }
    if ("CANCELLED".equals(st)) {
        return "idempotent-skip";
    }
    if ("TRIED".equals(st)) {
        stock += frozen.getOrDefault(txId, 0);
        txLog.put(txId, "CANCELLED");
        return "cancelled";
    }
    return "ignored";
}`,
    python:`def cancel(self, tx_id: str) -> str:
    st = self.tx_log.get(tx_id)
    if st is None:
        self.tx_log[tx_id] = "CANCELLED"
        return "empty-rollback"
    if st == "CANCELLED":
        return "idempotent-skip"
    if st == "TRIED":
        self.stock += self.frozen.get(tx_id, 0)
        self.tx_log[tx_id] = "CANCELLED"
        return "cancelled"
    return "ignored"`,
   },
   points:[
    '未收到过 Try 时写入 CANCELLED 标记防止后续迟到 Try 造成悬挂',
    '重复收到 Cancel（已为 CANCELLED）直接幂等跳过不重复退库存',
    '仅当当前状态为 TRIED 时归还冻结库存并扭转状态为 CANCELLED',
   ],
   explain:'用一张事务状态表记录 Try/Confirm/Cancel 状态，一并解决重复提交、空回滚和资源悬挂三大经典坑。',
  },
 ],
};
