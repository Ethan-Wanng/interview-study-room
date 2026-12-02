import type {AiLevel} from '../journey';

export const bbCliGit:AiLevel={
 id:'bb-cli-git',
 title:'终端工程、Git 协作与配置管理',
 summary:'常用开发排查命令、分支变基冲突处理与 12-Factor 环境变量治理',
 lessons:[
  {
   title:'每天都在用的终端命令与排障组合拳',
   body:'写后端服务不是只点编辑器“运行”按钮。真正发版、看报错和查依赖都离不开命令行：\n一、文本与日志排查：grep/rg 按关键词或正则搜索代码与日志；tail -n 200 / tail -f 追踪最新日志输出；\n二、管道串联：cat app.log | grep ERROR | wc -l 一行统计报错总数；\n三、端口与进程检查：确认 8080/3306 被谁占用（ss -lntp 或 lsof -i:8080），快速查环境 PATH 与二进制版本。',
  },
  {
   title:'Git 协作规范：Commit、Rebase 与安全撤销',
   body:'团队协作最怕三种事故：把密钥提交进仓库、直接强推覆盖公共分支、合并出一堆垃圾 commit。\n几个核心原则：\n一、敏感文件提前进 .gitignore（.env、密钥证书、本地运行目录）；\n二、功能分支提交前做 git pull --rebase 或保持小步原子提交；\n三、撤销已推到公共分支的提交用 git revert（追加一条反向提交，历史安全），只对未推或个人独立分支才用 git reset。',
   code:`# 个人开发分支日常节奏（安全可回溯）
git checkout -b feat/order-timeout
git add -p
git commit -m "feat(order): add 15m cancel guard"
git fetch origin && git rebase origin/main`,
   explain:[
    {at:'git checkout -b feat/order-timeout',text:'每个需求或修复单独开分支，主干 main 始终保持可部署状态。'},
    {at:'git add -p',text:'交互式只暂存相关改动片段，防止把调试代码和无关文件一块带入提交。'},
    {at:'git commit -m "feat(order): add 15m cancel guard"',text:'遵循清晰的提交标题，方便以后查 git blame 定位为什么这么写。'},
    {at:'git fetch origin && git rebase origin/main',text:'拉取主干最新代码并把自己的提交整理到主干顶端，避免无意义的分叉合并记录。'},
   ],
  },
  {
   title:'12-Factor 配置管理：环境隔离与启动期强校验',
   body:'千万不要在代码里写死生产数据库密码、或者写 if env == "prod" { dsn = "..." }。正确做法是遵循 12-Factor 原则：\n一、环境配置与代码分离：端口、DSN、Redis 地址、第三方密钥统一通过环境变量注入；\n二、覆盖优先级：命令行参数 / 进程环境变量 > 本地开发 .env > 代码默认值；\n三、启动期校验（Fail-Fast）：服务刚启动还没接流量前就检查必填环境变量是否缺失或非法，有缺漏立刻打印清楚报错并退出，绝不等跑半小时有用户下单时才崩。',
  },
  {
   title:'自己动手写：一个分层配置加载与启动校验器',
   body:'按你选的语言补全 LoadConfig：按“环境变量 map 覆盖 defaults”合并配置，并校验 PORT 为 1..65535 的正整数且 DB_DSN 非空，缺失或非法直接返回具体错误。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 LoadConfig 的默认值回退、环境变量覆盖及必填字段校验。',
       '在操场运行确认合法覆盖和缺 DSN 报错的表现。',
      ],
      expect:'cfg ok -> port=9000 dsn=postgres://prod\ncfg err -> missing DB_DSN',
     },
     code:`package main

import (
	"errors"
	"fmt"
	"strconv"
)

type Config struct {
	Port  int
	DbDSN string
}

func LoadConfig(env map[string]string) (Config, error) {
	portStr := "8080"
	if v := env["PORT"]; v != "" {
		portStr = v
	}
	port, err := strconv.Atoi(portStr)
	// TODO 1：校验 err == nil 且 1 <= port <= 65535，否则返回错误 "invalid PORT"
	// TODO 2：读取 env["DB_DSN"]，若为空返回错误 "missing DB_DSN"
	_ = port
	_ = errors.New
	return Config{}, nil
}

func main() {
	c1, err1 := LoadConfig(map[string]string{"PORT": "9000", "DB_DSN": "postgres://prod"})
	fmt.Println("cfg ok ->", c1.Port, c1.DbDSN, err1)
	_, err2 := LoadConfig(map[string]string{"PORT": "8080"})
	fmt.Println("cfg err ->", err2)
}`,
     explain:[
      {at:'package main',to:'DbDSN string',text:'定义服务启动必需的配置结构体。'},
      {at:'func LoadConfig(',to:'return Config{}, nil',text:'TODO：解析默认端口与环境变量覆盖，并在启动期校验必填项。'},
      {at:'func main() {',to:'fmt.Println("cfg err ->", err2)',text:'验证正常覆盖和缺少 DB_DSN 时启动立即失败。'},
     ],
     solution:{
      code:`package main

import (
	"errors"
	"fmt"
	"strconv"
)

type Config struct {
	Port  int
	DbDSN string
}

func LoadConfig(env map[string]string) (Config, error) {
	portStr := "8080"
	if v := env["PORT"]; v != "" {
		portStr = v
	}
	port, err := strconv.Atoi(portStr)
	if err != nil || port < 1 || port > 65535 {
		return Config{}, errors.New("invalid PORT")
	}
	dsn := env["DB_DSN"]
	if dsn == "" {
		return Config{}, errors.New("missing DB_DSN")
	}
	return Config{Port: port, DbDSN: dsn}, nil
}

func main() {
	c1, err1 := LoadConfig(map[string]string{"PORT": "9000", "DB_DSN": "postgres://prod"})
	fmt.Println("cfg ok ->", c1.Port, c1.DbDSN, err1)
	_, err2 := LoadConfig(map[string]string{"PORT": "8080"})
	fmt.Println("cfg err ->", err2)
}`,
      explain:[
       {at:'package main',to:'DbDSN string',text:'配置结构体。'},
       {at:'func LoadConfig(',to:'return Config{}, errors.New("invalid PORT")',text:'PORT 允许回退默认值 8080，但必须落在合法 TCP 端口范围内。'},
       {at:'dsn := env["DB_DSN"]',to:'return Config{Port: port, DbDSN: dsn}, nil',text:'数据库连接串绝不给硬编码默认值，缺少就直接拒绝启动。'},
       {at:'func main() {',to:'fmt.Println("cfg err ->", err2)',text:'运行验证。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 loadConfig 解析端口范围和必填 DB_DSN。',
       '在操场运行校验输出。',
      ],
      expect:'cfg ok -> port=9000 dsn=postgres://prod\ncfg err -> missing DB_DSN',
     },
     code:`import java.util.*;

public class Main {
    static String loadConfig(Map<String, String> env) {
        String portRaw = env.getOrDefault("PORT", "8080");
        // TODO 1：解析 port，不在 1..65535 返回 "err: invalid PORT"
        // TODO 2：检查 env.get("DB_DSN") 非空，否则返回 "err: missing DB_DSN"
        return "port=" + portRaw;
    }

    public static void main(String[] args) {
        System.out.println(loadConfig(Map.of("PORT", "9000", "DB_DSN", "postgres://prod")));
        System.out.println(loadConfig(Map.of("PORT", "8080")));
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'return "port=" + portRaw;',text:'TODO：解析默认值覆盖，做强类型端口检查与必填项检查。'},
      {at:'public static void main(',to:'loadConfig(Map.of("PORT", "8080")));',text:'测试验证正常与缺失配置结果。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static String loadConfig(Map<String, String> env) {
        String portRaw = env.getOrDefault("PORT", "8080");
        int port;
        try {
            port = Integer.parseInt(portRaw);
        } catch (NumberFormatException e) {
            return "err: invalid PORT";
        }
        if (port < 1 || port > 65535) return "err: invalid PORT";
        String dsn = env.getOrDefault("DB_DSN", "").trim();
        if (dsn.isEmpty()) return "err: missing DB_DSN";
        return "port=" + port + " dsn=" + dsn;
    }

    public static void main(String[] args) {
        System.out.println(loadConfig(Map.of("PORT", "9000", "DB_DSN", "postgres://prod")));
        System.out.println(loadConfig(Map.of("PORT", "8080")));
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'if (port < 1 || port > 65535) return "err: invalid PORT";',text:'解析整数端口并检查合法范围。'},
       {at:'String dsn =',to:'return "port=" + port + " dsn=" + dsn;',text:'校验 DB_DSN 非空并返回最终启动配置。'},
       {at:'public static void main(',to:'loadConfig(Map.of("PORT", "8080")));',text:'验证输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 load_config 的端口范围解析和必填 DB_DSN 检查。',
       '在操场运行校验输出。',
      ],
      expect:'(9000, \'postgres://prod\')\nmissing DB_DSN',
     },
     code:`def load_config(env: dict):
    # TODO：默认 PORT=8080，校验 1 <= port <= 65535 且 DB_DSN 非空
    return {}

print(load_config({"PORT": "9000", "DB_DSN": "postgres://prod"}))
print(load_config({"PORT": "8080"}))`,
     explain:[
      {at:'def load_config(env: dict):',to:'return {}',text:'TODO：实现带默认回退和启动校验的配置加载器。'},
      {at:'print(load_config({"PORT": "9000"',to:'print(load_config({"PORT": "8080"}))',text:'运行验证正常与缺配置报错。'},
     ],
     solution:{
      code:`def load_config(env: dict):
    try:
        port = int(env.get("PORT", "8080"))
    except ValueError:
        return "invalid PORT"
    if not (1 <= port <= 65535):
        return "invalid PORT"
    dsn = env.get("DB_DSN", "").strip()
    if not dsn:
        return "missing DB_DSN"
    return (port, dsn)

print(load_config({"PORT": "9000", "DB_DSN": "postgres://prod"}))
print(load_config({"PORT": "8080"}))`,
      explain:[
       {at:'def load_config(env: dict):',to:'if not (1 <= port <= 65535):',text:'解析端口字符串格式并检查范围。'},
       {at:'return "invalid PORT"',to:'return (port, dsn)',text:'拦截非法范围端口与缺失 DB_DSN 的配置并返回可用元组。'},
       {at:'print(load_config({"PORT": "9000"',to:'print(load_config({"PORT": "8080"}))',text:'打印结果。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'bb-cli-git-1',
   q:'已经推送到团队公共 main 分支上的一个错误提交需要回退，为了不破坏其他同事的拉取记录应使用？',
   options:['git reset --hard 然后强推覆盖','git revert 追加一次反向提交','直接删掉本地 .git 目录重拉','git branch -D 删除当前分支'],
   why:['强推改写公共历史会让其他同事本地分支陷入分叉冲突。','','删 .git 目录会丢弃全部本地提交记录和暂存状态。','删除分支不能回退已经合入主干的代码。'],
   answer:1,
   explain:'公共分支历史应只增不删，git revert 通过新增一个“抵消改动”的提交来安全回退。',
   interview:'q-31ed7ebd242ddb79',
  },
  {
   id:'bb-cli-git-2',
   q:'不慎把线上数据库密码提交进了 Git 历史，即使下一个提交把它删掉了仍然有泄漏风险，原因是？',
   options:['磁盘空间马上会完全耗尽','Git 历史提交记录仍留着明文','远程仓库会自动向公众发邮件','编译器会拒绝编译空配置文件'],
   why:['文本密钥通常只有几十字节，不会占满磁盘。','','Git 不会因为删除秘钥就主动给公网发送通知。','编译器并不关心仓库历史的删除操作。'],
   answer:1,
   explain:'Git 每次提交都会保留完整快照，历史一旦暴露，必须立刻轮换吊销该密钥并清理历史对象。',
   interview:'q-f5db80a74a10c0eb',
  },
  {
   id:'bb-cli-git-3',
   type:'multi',
   q:'按照 12-Factor 应用规范治理服务端配置时，哪些做法值得推荐？（多选）',
   options:['密钥和地址通过环境变量注入','把生产密码写进代码默认常量','启动初期就立即校验必填配置','通过配置文件划分环境与代码'],
   why:['','硬编码密码既容易泄漏，又导致每次切环境都得重新编译。','',''],
   answers:[0,2,3],
   explain:'配置与代码解耦、敏感信息走环境变量并在启动期 Fail-Fast 检查是标准工程实践。',
  },
  {
   id:'bb-cli-git-4',
   type:'judge',
   q:'在个人功能分支开发时，用 git rebase main 把主干更新整理到自己提交之前，可以让提交记录保持线性整洁。',
   answer:true,
   explain:'只对自己独占的本地分支做 rebase 是安全的，既能吸收主干新代码又能减少无意义的交叉合并节点。',
   interview:'q-eedf93d3b0d049a4',
  },
  {
   id:'bb-cli-git-5',
   type:'fill',
   q:'要把不应该被 Git 追踪的 .env 文件和构建产物目录排除在版本控制之外，应该将它们写进项目根目录的 ____ 文件中。',
   accepted:['.gitignore','gitignore'],
   explain:'.gitignore 用来忽略本地敏感配置、依赖目录与编译产物。',
  },
  {
   id:'bb-cli-git-6',
   q:'想快速统计应用日志 app.log 里包含 "ERROR" 的行数，哪条命令最直接？',
   options:['grep -c "ERROR" app.log','rm -rf app.log 删除源文件','chmod 777 app.log 改权限','ping app.log 测网络丢包率'],
   why:['','rm -rf 会直接删除日志文件。','chmod 只修改文件权限，不统计文本。','ping 用于测试网络连通性，不能读日志文件。'],
   answer:0,
   explain:'grep -c 或 grep "ERROR" app.log | wc -l 能快速统计错误关键字出现次数。',
   interview:'q-c68cdee90c65dfe4',
  },
  {
   id:'bb-cli-git-7',
   type:'short',
   q:'为什么服务启动阶段就要做“配置必填项校验”，而不是用到那个配置时再懒加载报错？',
   reference:'如果把配置校验推迟到接口被首次触发时才发现缺失，部署滚动发布阶段无法第一时间感知异常，线上可能放进一半坏节点并在高峰期业务出错；启动期立即校验配合健康检查可以让新版本在接流量前就拦截失败，保护现网稳定。',
   points:['滚动发布时尽早暴露错误','防止带病实例接管真实流量','配合 K8s 就绪检查拦截坏发布','明确提示缺少哪个环境变量'],
   explain:'Fail-Fast 是基础设施类 BUG 排查成本最低的策略。',
  },
  {
   id:'bb-cli-git-8',
   type:'code',
   q:'请编写多级配置合并函数：接收默认配置 map 与环境变量 override map，返回合并后的新 map（override 中非空值覆盖默认值，不修改入参 defaults）。',
   code:`// TODO: 合并默认配置与环境变量覆盖`,
   reference:`func MergeConfig(defaults, override map[string]string) map[string]string {
	out := make(map[string]string, len(defaults))
	for k, v := range defaults {
		out[k] = v
	}
	for k, v := range override {
		if v != "" {
			out[k] = v
		}
	}
	return out
}`,
   references:{
    go:`func MergeConfig(defaults, override map[string]string) map[string]string {
	out := make(map[string]string, len(defaults))
	for k, v := range defaults {
		out[k] = v
	}
	for k, v := range override {
		if v != "" {
			out[k] = v
		}
	}
	return out
}`,
    java:`Map<String, String> mergeConfig(Map<String, String> defaults, Map<String, String> override) {
    Map<String, String> out = new HashMap<>(defaults);
    for (var e : override.entrySet()) {
        if (e.getValue() != null && !e.getValue().isEmpty()) {
            out.put(e.getKey(), e.getValue());
        }
    }
    return out;
}`,
    python:`def merge_config(defaults: dict[str, str], override: dict[str, str]) -> dict[str, str]:
    out = dict(defaults)
    for k, v in override.items():
        if v:
            out[k] = v
    return out`,
   },
   points:['先拷贝 defaults 避免原地污染入参','遍历 override 用非空值覆盖默认值','返回全新合并后的配置 map'],
   explain:'注意不能用空字符串误把合法默认值抹掉，也不要直接修改传入的 defaults 引用。',
  },
 ],
};

