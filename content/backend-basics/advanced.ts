import type {AiLevel} from '../journey';

export const bbAlgoPattern:AiLevel={
 id:'bb-algo-pattern',
 title:'高频工程算法：滑窗、二分与拓扑排序',
 summary:'限流滑动窗口、边界二分搜索与任务编排拓扑依赖求解',
 lessons:[
  {
   title:'算法不是刷完就忘，而是工程模块的核心零件',
   body:'后端平时写业务不一定天天刷 DP，但下面三套通用算法模板几乎隔几天就会在系统里碰到：\n一、滑动窗口 / 双指针：精确限流统计最近 1 秒请求数、去重连续子序列；\n二、二分查找边界：在有序版本号列表找“第一个不健康的坏版本”、日志时间戳按位置检索；\n三、拓扑排序（Kahn 入度表）：服务启动顺序、ETL 数据流水线、构建系统包依赖解析与成环检测。',
  },
  {
   title:'拓扑排序（Kahn 算法）：依赖解析与死循环检测',
   body:'假设任务 B 必须在任务 A 跑完后执行（A -> B）：\n一、统计每个节点的“入度”（有多少前置任务还没完成）；\n二、先把所有入度为 0 的就绪节点放进队列；\n三、每次弹出一个节点加入结果，并把它指向的下游节点入度减 1；若某个下游入度减到了 0，立刻入队；\n四、全部跑完后检查结果长度是否等于总节点数——如果少于总数，说明存在环（比如 A 依赖 B、B 又依赖 A），应直接报依赖环错误。',
   code:`// Kahn 算法两件核心工具：
// 1. adj[u]   -> u 完成后解锁的所有下游节点列表
// 2. indeg[v] -> v 还剩几个前置依赖没完成`,
   explain:[
    {at:'// 1. adj[u]',text:'构建邻接表记录正向依赖关系。'},
    {at:'// 2. indeg[v]',text:'入度归 0 意味着依赖已全部就绪可以执行，结果数量不足则立即判定有环。'},
   ],
  },
  {
   title:'自己动手写：任务依赖拓扑排序（带循环依赖检测）',
   body:'按你选的语言补全 topoOrder：输入节点数 n 与前置边 [pre, next]（表示 pre 必须在 next 之前运行），返回合法执行顺序；若有环返回空切片/列表或失败标志。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 TopoSort：建邻接表与入度数组，队列展开入度为 0 的节点。',
       '在操场运行校验无环输出完整顺序、有环正确拦截。',
      ],
      expect:'order: [0 1 2 3] valid=true\ncycle valid=false',
     },
     code:`package main

import "fmt"

func TopoSort(n int, edges [][2]int) ([]int, bool) {
	adj := make([][]int, n)
	indeg := make([]int, n)
	for _, e := range edges {
		adj[e[0]] = append(adj[e[0]], e[1])
		indeg[e[1]]++
	}
	// TODO：把入度为 0 的节点入队，不断出队并将下游入度减 1，最后判断 len(order) == n
	_ = adj
	return nil, false
}

func main() {
	o1, ok1 := TopoSort(4, [][2]int{{0, 1}, {0, 2}, {1, 3}, {2, 3}})
	fmt.Println("order:", o1, "valid=", ok1)
	_, ok2 := TopoSort(2, [][2]int{{0, 1}, {1, 0}})
	fmt.Println("cycle valid=", ok2)
}`,
     explain:[
      {at:'package main',to:'indeg[e[1]]++',text:'建邻接表和入度计数表。'},
      {at:'// TODO：',to:'return nil, false',text:'TODO：执行 Kahn BFS 展开，并用总数量判断是否无环。'},
      {at:'func main() {',to:'fmt.Println("cycle valid=", ok2)',text:'运行验证有向无环图与互锁成环图。'},
     ],
     solution:{
      code:`package main

import "fmt"

func TopoSort(n int, edges [][2]int) ([]int, bool) {
	adj := make([][]int, n)
	indeg := make([]int, n)
	for _, e := range edges {
		adj[e[0]] = append(adj[e[0]], e[1])
		indeg[e[1]]++
	}
	var q, order []int
	for i := 0; i < n; i++ {
		if indeg[i] == 0 {
			q = append(q, i)
		}
	}
	for len(q) > 0 {
		u := q[0]
		q = q[1:]
		order = append(order, u)
		for _, v := range adj[u] {
			indeg[v]--
			if indeg[v] == 0 {
				q = append(q, v)
			}
		}
	}
	return order, len(order) == n
}

func main() {
	o1, ok1 := TopoSort(4, [][2]int{{0, 1}, {0, 2}, {1, 3}, {2, 3}})
	fmt.Println("order:", o1, "valid=", ok1)
	_, ok2 := TopoSort(2, [][2]int{{0, 1}, {1, 0}})
	fmt.Println("cycle valid=", ok2)
}`,
      explain:[
       {at:'package main',to:'indeg[e[1]]++',text:'初始化依赖有向图和前置依赖入度。'},
       {at:'var q, order []int',to:'q = append(q, v)',text:'所有无前置依赖的节点先入队，依次执行并削减下游入度。'},
       {at:'return order, len(order) == n',text:'如果存在环，环内节点入度永远大于 0，最终长度必然小于 n。'},
       {at:'func main() {',to:'fmt.Println("cycle valid=", ok2)',text:'验证输出。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 topoSort：计算入度并使用 ArrayDeque 展开就绪节点。',
       '在操场运行校验输出。',
      ],
      expect:'order: [0, 1, 2, 3]\ncycle: []',
     },
     code:`import java.util.*;

public class Main {
    static List<Integer> topoSort(int n, int[][] edges) {
        List<List<Integer>> adj = new ArrayList<>();
        for (int i = 0; i < n; i++) adj.add(new ArrayList<>());
        int[] indeg = new int[n];
        for (int[] e : edges) { adj.get(e[0]).add(e[1]); indeg[e[1]]++; }
        // TODO：用队列执行 Kahn 算法，有环返回 Collections.emptyList()
        return Collections.emptyList();
    }

    public static void main(String[] args) {
        System.out.println("order: " + topoSort(4, new int[][]{{0,1},{0,2},{1,3},{2,3}}));
        System.out.println("cycle: " + topoSort(2, new int[][]{{0,1},{1,0}}));
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'return Collections.emptyList();',text:'TODO：构建入度图并完成 Kahn 队列排序和判环。'},
      {at:'public static void main(',to:'new int[][]{{0,1},{1,0}}));',text:'运行验证正常拓扑序列和循环依赖检测。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static List<Integer> topoSort(int n, int[][] edges) {
        List<List<Integer>> adj = new ArrayList<>();
        for (int i = 0; i < n; i++) adj.add(new ArrayList<>());
        int[] indeg = new int[n];
        for (int[] e : edges) { adj.get(e[0]).add(e[1]); indeg[e[1]]++; }
        Deque<Integer> q = new ArrayDeque<>();
        for (int i = 0; i < n; i++) if (indeg[i] == 0) q.add(i);
        List<Integer> order = new ArrayList<>();
        while (!q.isEmpty()) {
            int u = q.poll();
            order.add(u);
            for (int v : adj.get(u)) if (--indeg[v] == 0) q.add(v);
        }
        return order.size() == n ? order : Collections.emptyList();
    }

    public static void main(String[] args) {
        System.out.println("order: " + topoSort(4, new int[][]{{0,1},{0,2},{1,3},{2,3}}));
        System.out.println("cycle: " + topoSort(2, new int[][]{{0,1},{1,0}}));
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'for (int[] e : edges)',text:'统计每个节点的依赖关系与入度。'},
       {at:'Deque<Integer> q =',to:'return order.size() == n ? order : Collections.emptyList();',text:'队列弹出并解锁下游；若最终收集数量不等于 n 说明成环。'},
       {at:'public static void main(',to:'new int[][]{{0,1},{1,0}}));',text:'打印结果。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 topo_sort：构建邻接表与入度列表并使用 deque 展开。',
       '在操场运行校验输出。',
      ],
      expect:'order: [0, 1, 2, 3]\ncycle: []',
     },
     code:`from collections import deque

def topo_sort(n: int, edges: list[tuple[int, int]]) -> list[int]:
    adj = [[] for _ in range(n)]
    indeg = [0] * n
    for u, v in edges:
        adj[u].append(v)
        indeg[v] += 1
    # TODO：入度为 0 的节点入队，展开并检查结果长度 == n，否则返回 []
    return []

print("order:", topo_sort(4, [(0, 1), (0, 2), (1, 3), (2, 3)]))
print("cycle:", topo_sort(2, [(0, 1), (1, 0)]))`,
     explain:[
      {at:'from collections import deque',to:'return []',text:'TODO：实现 Kahn 拓扑排序与成环拦截。'},
      {at:'print("order:",',to:'print("cycle:", topo_sort(2, [(0, 1), (1, 0)]))',text:'运行检查顺序与有环检测。'},
     ],
     solution:{
      code:`from collections import deque

def topo_sort(n: int, edges: list[tuple[int, int]]) -> list[int]:
    adj = [[] for _ in range(n)]
    indeg = [0] * n
    for u, v in edges:
        adj[u].append(v)
        indeg[v] += 1
    q = deque(i for i in range(n) if indeg[i] == 0)
    order = []
    while q:
        u = q.popleft()
        order.append(u)
        for v in adj[u]:
            indeg[v] -= 1
            if indeg[v] == 0:
                q.append(v)
    return order if len(order) == n else []

print("order:", topo_sort(4, [(0, 1), (0, 2), (1, 3), (2, 3)]))
print("cycle:", topo_sort(2, [(0, 1), (1, 0)]))`,
      explain:[
       {at:'from collections import deque',to:'indeg[v] += 1',text:'建有向图与入度表。'},
       {at:'q = deque(',to:'return order if len(order) == n else []',text:'逐层展开入度为 0 节点，长度不足 n 即存在依赖环。'},
       {at:'print("order:",',to:'print("cycle:", topo_sort(2, [(0, 1), (1, 0)]))',text:'验证输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'bb-algo-pattern-1',
   q:'在一个包管理器或任务调度系统里，用来一次性求出启动顺序并检测“A 依赖 B、B 又依赖 A”成环的算法是？',
   options:['冒泡排序算法','Kahn 拓扑排序','大整数乘法器','布隆过滤查找'],
   why:['冒泡排序只能按单数值比较大小，不解决有向依赖关系。','','大整数乘法与依赖图毫无关系。','布隆过滤器是存在性集合探测工具。'],
   answer:1,
   explain:'有向图入度为 0 展开的拓扑排序能在 O(V+E) 内给出合法序列，并在节点数不足时精准报警成环。',
   interview:'q-65908ecd4d784c67',
  },
  {
   id:'bb-algo-pattern-2',
   q:'二分查找在写边界条件时，为什么在 Java/Go 等静态类型语言里推荐用 mid = lo + (hi - lo)/2 而非 (lo + hi)/2？',
   options:['因为减法加除法运算耗时更短','防 lo + hi 越界溢出','支持在未排序数组里直接检索','能够把底层数组自动转为链表'],
   why:['两者算术耗时完全没有区别。','','任何二分查找都要求单调/有序性。','不会修改底层数组类型。'],
   answer:1,
   explain:'当数组下标接近十亿级时，lo + hi 相加会超过 int32 上限变负数溢出，用 lo + (hi - lo)/2 更安全。',
   interview:'q-0385c889a7b8ea8e',
  },
  {
   id:'bb-algo-pattern-3',
   type:'multi',
   q:'哪些典型后端需求最适合用双指针或滑动窗口思路解决？（多选）',
   options:['按分钟或秒统计最近滑动限流数','计算日志中无重复字符的最长片段','合并两个已排序的时间戳分页列表','破解加密后的非对称私密私钥'],
   why:['','','','加密私钥无法靠双指针破解。'],
   answers:[0,1,2],
   explain:'单调窗口、去重区间和双路合并都能靠两个前后移动的指针在 O(N) 一次扫描内完成。',
   interview:'q-38541cc7f4c6e66a',
  },
  {
   id:'bb-algo-pattern-4',
   type:'judge',
   q:'用 Kahn 算法做拓扑排序时，只要最终排出来的节点总数少于原图节点总数，就可以确定原图存在环依赖。',
   answer:true,
   explain:'环上的节点相互等待彼此导致入度至少为 1，永远进不了队列，所以输出数量少于总结点数就是有环铁证。',
  },
  {
   id:'bb-algo-pattern-5',
   type:'fill',
   q:'要在最近 N 个提交记录中快速定位“第一次引入 Bug 的那次提交”（前提是引入后之后的全都报错），最小化检查次数应使用 ____ 搜索。',
   accepted:['二分','二分查找','binary search'],
   explain:'Git bisect 的底层原理正是单调性二分查找，1000 次提交最多测 10 次即可锁定元凶。',
  },
  {
   id:'bb-algo-pattern-6',
   q:'想从一个有序但可能有重复元素的数组里找“第一个大于等于 target 的位置”，二分缩小范围的关键动作是？',
   options:['只要相等就直接提前立刻返回','继续向左侧区间收缩','从左往右挨个元素顺次挪步比','每次先打乱数组再抽中间下标'],
   why:['直接返回可能停在中间重复位置，不保证是最左第一个。','','逐个挪步会退化成 O(N) 扫描。','打乱数组会破坏单调性导致二分失效。'],
   answer:1,
   explain:'求下界（lower_bound）时，即使 nums[mid] >= target 也要收缩右界往左继续探测更靠前的满足位置。',
   interview:'q-7934b553b7e39e8d',
  },
  {
   id:'bb-algo-pattern-7',
   type:'short',
   q:'为什么用双指针或队列实现滑动窗口比外层嵌套循环从头重算更快？',
   reference:'外层每滑一格都重新累加窗口内容会导致重复计算，复杂度达到 O(N·K)；而滑动窗口靠右边界进一位、左边界滑出一位，每个元素最多进窗一次和出窗一次，利用增量状态维持总复杂度稳定在 O(N)。',
   points:['消除窗口内元素重复遍历','每个元素最多进出窗口各一次','增量更新窗口统计状态','复杂度由 O(N*K) 降为 O(N)'],
   explain:'单调性与可增量撤销状态是使用滑动窗口的两大前提。',
  },
  {
   id:'bb-algo-pattern-8',
   type:'code',
   q:'请编写下界二分函数 lowerBound：给定升序整数数组 nums 与目标值 target，返回第一个满足 nums[i] >= target 的下标 i；若所有元素都小于 target 返回 len(nums)。',
   code:`// TODO: 查找第一个 >= target 的下标`,
   reference:`func LowerBound(nums []int, target int) int {
	lo, hi := 0, len(nums)
	for lo < hi {
		mid := lo + (hi-lo)/2
		if nums[mid] >= target {
			hi = mid
		} else {
			lo = mid + 1
		}
	}
	return lo
}`,
   references:{
    go:`func LowerBound(nums []int, target int) int {
	lo, hi := 0, len(nums)
	for lo < hi {
		mid := lo + (hi-lo)/2
		if nums[mid] >= target {
			hi = mid
		} else {
			lo = mid + 1
		}
	}
	return lo
}`,
    java:`int lowerBound(int[] nums, int target) {
    int lo = 0, hi = nums.length;
    while (lo < hi) {
        int mid = lo + (hi - lo) / 2;
        if (nums[mid] >= target) hi = mid;
        else lo = mid + 1;
    }
    return lo;
}`,
    python:`def lower_bound(nums: list[int], target: int) -> int:
    lo, hi = 0, len(nums)
    while lo < hi:
        mid = lo + (hi - lo) // 2
        if nums[mid] >= target:
            hi = mid
        else:
            lo = mid + 1
    return lo`,
   },
   points:['右边界初始化为 len 构成左闭右开区间','用 lo + (hi - lo) / 2 防止整数相加溢出','大于等于时收缩右边界 hi = mid'],
   explain:'左闭右开区间 [lo, hi) 是写出无死循环二分下界最干净统一的写法。',
  },
 ],
};