export const bbDsMap:AiLevel={
 id:'bb-ds-map',
 title:'工程数据结构：哈希表、堆、跳表与 LRU',
 summary:'O(1) 查找、Top-K 优先级队列、跳表与手写 O(1) LRU 缓存',
 lessons:[
  {
   title:'后端业务里最常出现的四种结构',
   body:'工程编程很少让你手搓冷门数据结构，但这四种结构天天都在 Redis、限流器、定时器和索引底层运行：\n一、哈希表（HashMap / dict）：O(1) 均摊读写，靠负载因子扩容（rehash）防哈希冲突拉长链表；\n二、最小堆/最大堆（PriorityQueue）：适合 Top-K 热门榜、合并多个有序列表和延迟定时器队列；\n三、跳表（SkipList）：多层有序链表，Redis 的 ZSet 就是用跳表 + 哈希表实现 O(log N) 区间查询；\n四、布隆过滤器（Bloom Filter）：极省内存的位数组 + 多哈希函数，“说没有就真的没有，说有可能是误判”。',
  },
  {
   title:'LRU 缓存是怎么做到 Get 和 Put 都是 O(1) 的？',
   body:'单靠哈希表能 O(1) 查找，但不知道谁“最近刚被用过”；单靠双向链表能 O(1) 把刚访问节点挪到表头、从表尾踢出最久未用节点，但查找得从头扫描 O(N)。\n把“哈希表 + 双向链表”拼在一起，就能同时实现 O(1) 查找与 O(1) 淘汰顺序维护：\n一、HashMap 存 key -> 链表节点指针；\n二、每次 get(k) 或 put 更新命中，直接 O(1) 摘除该节点并插到头部；\n三、容量满时淘汰链表尾部最老节点，并同步删掉哈希表对应 key。',
   code:`// O(1) LRU 核心数据关系
map[key] ──────► Node{key, val, prev, next}
head (最新) ◄══► NodeA ◄══► NodeB ◄══► tail (最旧待淘汰)`,
   explain:[
    {at:'map[key]',text:'哈希表负责直接定位节点地址，省去链表顺序遍历。'},
    {at:'head (最新)',text:'哨兵头尾节点配合 prev/next 指针，让头部插入与尾部摘除完全无分支且耗时稳定 O(1)。'},
   ],
  },
  {
   title:'自己动手写：一个真正的 O(1) / 有序淘汰 LRU 缓存',
   body:'按你选的语言补全 capacity=2 的 LRU 缓存：实现 Get（命中移到最新并返回，未命中返回 -1）与 Put（插入或更新为最新，超容量时淘汰最久未使用的键）。',
   variants:{
    go:{
     practice:{
      steps:[
       '用双向链表 + map 补全 LRUCache.Get 与 Put，注意命中读取也要刷新最近使用顺序。',
       '在操场运行校验淘汰顺序是否正确（Put(1), Put(2), Get(1), Put(3) 后应淘汰 2）。',
      ],
      expect:'get(1)=1 get(2)=-1 get(3)=3',
     },
     code:`package main

import (
	"container/list"
	"fmt"
)

type entry struct{ key, val int }

type LRUCache struct {
	cap   int
	items map[int]*list.Element
	order *list.List
}

func NewLRU(cap int) *LRUCache {
	return &LRUCache{cap: cap, items: make(map[int]*list.Element), order: list.New()}
}

func (c *LRUCache) Get(key int) int {
	// TODO 1：若存在则 order.MoveToFront(el) 并返回值，否则返回 -1
	return -1
}

func (c *LRUCache) Put(key, val int) {
	// TODO 2：若已存在更新值并 MoveToFront；否则头部插入，若超出 cap 弹出 Back() 并从 items 删除
}

func main() {
	c := NewLRU(2)
	c.Put(1, 1)
	c.Put(2, 2)
	v1 := c.Get(1)
	c.Put(3, 3)
	fmt.Printf("get(1)=%d get(2)=%d get(3)=%d\\n", v1, c.Get(2), c.Get(3))
}`,
     explain:[
      {at:'package main',to:'return &LRUCache{cap: cap, items: make(map[int]*list.Element), order: list.New()}',text:'使用 Go 标准库 container/list 双向链表配合 map。'},
      {at:'func (c *LRUCache) Get(key int) int {',to:'return -1',text:'TODO 1：命中时把节点移动到链表头部。'},
      {at:'func (c *LRUCache) Put(',to:'}',text:'TODO 2：写入并维持不超过容量上限，满时淘汰链表尾节点。'},
      {at:'func main() {',to:'c.Get(3))',text:'运行验证访问 1 刷新活跃度后，写入 3 会淘汰 2 而不是 1。'},
     ],
     solution:{
      code:`package main

import (
	"container/list"
	"fmt"
)

type entry struct{ key, val int }

type LRUCache struct {
	cap   int
	items map[int]*list.Element
	order *list.List
}

func NewLRU(cap int) *LRUCache {
	return &LRUCache{cap: cap, items: make(map[int]*list.Element), order: list.New()}
}

func (c *LRUCache) Get(key int) int {
	el, ok := c.items[key]
	if !ok {
		return -1
	}
	c.order.MoveToFront(el)
	return el.Value.(*entry).val
}

func (c *LRUCache) Put(key, val int) {
	if el, ok := c.items[key]; ok {
		el.Value.(*entry).val = val
		c.order.MoveToFront(el)
		return
	}
	el := c.order.PushFront(&entry{key: key, val: val})
	c.items[key] = el
	if c.order.Len() > c.cap {
		old := c.order.Back()
		c.order.Remove(old)
		delete(c.items, old.Value.(*entry).key)
	}
}

func main() {
	c := NewLRU(2)
	c.Put(1, 1)
	c.Put(2, 2)
	v1 := c.Get(1)
	c.Put(3, 3)
	fmt.Printf("get(1)=%d get(2)=%d get(3)=%d\\n", v1, c.Get(2), c.Get(3))
}`,
      explain:[
       {at:'package main',to:'return &LRUCache{cap: cap, items: make(map[int]*list.Element), order: list.New()}',text:'组合 O(1) 哈希表与双向链表。'},
       {at:'func (c *LRUCache) Get(key int) int {',to:'return el.Value.(*entry).val',text:'读取命中时务必 MoveToFront 更新为最新访问。'},
       {at:'func (c *LRUCache) Put(',to:'delete(c.items, old.Value.(*entry).key)',text:'已存在直接覆盖提升；新增超出容量时把表尾最老节点移除。'},
       {at:'func main() {',to:'c.Get(3))',text:'运行验证 2 被淘汰，1 与 3 保留。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '利用 LinkedHashMap(accessOrder=true) 补全 LRU 的 get/put 与淘汰。',
       '在操场运行校验输出。',
      ],
      expect:'get(1)=1 get(2)=-1 get(3)=3',
     },
     code:`import java.util.*;

public class Main {
    static class LRUCache extends LinkedHashMap<Integer, Integer> {
        private final int cap;
        LRUCache(int cap) { super(cap, 0.75f, true); this.cap = cap; }
        // TODO：重写 removeEldestEntry(Map.Entry<Integer, Integer> eldest) 当 size() > cap 返回 true
    }

    public static void main(String[] args) {
        LRUCache c = new LRUCache(2);
        c.put(1, 1);
        c.put(2, 2);
        int v1 = c.getOrDefault(1, -1);
        c.put(3, 3);
        System.out.println("get(1)=" + v1 + " get(2)=" + c.getOrDefault(2, -1) + " get(3)=" + c.getOrDefault(3, -1));
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'this.cap = cap; }',text:'LinkedHashMap 第三个参数传 true 即开启按访问顺序自动把命中节点移到末尾。'},
      {at:'public static void main(',to:'c.getOrDefault(3, -1));',text:'运行验证超容淘汰行为。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static class LRUCache extends LinkedHashMap<Integer, Integer> {
        private final int cap;
        LRUCache(int cap) { super(cap, 0.75f, true); this.cap = cap; }
        @Override
        protected boolean removeEldestEntry(Map.Entry<Integer, Integer> eldest) {
            return size() > cap;
        }
    }

    public static void main(String[] args) {
        LRUCache c = new LRUCache(2);
        c.put(1, 1);
        c.put(2, 2);
        int v1 = c.getOrDefault(1, -1);
        c.put(3, 3);
        System.out.println("get(1)=" + v1 + " get(2)=" + c.getOrDefault(2, -1) + " get(3)=" + c.getOrDefault(3, -1));
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'return size() > cap;',text:'继承内置按访问序链表 Map 并启用超限自动淘汰。'},
       {at:'public static void main(',to:'c.getOrDefault(3, -1));',text:'验证命中 1 后再写入 3，最老的 2 被逐出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '用 OrderedDict 补全 get 与 put，实现 O(1) LRU 缓存淘汰。',
       '在操场运行校验输出。',
      ],
      expect:'get(1)=1 get(2)=-1 get(3)=3',
     },
     code:`from collections import OrderedDict

class LRUCache:
    def __init__(self, cap: int):
        self.cap = cap
        self.items = OrderedDict()

    def get(self, key: int) -> int:
        # TODO 1：存在则 move_to_end(key) 返回，否则返回 -1
        return -1

    def put(self, key: int, val: int) -> None:
        # TODO 2：写入并移到最新位置；超过 cap 调用 popitem(last=False) 淘汰最老项
        pass

c = LRUCache(2)
c.put(1, 1)
c.put(2, 2)
v1 = c.get(1)
c.put(3, 3)
print(f"get(1)={v1} get(2)={c.get(2)} get(3)={c.get(3)}")`,
     explain:[
      {at:'from collections import OrderedDict',to:'self.items = OrderedDict()',text:'使用 Python 标准库 OrderedDict（底层哈希表 + 双向链表）。'},
      {at:'def get(self, key: int) -> int:',to:'return -1',text:'TODO 1：命中将键挪到末尾最新位。'},
      {at:'def put(self, key: int, val: int) -> None:',to:'pass',text:'TODO 2：插入/更新并淘汰最老项。'},
      {at:'c = LRUCache(2)',to:'print(f"get(1)={v1}',text:'验证淘汰策略是否正确。'},
     ],
     solution:{
      code:`from collections import OrderedDict

class LRUCache:
    def __init__(self, cap: int):
        self.cap = cap
        self.items = OrderedDict()

    def get(self, key: int) -> int:
        if key not in self.items:
            return -1
        self.items.move_to_end(key)
        return self.items[key]

    def put(self, key: int, val: int) -> None:
        self.items[key] = val
        self.items.move_to_end(key)
        if len(self.items) > self.cap:
            self.items.popitem(last=False)

c = LRUCache(2)
c.put(1, 1)
c.put(2, 2)
v1 = c.get(1)
c.put(3, 3)
print(f"get(1)={v1} get(2)={c.get(2)} get(3)={c.get(3)}")`,
      explain:[
       {at:'from collections import OrderedDict',to:'self.items = OrderedDict()',text:'初始化有序字典。'},
       {at:'def get(',to:'return self.items[key]',text:'命中时调用 move_to_end 标记最近使用。'},
       {at:'def put(',to:'self.items.popitem(last=False)',text:'更新或新增至最新，超容时从头部弹出最久未用项。'},
       {at:'c = LRUCache(2)',to:'print(f"get(1)={v1}',text:'运行验证结果。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'bb-ds-map-1',
   q:'要把 LRU 缓存的 get 和 put 时间复杂度都压到 O(1)，标准的数据结构组合是？',
   options:['哈希表配合单向链表','哈希表配合双向链表','有序数组配合二分查找','普通栈配合递归遍历'],
   why:['单向链表删中间节点需要找前驱，复杂度退化成 O(N)。','','有序数组插入或重排元素是 O(N)。','普通栈无法直接把中间访问元素挪到最前。'],
   answer:1,
   explain:'哈希表提供 O(1) 定位，双向链表自带 prev/next 实现 O(1) 摘除重排和淘汰最老节点。',
   interview:'q-b13c09da3854131b',
  },
  {
   id:'bb-ds-map-2',
   q:'布隆过滤器（Bloom Filter）用来拦截不存在的查询时，它的判断特点是？',
   options:['说不存在也可能漏判存在','说存在可能有误判但不存在为真','占用空间比全量哈希表更大','支持安全删除任意单个元素'],
   why:['所有哈希位全 1 时才判存在，不存在说明肯定有位置是 0，绝对没写过。','','布隆过滤器只存 bit 位，远比存完整字符串省内存。','原生布隆过滤器不支持直接把位置 0，否则会误伤共享位。'],
   answer:1,
   explain:'位数组可能被别的 Key 碰撞置 1，所以“可能存在”有误判率，而“不在里面”则是 100% 确定。',
   interview:'q-10fca5eeb2dea1df',
  },
  {
   id:'bb-ds-map-3',
   type:'multi',
   q:'关于最小堆 / 优先级队列（Heap）的典型后端用途，哪些说法准确？（多选）',
   options:['从亿级日志流找出 Top-K 热词','合并多个各自有序的归并文件','驱动高精度定时器的到期任务','保证哈希表内部键值完全相等'],
   why:['','','','堆维护偏序最值，与哈希碰撞无关。'],
   answers:[0,1,2],
   explain:'堆以 O(log N) 出入最值、O(1) 查堆顶，天然适合 Top-K、多路归并和按到期时间排序的定时任务。',
   interview:'q-6eab38b038a5a8b0',
  },
  {
   id:'bb-ds-map-4',
   type:'judge',
   q:'如果布隆过滤器拦截到某个用户 ID 不存在，就仍然有必要去查一次主数据库兜底确认。',
   answer:false,
   explain:'布隆过滤器对“不存在”没有漏判，只要它判定不存在就可以直接拦截返回，从而挡住缓存穿透流量。',
  },
  {
   id:'bb-ds-map-5',
   type:'fill',
   q:'Redis 有序集合 ZSet 在元素数量较多时，底层同时使用了哈希表（按成员 O(1) 查分数）与 ____（按分数范围查询并保持有序）。',
   accepted:['跳表','SkipList','skiplist','跳跃表'],
   explain:'跳表通过多层随机索引指针实现平均 O(log N) 的范围查询，代码实现也比红黑树简洁。',
   interview:'q-57fb9e7af5c408c6',
  },
  {
   id:'bb-ds-map-6',
   q:'哈希表当写入元素越来越多、负载因子超过阈值时，若不扩容会直接导致什么后果？',
   options:['磁盘权限自动变为只读','碰撞变多导致查询接近 O(N)','内存瞬间清零并重启机器','键名长度自动被截断成 4 位'],
   why:['内存哈希表与磁盘权限无关。','','哈希冲突加剧不会自动清空内存或重启机器。','冲突与键名截断无关。'],
   answer:1,
   explain:'大量 Key 落在同一个桶里会让链表退化成线性查找；因此必须在合适负载因子时扩容并渐进迁移。',
   interview:'q-0adefd5c99137f6a',
  },
  {
   id:'bb-ds-map-7',
   type:'short',
   q:'从 100 万个热搜词频中找出出现次数最多的前 10 名（Top 10），为什么建一个大小为 10 的最小堆比全局排序更合适？',
   reference:'全量排序时间和空间开销都是 O(N log N) 和 O(N)；而维护一个大小为 K=10 的最小堆，堆顶永远是当前前 10 名里的最小门槛，新词只要比堆顶大就替换堆顶再下沉调整，总时间仅需 O(N log K)，内存固定只占 10 个元素。',
   points:['全量排序 O(N log N) 开销大','最小堆只保存 K 个元素内存恒定','新元素对比堆顶淘汰较小者','复杂度降为 O(N log K)'],
   explain:'海量数据 Top-K 问题标配最小堆（求最大前 K 个）或最大堆（求最小前 K 个）。',
   interview:'q-4bb9271918ffa37c',
  },
  {
   id:'bb-ds-map-8',
   type:'code',
   q:'请编写一个限流器或缓存前置用的简化工具函数：使用一个哈希表记录每个元素的出现次数，并返回出现次数最多（并列取字典序最小）的字符串与次数。',
   code:`// TODO: 统计频次最高且字典序最小的键`,
   reference:`func TopWord(words []string) (string, int) {
	cnt := make(map[string]int)
	bestW, bestN := "", 0
	for _, w := range words {
		cnt[w]++
		if cnt[w] > bestN || (cnt[w] == bestN && (bestW == "" || w < bestW)) {
			bestW, bestN = w, cnt[w]
		}
	}
	return bestW, bestN
}`,
   references:{
    go:`func TopWord(words []string) (string, int) {
	cnt := make(map[string]int)
	bestW, bestN := "", 0
	for _, w := range words {
		cnt[w]++
		if cnt[w] > bestN || (cnt[w] == bestN && (bestW == "" || w < bestW)) {
			bestW, bestN = w, cnt[w]
		}
	}
	return bestW, bestN
}`,
    java:`String topWord(List<String> words) {
    Map<String, Integer> cnt = new HashMap<>();
    String bestW = ""; int bestN = 0;
    for (String w : words) {
        int c = cnt.merge(w, 1, Integer::sum);
        if (c > bestN || (c == bestN && (bestW.isEmpty() || w.compareTo(bestW) < 0))) {
            bestW = w; bestN = c;
        }
    }
    return bestW + ":" + bestN;
}`,
    python:`def top_word(words: list[str]) -> tuple[str, int]:
    cnt = {}
    for w in words:
        cnt[w] = cnt.get(w, 0) + 1
    best_w, best_n = "", 0
    for w, c in cnt.items():
        if c > best_n or (c == best_n and w < best_w):
            best_w, best_n = w, c
    return best_w, best_n`,
   },
   points:['用哈希表 O(1) 累加每个单词频次','正确处理频次更高替换逻辑','处理频次相同按字典序取小'],
   explain:'哈希计数在 O(N) 时间内完成汇总，并列时不要漏掉比较字典序的条件。',
  },
 ],
};