export const bbCleanArch:AiLevel={
 id:'bb-clean-arch',
 title:'分层架构、依赖注入与错误包装',
 summary:'Handler / Service / Repo 边界职责、面向接口解耦与错误链',
 lessons:[
  {
   title:'为什么所有逻辑全塞进路由处理函数最终会崩盘',
   body:'小脚本把 SQL、参数验证、第三方 HTTP 请求全写进一个接口函数看起来最快，但半年后就改不动了：测业务规则必须连真实数据库、同一段扣款逻辑在定时任务和 HTTP 接口里复制了三份。\n成熟后端常用的三层分工：\n一、Handler（传输层）：只负责解包参数、调用校验与把结果/错误翻译成 HTTP 200/400/404；\n二、Service（业务层）：编排核心流程、写事务边界与状态机，不感知 HTTP 请求头或框架；\n三、Repository（存储层）：专注读写 MySQL / Redis，对上暴露清晰的数据方法接口。',
  },
  {
   title:'依赖注入（DI）：让单元测试无需启动数据库',
   body:'如果 Service 内部直接 import 并硬连写死了全局 MySQL 连接池，单元测试根本没法孤立跑。\n做法是“面向接口依赖，通过构造函数把依赖从外部传进来”（Dependency Injection）：\n比如 OrderService 只依赖一个 OrderRepo 接口；线上运行传入基于真实 MySQL 的实现，跑自动化单测时传入纯内存 Mock 实现，毫秒级完成全链路业务逻辑验证。',
   code:`// 面向接口注入：Service 不依赖具体 MySQL，只认 Store 契约
type OrderStore interface {
    GetPrice(id int) (int, bool)
}
type OrderService struct { store OrderStore }`,
   explain:[
    {at:'type OrderStore interface {',to:'}',text:'把存储能力抽象成最小接口契约。'},
    {at:'type OrderService struct',text:'核心业务层持有接口字段，测试与线上可无缝替换底层实现。'},
   ],
  },
  {
   title:'错误传递：Sentinel Error 与保留根因包装',
   body:'切忌把底层错误吞掉（`catch(e) {}`）或用模糊的字符串到处 if err.Error() == "..." 比较。\n规范习惯：\n一、定义清晰领域错误（如 ErrNotFound、ErrInsufficientStock），上层网关/Handler 统一把 ErrNotFound 映射为 HTTP 404，把未知错误映射为 500；\n二、逐层向上返回时附加上下文（如 Go `fmt.Errorf("placeOrder id=%d: %w", id, err)`），既能看清哪里报错，又不破坏用 `errors.Is` 检查最底层错误类别。',
  },
  {
   title:'自己动手写：一个通过依赖注入解耦的三层下单服务',
   body:'按你选的语言补全 OrderService.Checkout 与 Handler 映射：Repo 接口提供 GetPrice；找不到商品映射为 404，非法数量返回 400，正常计算总价返回 200。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 OrderService.Checkout（校验数量与商品存在性）和 Handler 状态码映射。',
       '在操场使用内存 FakeRepo 直接跑通业务测试与错误分支。',
      ],
      expect:'200 total=600\n404 err=not found\n400 err=invalid qty',
     },
     code:`package main

import (
	"errors"
	"fmt"
)

var (
	errNotFound   = errors.New("not found")
	errInvalidQty = errors.New("invalid qty")
)

type ProductRepo interface {
	Price(sku string) (int, bool)
}

type FakeRepo map[string]int

func (f FakeRepo) Price(sku string) (int, bool) { p, ok := f[sku]; return p, ok }

type OrderService struct{ repo ProductRepo }

func (s *OrderService) Checkout(sku string, qty int) (int, error) {
	// TODO 1：qty <= 0 返回 errInvalidQty；查 repo 不存在返回 errNotFound；否则返回 p * qty, nil
	return 0, nil
}

func handle(s *OrderService, sku string, qty int) string {
	// TODO 2：调用 s.Checkout；用 errors.Is 把 errInvalidQty 映射成 400、errNotFound 映射成 404，成功返回 "200 total=..."
	_ = s
	return ""
}

func main() {
	svc := &OrderService{repo: FakeRepo{"book": 200}}
	fmt.Println(handle(svc, "book", 3))
	fmt.Println(handle(svc, "none", 1))
	fmt.Println(handle(svc, "book", 0))
}`,
     explain:[
      {at:'package main',to:'type OrderService struct{ repo ProductRepo }',text:'用接口定义仓储依赖并通过结构体字段注入。'},
      {at:'func (s *OrderService) Checkout(',to:'return 0, nil',text:'TODO 1：在 Service 层守住业务规则与领域错误。'},
      {at:'func handle(',to:'return ""',text:'TODO 2：在 Handler 层根据领域错误类型统一翻译 HTTP 状态码。'},
      {at:'func main() {',to:'handle(svc, "book", 0))',text:'零外部数据库依赖，直接运行验证全部路径。'},
     ],
     solution:{
      code:`package main

import (
	"errors"
	"fmt"
)

var (
	errNotFound   = errors.New("not found")
	errInvalidQty = errors.New("invalid qty")
)

type ProductRepo interface {
	Price(sku string) (int, bool)
}

type FakeRepo map[string]int

func (f FakeRepo) Price(sku string) (int, bool) { p, ok := f[sku]; return p, ok }

type OrderService struct{ repo ProductRepo }

func (s *OrderService) Checkout(sku string, qty int) (int, error) {
	if qty <= 0 {
		return 0, errInvalidQty
	}
	p, ok := s.repo.Price(sku)
	if !ok {
		return 0, fmt.Errorf("sku=%s: %w", sku, errNotFound)
	}
	return p * qty, nil
}

func handle(s *OrderService, sku string, qty int) string {
	total, err := s.Checkout(sku, qty)
	if errors.Is(err, errInvalidQty) {
		return "400 err=" + err.Error()
	}
	if errors.Is(err, errNotFound) {
		return "404 err=" + errNotFound.Error()
	}
	return fmt.Sprintf("200 total=%d", total)
}

func main() {
	svc := &OrderService{repo: FakeRepo{"book": 200}}
	fmt.Println(handle(svc, "book", 3))
	fmt.Println(handle(svc, "none", 1))
	fmt.Println(handle(svc, "book", 0))
}`,
      explain:[
       {at:'package main',to:'type OrderService struct{ repo ProductRepo }',text:'声明领域错误与存储接口契约。'},
       {at:'func (s *OrderService) Checkout(',to:'return p * qty, nil',text:'Service 用 %w 包装错误保留根因和上下文。'},
       {at:'func handle(',to:'return fmt.Sprintf("200 total=%d", total)',text:'Handler 用 errors.Is 解包判定领域错误并翻译成响应码。'},
       {at:'func main() {',to:'handle(svc, "book", 0))',text:'运行验证。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 OrderService.checkout 和 handle 状态映射。',
       '在操场运行校验输出。',
      ],
      expect:'200 total=600\n404 err=not found\n400 err=invalid qty',
     },
     code:`import java.util.*;

public class Main {
    interface ProductRepo { Integer price(String sku); }
    static class InvalidQtyException extends RuntimeException { InvalidQtyException() { super("invalid qty"); } }
    static class NotFoundException extends RuntimeException { NotFoundException() { super("not found"); } }

    static class OrderService {
        private final ProductRepo repo;
        OrderService(ProductRepo repo) { this.repo = repo; }
        int checkout(String sku, int qty) {
            // TODO 1：qty <= 0 抛 InvalidQtyException；查不到抛 NotFoundException；返回 price * qty
            return 0;
        }
    }

    static String handle(OrderService svc, String sku, int qty) {
        // TODO 2：捕获领域异常分别返回 "400 ..."、"404 ..."，正常返回 "200 total=..."
        return "";
    }

    public static void main(String[] args) {
        Map<String, Integer> db = Map.of("book", 200);
        OrderService svc = new OrderService(db::get);
        System.out.println(handle(svc, "book", 3));
        System.out.println(handle(svc, "none", 1));
        System.out.println(handle(svc, "book", 0));
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'OrderService(ProductRepo repo) { this.repo = repo; }',text:'通过构造器注入 ProductRepo 接口。'},
      {at:'int checkout(',to:'return 0;',text:'TODO 1：Service 仅抛出语义化领域异常，不硬编码 HTTP 概念。'},
      {at:'static String handle(',to:'return "";',text:'TODO 2：在网关或控制器统一映射异常到 HTTP 状态码。'},
      {at:'public static void main(',to:'handle(svc, "book", 0));',text:'运行验证。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    interface ProductRepo { Integer price(String sku); }
    static class InvalidQtyException extends RuntimeException { InvalidQtyException() { super("invalid qty"); } }
    static class NotFoundException extends RuntimeException { NotFoundException() { super("not found"); } }

    static class OrderService {
        private final ProductRepo repo;
        OrderService(ProductRepo repo) { this.repo = repo; }
        int checkout(String sku, int qty) {
            if (qty <= 0) throw new InvalidQtyException();
            Integer p = repo.price(sku);
            if (p == null) throw new NotFoundException();
            return p * qty;
        }
    }

    static String handle(OrderService svc, String sku, int qty) {
        try {
            return "200 total=" + svc.checkout(sku, qty);
        } catch (InvalidQtyException e) {
            return "400 err=" + e.getMessage();
        } catch (NotFoundException e) {
            return "404 err=" + e.getMessage();
        }
    }

    public static void main(String[] args) {
        Map<String, Integer> db = Map.of("book", 200);
        OrderService svc = new OrderService(db::get);
        System.out.println(handle(svc, "book", 3));
        System.out.println(handle(svc, "none", 1));
        System.out.println(handle(svc, "book", 0));
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'return p * qty;',text:'构造器注入 + 领域异常校验。'},
       {at:'static String handle(',to:'return "404 err=" + e.getMessage();',text:'控制器统一将异常转为状态码，避免在每个方法内到处写 try/catch。'},
       {at:'public static void main(',to:'handle(svc, "book", 0));',text:'注入匿名 Lambda 内存实现，秒级跑通测试。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 OrderService.checkout 和 handle 状态映射。',
       '在操场运行校验输出。',
      ],
      expect:'200 total=600\n404 err=not found\n400 err=invalid qty',
     },
     code:`class InvalidQtyError(Exception): pass
class NotFoundError(Exception): pass

class OrderService:
    def __init__(self, repo):
        self.repo = repo

    def checkout(self, sku: str, qty: int) -> int:
        # TODO 1：qty <= 0 抛 InvalidQtyError，查不到抛 NotFoundError
        return 0

def handle(svc: OrderService, sku: str, qty: int) -> str:
    # TODO 2：映射 InvalidQtyError -> 400, NotFoundError -> 404, 成功 -> 200 total=...
    return ""

svc = OrderService(repo={"book": 200}.get)
print(handle(svc, "book", 3))
print(handle(svc, "none", 1))
print(handle(svc, "book", 0))`,
     explain:[
      {at:'class InvalidQtyError',to:'return 0',text:'TODO 1：依赖注入 repo 并完成领域异常校验。'},
      {at:'def handle(',to:'return ""',text:'TODO 2：统一把异常翻译成 HTTP 状态响应。'},
      {at:'svc = OrderService(',to:'print(handle(svc, "book", 0))',text:'无需数据库即可测试三条完整路径。'},
     ],
     solution:{
      code:`class InvalidQtyError(Exception): pass
class NotFoundError(Exception): pass

class OrderService:
    def __init__(self, repo):
        self.repo = repo

    def checkout(self, sku: str, qty: int) -> int:
        if qty <= 0:
            raise InvalidQtyError("invalid qty")
        price = self.repo(sku)
        if price is None:
            raise NotFoundError("not found")
        return price * qty

def handle(svc: OrderService, sku: str, qty: int) -> str:
    try:
        return f"200 total={svc.checkout(sku, qty)}"
    except InvalidQtyError as e:
        return f"400 err={e}"
    except NotFoundError as e:
        return f"404 err={e}"

svc = OrderService(repo={"book": 200}.get)
print(handle(svc, "book", 3))
print(handle(svc, "none", 1))
print(handle(svc, "book", 0))`,
      explain:[
       {at:'class InvalidQtyError',to:'return price * qty',text:'清晰定义领域异常并在 Service 抛出。'},
       {at:'def handle(',to:'return f"404 err={e}"',text:'入口处做统一异常到状态码翻译。'},
       {at:'svc = OrderService(',to:'print(handle(svc, "book", 0))',text:'运行验证。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'bb-clean-arch-1',
   q:'在分层架构（Handler → Service → Repository）中，数据库事务的开启与提交边界通常应该放在哪一层？',
   options:['浏览器前端页面代码中','Service 业务编排层内','Handler JSON 序列化之前','静态常量配置文件之内'],
   why:['前端无法直接操控后端数据库的事务提交与回滚。','','Handler 不感知具体存储操作细节。','配置文件不承载运行时执行流程。'],
   answer:1,
   explain:'一次业务动作可能需要调用多个 Repository 更新多张表，因此事务边界应当由 Service 业务层统筹控制。',
  },
  {
   id:'bb-clean-arch-2',
   q:'对 OrderService 实行构造器依赖注入（传入存储接口而非写死全局 DB），带来的最大工程价值是？',
   options:['能把网络协议自动升级到 HTTP/3','解耦具体存储便于单独测试业务逻辑','免除编写任何边界参数校验代码','自动把 SQL 语句转为图数据库语句'],
   why:['依赖注入是代码模块组织方式，不改变传输协议。','','该做的参数校验依然需要在入口或业务层完成。','接口抽象并不自动改写查询方言。'],
   answer:1,
   explain:'通过接口依赖反转，测试时注入内存实现即可秒级验证核心逻辑，也便于后续平滑更换存储。',
  },
  {
   id:'bb-clean-arch-3',
   type:'multi',
   q:'关于工程中的错误处理实践，哪些原则值得遵循？（多选）',
   options:['不忽略错误返回值并附上下文','通过特定错误码区分业务故障','在内部日志保留底层完整链路','不管什么错误都悄悄 swallow 忽略'],
   why:['','','','把异常吞掉会让问题在毫无征兆下引发更深层的数据错乱。'],
   answers:[0,1,2],
   explain:'不吞错、包装上下文保留根因、按错误类型区分状态码是高质量后端代码的基本素养。',
  },
  {
   id:'bb-clean-arch-4',
   type:'judge',
   q:'为了让 Repository 层代码更通用，可以在里面直接读取前端 HTTP 的 Cookie 和 User-Agent 头。',
   answer:false,
   explain:'Repository 应该只关心数据读写，依赖 HTTP 请求细节会让它在定时任务或队列消费者场景中无法复用。',
  },
  {
   id:'bb-clean-arch-5',
   type:'fill',
   q:'高层次的业务逻辑不直接依赖低层次的数据库实现，而是双方共同依赖同一份接口抽象，这个原则叫做依赖 ____ 原则（DIP）。',
   accepted:['倒置','反转'],
   explain:'依赖倒置原则（Dependency Inversion Principle）是解耦与可测试架构的核心支柱。',
  },
  {
   id:'bb-clean-arch-6',
   q:'在 Go 里层层向上返回错误时，如果既想加上当前函数上下文又不破坏底层错误判断，应该写？',
   options:['errors.New(err.Error()) 覆盖掉','fmt.Errorf("ctx: %w", err)','fmt.Sprintf("ctx: %v", err) 拼接','直接调 panic(err) 立即中断协程'],
   why:['errors.New 生成全新字符串错误，会丢失原错误指针导致 errors.Is 失效。','','%v 仅格式化文本字符串，无法用 errors.Is 解包。','业务常规错误应返回而非直接 panic 崩溃进程。'],
   answer:1,
   explain:'%w 会实现 Unwrap() 方法包裹原错误，上层依然可以通过 errors.Is / errors.As 精准识别。',
  },
  {
   id:'bb-clean-arch-7',
   type:'short',
   q:'为什么很多团队不建议把所有业务逻辑和 SQL 语句直接写在 Controller / Handler 路由回调里？',
   reference:'把所有逻辑塞进 Handler 会造成三层耦合：第一，复用困难，同样规则无法在消息队列消费或定时任务里直接调用；第二，测业务规则被迫拉起完整 HTTP 框架和真实数据库；第三，HTTP 解析与异常翻译和复杂业务交织，文件迅速膨胀难以维护。',
   points:['跨入口（定时/MQ）无法复用逻辑','难以脱离 HTTP/DB 单独测试','代码职责混杂迅速膨胀难维护','事务边界难以跨越单一回调控制'],
   explain:'分层不是教条形式，而是为了隔离变化频率不同的模块并提高可测试性。',
  },
  {
   id:'bb-clean-arch-8',
   type:'code',
   q:'请编写一个错误状态翻译器：接收业务层返回的 err，用 errors.Is / 类型判断将 ErrUnauthorized 映射为 401，ErrNotFound 映射为 404，其他非 nil 错误统一映射为 500，nil 返回 200。',
   code:`// TODO: 将领域错误映射为 HTTP 状态码`,
   reference:`func ErrorToStatus(err, errUnauth, errNotFound error) int {
	if err == nil {
		return 200
	}
	if errors.Is(err, errUnauth) {
		return 401
	}
	if errors.Is(err, errNotFound) {
		return 404
	}
	return 500
}`,
   references:{
    go:`func ErrorToStatus(err, errUnauth, errNotFound error) int {
	if err == nil {
		return 200
	}
	if errors.Is(err, errUnauth) {
		return 401
	}
	if errors.Is(err, errNotFound) {
		return 404
	}
	return 500
}`,
    java:`int errorToStatus(Throwable err) {
    if (err == null) return 200;
    for (Throwable cur = err; cur != null; cur = cur.getCause()) {
        if (cur instanceof SecurityException) return 401;
        if (cur instanceof java.util.NoSuchElementException) return 404;
    }
    return 500;
}`,
    python:`def error_to_status(err: Exception | None) -> int:
    if err is None:
        return 200
    if isinstance(err, PermissionError):
        return 401
    if isinstance(err, LookupError):
        return 404
    return 500`,
   },
   points:['nil 无错返回 200','沿着错误链判断认证/未找到分别返回 401 与 404','未知错误兜底返回 500'],
   explain:'集中式错误映射让上百个接口对同一种领域异常保持一致的 HTTP 状态码语义。',
  },
 ],
};
