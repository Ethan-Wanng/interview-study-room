import type {AiLevel} from '../journey';

// 微服务、云原生与系统设计 · 入门（第 1–3 关）：拆服务边界 → REST/Protobuf/gRPC 互通 → API 网关与鉴权透传。
export const msSplit:AiLevel={
 id:'ms-split',
 title:'从单体到微服务：什么时候拆、怎么划边界',
 summary:'单体 vs 微服务权衡、按领域与数据归属拆分、绞杀者迁移与接口解耦实战',
 lessons:[
  {
   title:'不要一上来就拆微服务：单体的甜区在哪里',
   body:'小团队把所有模块放进一个工程（单体应用）其实是最爽的：模块间是内存函数调用、跨表可以直接用本地数据库事务、部署和排查只需盯一个进程。\n什么时候才真正需要拆成微服务？\n一、代码库大到几十人互相踩脚、每次上线都要全员排期协调；\n二、不同模块资源诉求极端不同（比如秒杀下单需要 50 台机器，后台对账只需要 2 台，单体只能整包一起扩容）；\n三、核心链路需要与低优先级模块做故障隔离。\n否则过早拆分只会立刻背上网络超时、分布式事务、链路追踪和部署编排四座大山。',
  },
  {
   title:'怎么划边界：业务领域与“数据私有”铁律',
   body:'微服务拆分的核心原则是“一个业务领域 + 它独占的数据库”。订单服务管 orders 库，库存服务管 inventory 库。\n绝对红线：禁止服务 A 直接连库去读写服务 B 的表！只要跨服务直接读写表，B 一改表结构 A 就挂，本质上还是紧耦合的单体，只是把调用变成了更危险的隐式依赖。\n怎么判断拆错了（或拆太细）？看三个信号：\n一、每次发版两个服务都要绑在一起上线（分布式单体）；\n二、完成一个简单请求需要在两个服务之间来回 RPC 调十几次；\n三、两个服务各自直接读写同一张数据库表。',
  },
  {
   title:'平滑演进：绞杀者模式（Strangler Fig）',
   body:'绝不要停下所有新需求花半年“推翻重写微服务”，几乎都会烂尾。\n标准演进手法是绞杀者模式：\n一、在老单体前面加一层网关或反向代理；\n二、挑一个边界清晰、变更最频繁的模块（比如库存或通知）做成新服务；\n三、用网关把新功能流量按比例切到新服务，出问题秒级切回单体；\n四、明确数据所有权切换点并停掉旧代码，老单体被一点点“蚕食”替换。',
  },
  {
   title:'自己动手写：把直接改表拆成 InventoryClient 接口',
   body:'拆服务的第一步是在代码里先用接口把“远程库存服务”和“本地下单逻辑”解耦，禁止下单函数直接操作库存表。按你选的语言补全接口调用与模拟远程扣库存。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 PlaceOrder 函数：调用 InventoryClient.Reserve 而不是直接改 map，体会依赖接口解耦的好处。',
       '在操场运行校验输出。',
      ],
      expect:'order 101 -> ok=true, left=8\norder 102 -> ok=false (stock empty)',
     },
     code:`package main

import (
	"errors"
	"fmt"
)

type InventoryClient interface {
	Reserve(sku string, qty int) error
}

type RemoteInventory struct{ stock map[string]int }

func (r *RemoteInventory) Reserve(sku string, qty int) error {
	if r.stock[sku] < qty {
		return errors.New("stock empty")
	}
	r.stock[sku] -= qty
	return nil
}

func PlaceOrder(inv InventoryClient, sku string, qty int) error {
	// TODO：通过 inv 接口扣减库存，而不是直接操作底层存储
	return nil
}

func main() {
	inv := &RemoteInventory{stock: map[string]int{"book": 10}}
	fmt.Println("order 101 err:", PlaceOrder(inv, "book", 2), "left:", inv.stock["book"])
	fmt.Println("order 102 err:", PlaceOrder(inv, "book", 20))
}`,
     explain:[
      {at:'package main',to:'Reserve(sku string, qty int) error',text:'定义库存服务抽象接口 InventoryClient，订单层只依赖接口。'},
      {at:'type RemoteInventory struct',to:'return nil',text:'用 RemoteInventory 模拟远端库存服务的实现与库存状态。'},
      {at:'func PlaceOrder(',to:'return nil',text:'TODO：调用 inv.Reserve 接口完成解耦扣减。'},
      {at:'func main() {',to:'fmt.Println("order 102 err:", PlaceOrder(inv, "book", 20))',text:'运行验证正常下单与库存不足拦截。'},
     ],
     solution:{
      code:`package main

import (
	"errors"
	"fmt"
)

type InventoryClient interface {
	Reserve(sku string, qty int) error
}

type RemoteInventory struct{ stock map[string]int }

func (r *RemoteInventory) Reserve(sku string, qty int) error {
	if r.stock[sku] < qty {
		return errors.New("stock empty")
	}
	r.stock[sku] -= qty
	return nil
}

func PlaceOrder(inv InventoryClient, sku string, qty int) error {
	if qty <= 0 {
		return errors.New("invalid qty")
	}
	return inv.Reserve(sku, qty)
}

func main() {
	inv := &RemoteInventory{stock: map[string]int{"book": 10}}
	fmt.Println("order 101 err:", PlaceOrder(inv, "book", 2), "left:", inv.stock["book"])
	fmt.Println("order 102 err:", PlaceOrder(inv, "book", 20))
}`,
      explain:[
       {at:'package main',to:'Reserve(sku string, qty int) error',text:'订单模块只认 InventoryClient 接口，不知道背后是本地调用还是 gRPC。'},
       {at:'type RemoteInventory struct',to:'return nil',text:'库存服务独占管理自己的 stock 数据，外人不能直接读写。'},
       {at:'func PlaceOrder(',to:'return inv.Reserve(sku, qty)',text:'下单先校验数量合法，再通过远程客户端接口请求库存服务。'},
       {at:'func main() {',to:'fmt.Println("order 102 err:", PlaceOrder(inv, "book", 20))',text:'运行验证解耦调用。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 OrderService.placeOrder，通过 InventoryClient 接口而非直接改库存 Map 完成解耦调用。',
       '在操场运行校验输出。',
      ],
      expect:'order 101: ok left=8\norder 102: stock empty',
     },
     code:`import java.util.*;

public class Main {
    interface InventoryClient {
        void reserve(String sku, int qty);
    }

    static class RemoteInventory implements InventoryClient {
        final Map<String, Integer> stock = new HashMap<>(Map.of("book", 10));
        public void reserve(String sku, int qty) {
            int cur = stock.getOrDefault(sku, 0);
            if (cur < qty) throw new IllegalStateException("stock empty");
            stock.put(sku, cur - qty);
        }
    }

    static String placeOrder(InventoryClient inv, String sku, int qty) {
        // TODO：校验 qty > 0 后调用 inv.reserve，捕获异常返回错误消息
        return "ok";
    }

    public static void main(String[] args) {
        RemoteInventory inv = new RemoteInventory();
        System.out.println("order 101: " + placeOrder(inv, "book", 2) + " left=" + inv.stock.get("book"));
        System.out.println("order 102: " + placeOrder(inv, "book", 20));
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'interface InventoryClient {',text:'定义跨服务边界的库存客户端接口。'},
      {at:'void reserve(String sku, int qty);',to:'static String placeOrder(',text:'RemoteInventory 独占管理库存状态；placeOrder 不直接访问库存 Map。'},
      {at:'// TODO：校验 qty > 0',to:'return "ok";',text:'TODO：通过接口调用库存服务并处理失败结果。'},
      {at:'public static void main(String[] args) {',to:'System.out.println("order 102: " + placeOrder(inv, "book", 20));',text:'运行检验正常下单与库存不足反馈。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    interface InventoryClient {
        void reserve(String sku, int qty);
    }

    static class RemoteInventory implements InventoryClient {
        final Map<String, Integer> stock = new HashMap<>(Map.of("book", 10));
        public void reserve(String sku, int qty) {
            int cur = stock.getOrDefault(sku, 0);
            if (cur < qty) throw new IllegalStateException("stock empty");
            stock.put(sku, cur - qty);
        }
    }

    static String placeOrder(InventoryClient inv, String sku, int qty) {
        if (qty <= 0) return "invalid qty";
        try {
            inv.reserve(sku, qty);
            return "ok";
        } catch (IllegalStateException e) {
            return e.getMessage();
        }
    }

    public static void main(String[] args) {
        RemoteInventory inv = new RemoteInventory();
        System.out.println("order 101: " + placeOrder(inv, "book", 2) + " left=" + inv.stock.get("book"));
        System.out.println("order 102: " + placeOrder(inv, "book", 20));
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'stock.put(sku, cur - qty);',text:'定义接口与库存服务私有数据实现。'},
       {at:'static String placeOrder(',to:'return e.getMessage();',text:'通过 InventoryClient 接口发起预占库存调用，不触碰对方数据存储。'},
       {at:'public static void main(String[] args) {',to:'System.out.println("order 102: " + placeOrder(inv, "book", 20));',text:'运行查看输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 place_order 函数，通过 InventoryClient 接口方法而非直接修改库存字典扣减。',
       '在操场运行校验输出。',
      ],
      expect:'order 101: ok left= 8\norder 102: stock empty',
     },
     code:`class RemoteInventory:
    def __init__(self):
        self._stock = {"book": 10}

    def reserve(self, sku: str, qty: int):
        if self._stock.get(sku, 0) < qty:
            raise ValueError("stock empty")
        self._stock[sku] -= qty

def place_order(inv, sku: str, qty: int) -> str:
    # TODO：检查 qty > 0，调用 inv.reserve(sku, qty) 并捕获异常返回错误信息
    return "ok"

inv = RemoteInventory()
print("order 101:", place_order(inv, "book", 2), "left=", inv._stock["book"])
print("order 102:", place_order(inv, "book", 20))`,
     explain:[
      {at:'class RemoteInventory:',to:'self._stock[sku] -= qty',text:'库存服务独占管理 _stock 状态，只对外暴露 reserve 接口。'},
      {at:'def place_order(inv, sku: str, qty: int) -> str:',to:'return "ok"',text:'TODO：调用接口完成下单扣库存并处理异常。'},
      {at:'inv = RemoteInventory()',to:'print("order 102:", place_order(inv, "book", 20))',text:'测试验证两次下单的结果。'},
     ],
     solution:{
      code:`class RemoteInventory:
    def __init__(self):
        self._stock = {"book": 10}

    def reserve(self, sku: str, qty: int):
        if self._stock.get(sku, 0) < qty:
            raise ValueError("stock empty")
        self._stock[sku] -= qty

def place_order(inv, sku: str, qty: int) -> str:
    if qty <= 0:
        return "invalid qty"
    try:
        inv.reserve(sku, qty)
        return "ok"
    except ValueError as e:
        return str(e)

inv = RemoteInventory()
print("order 101:", place_order(inv, "book", 2), "left=", inv._stock["book"])
print("order 102:", place_order(inv, "book", 20))`,
      explain:[
       {at:'class RemoteInventory:',to:'self._stock[sku] -= qty',text:'定义远端库存服务封装。'},
       {at:'def place_order(',to:'return str(e)',text:'先校验参数再调用 inv.reserve 接口，严格隔离各自的数据归属。'},
       {at:'inv = RemoteInventory()',to:'print("order 102:", place_order(inv, "book", 20))',text:'运行输出验证。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'ms-split-1',
   q:'把单体拆分成微服务时，下面哪条拆分边界属于典型的反模式（分布式单体）？',
   options:['按业务领域各自独占数据库表','每次发布需求都需两个服务同步上线','通过稳定 API 协议跨服务通信','把高并发秒杀模块单独拆出来扩容'],
   why:['各自独占数据库是微服务拆分的核心原则。','','通过 API 通信是合理的服务间解耦方式。','把热点弹性模块独立拆出正好发挥微服务优势。'],
   answer:1,
   explain:'两个服务强绑定且每次发版都必须一起上线，说明边界划错了，既没享受到独立交付又多了网络复杂度。',
   interview:'q-95b656f5b11cb77f',
  },
  {
   id:'ms-split-2',
   q:'订单服务想查询库存数量，最符合微服务架构原则的做法是？',
   options:['直接连库存服务的 MySQL 查表','通过库存服务的 API 接口获取','把订单表和库存表合并进同一个库','在订单服务代码里复制一份库存表'],
   why:['跨服务直连对方的数据库表会破坏数据封装，造成隐式强耦合。','','合库等于退回单体共享库，无法独立演进。','无同步机制地复制一份表会立刻产生数据不一致。'],
   answer:1,
   explain:'服务之间只能通过定义清晰的 API 或异步事件交互，绝不能跨服务直连对方的数据库。',
  },
  {
   id:'ms-split-3',
   type:'multi',
   q:'关于何时把单体拆分为微服务，哪些信号说明拆分时机比较成熟？（多选）',
   options:['研发人数增多同一仓库频繁合并冲突','某热点功能需要独立于其余模块扩容','为了跟风新技术哪怕只有两三个接口','各模块希望用不同节奏独立发布上线'],
   why:['','','为了技术虚荣心在小项目强拆微服务只会大幅拖慢迭代速度。',''],
   answers:[0,1,3],
   explain:'微服务解决的是团队协作扩展、独立扩容和独立部署问题，而非小项目炫技。',
  },
  {
   id:'ms-split-4',
   type:'judge',
   q:'一旦团队决定迁移到微服务，最稳妥的方式是暂停一切新需求，用半年时间把整个单体彻底推翻重写后再一次性切换上线。',
   answer:false,
   explain:'大爆炸式重写风险极高；工程上采用绞杀者模式（Strangler Fig），在网关后一块块渐进替换并保留秒级回滚能力。',
  },
  {
   id:'ms-split-5',
   type:'fill',
   q:'在单体前面架设网关，逐步将独立业务迁往新服务、逐渐替代老单体的演进方法称为 ____ 模式。',
   accepted:['绞杀者','Strangler','Strangler Fig','strangler'],
   explain:'绞杀者模式允许新老系统长期和平共存并按流量比例安全切换。',
  },
  {
   id:'ms-split-6',
   q:'拆分成微服务后，原本单体里很容易保证的一件事会明显变难，它是？',
   options:['给函数传参数和打印文本日志','跨多个服务数据库的强一致事务','配置本地单元测试和代码格式化','使用版本控制工具提交代码更改'],
   why:['传参和打日志在微服务下依然存在且不难。','','单测和格式化在独立小仓库里反而更简单。','Git 代码提交与单体/微服务无关。'],
   answer:1,
   explain:'跨服务边界无法直接用单机数据库 ACID 事务包裹，必须改用 Outbox、Saga 等最终一致模式。',
  },
  {
   id:'ms-split-7',
   type:'judge',
   q:'微服务不是拆得越细越好，如果完成一次普通下单要在内部触发十几次同步链式调用，往往说明拆得过碎。',
   answer:true,
   explain:'过碎拆分会让网络延迟叠加、故障率指数级上升，运维成本远超收益。',
  },
  {
   id:'ms-split-8',
   type:'code',
   q:'为了将“订单创建”与“库存扣减”解耦为独立服务调用，请实现 OrderService.CreateOrder：先校验请求数量 > 0，再通过抽象接口 InventoryClient.Reserve 预占库存，若库存服务失败直接返回错误而不落单。',
   code:`// TODO: 请实现解耦后的 CreateOrder 核心流程`,
   reference:`func (s *OrderService) CreateOrder(ctx context.Context, sku string, qty int) (string, error) {
	if qty <= 0 {
		return "", errors.New("invalid qty")
	}
	if err := s.invClient.Reserve(ctx, sku, qty); err != nil {
		return "", err
	}
	return s.orderRepo.Insert(ctx, sku, qty)
}`,
   references:{
    go:`func (s *OrderService) CreateOrder(ctx context.Context, sku string, qty int) (string, error) {
	if qty <= 0 {
		return "", errors.New("invalid qty")
	}
	if err := s.invClient.Reserve(ctx, sku, qty); err != nil {
		return "", err
	}
	return s.orderRepo.Insert(ctx, sku, qty)
}`,
    java:`String createOrder(String sku, int qty) {
    if (qty <= 0) {
        throw new IllegalArgumentException("invalid qty");
    }
    invClient.reserve(sku, qty);
    return orderRepo.insert(sku, qty);
}`,
    python:`def create_order(self, sku: str, qty: int) -> str:
    if qty <= 0:
        raise ValueError("invalid qty")
    self.inv_client.reserve(sku, qty)
    return self.order_repo.insert(sku, qty)`,
   },
   points:[
    '校验参数 qty <= 0 时拦截报错',
    '调用抽象的 InventoryClient 接口而非直接访问库存表',
    '库存预占失败时不创建订单并向上返回错误',
   ],
   explain:'通过客户端抽象接口调用下游服务，在逻辑上隔离了库存数据库依赖。',
  },
 ],
};

export const msRpcGrpc:AiLevel={
 id:'ms-rpc-grpc',
 title:'服务间通信实战：REST、Protobuf 与 gRPC 双服务互通',
 summary:'HTTP+JSON vs gRPC 选型、Proto IDL 契约与字段号演进，跑通双服务本地互调',
 lessons:[
  {
   title:'对外 HTTP+JSON，对内为什么常用 gRPC',
   body:'服务拆开后，A 调 B 主要有两条路：\n一、RESTful HTTP/1.1 + JSON：人类可读、浏览器直接调试、第三方对接无门槛，适合网关对外接口；\n二、RPC（特别是 gRPC）：用 Protobuf 二进制序列化（体积比 JSON 小、解析快几倍），底层跑在 HTTP/2 多路复用上，还自带严格类型契约。\n所以常见组合是：对外网关提供 HTTP+JSON，内部微服务高频互调用 gRPC。',
  },
  {
   title:'Protobuf 契约与向后兼容铁律：字段编号不要改',
   body:'gRPC 用 .proto 文件定义接口（IDL），再用 protoc 工具自动生成 Go/Java/Python 的客户端和服务端桩代码，不用手写 JSON 编解码和 URL 拼接。\n二进制编码传输的是字段编号（如 = 1、= 2）而不是字段名字符串！\n演进铁律：\n一、已上线使用的字段编号绝对不能改，也不能删掉后立刻把编号挪给别的字段复用（废弃要用 reserved 占位）；\n二、新增字段直接给新编号，老客户端会安全忽略不认识的新编号，实现前后版本无缝灰度共存。',
   code:`syntax = "proto3";
package inventory.v1;

service InventoryService {
  rpc Reserve (ReserveReq) returns (ReserveResp);
}

message ReserveReq {
  string sku = 1;
  int32  qty = 2;
}

message ReserveResp {
  bool   ok   = 1;
  int32  left = 2;
}`,
   explain:[
    {at:'syntax = "proto3";',to:'package inventory.v1;',text:'声明 proto3 语法以及带版本号的包名。'},
    {at:'service InventoryService {',to:'}',text:'定义一个服务接口及 RPC 方法签名。'},
    {at:'message ReserveReq {',to:'int32  qty = 2;',text:'请求消息结构，数字 1、2 是序列化使用的唯一字段编号，上线后不能改变。'},
    {at:'message ReserveResp {',to:'int32  left = 2;',text:'响应消息结构，返回预占结果和剩余库存。'},
   ],
  },
  {
   title:'各语言怎么生成和跑通 gRPC 代码',
   body:'实际工程里只需要执行对应语言的 protoc 插件命令，就会生成 Client Stub 和 Server Base 类：\n一、Go：protoc --go_out=. --go-grpc_out=. inventory.proto，服务端实现 UnimplementedInventoryServiceServer，客户端调用 pb.NewInventoryServiceClient(conn)；\n二、Java：Maven 配 protobuf-maven-plugin 自动生成 InventoryServiceGrpc.InventoryServiceBlockingStub；\n三、Python：python -m grpc_tools.protoc -I. --python_out=. --grpc_python_out=. inventory.proto。',
  },
  {
   title:'自己动手写：跑通双服务 HTTP+JSON 跨服务调用',
   body:'因为标准在线环境只有标准库，我们在单进程里启动“库存服务”HTTP Server，再让“订单服务”作为客户端发真实网络请求调用它，并正确处理 409 库存不足响应！按你选的语言补全客户端调用逻辑。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 callInventory：使用 http.Post 向 baseURL+"/reserve" 发送 JSON 请求并判断 HTTP 状态码。',
       '在操场运行，验证跨端口网络互通与 200 / 409 错误处理。',
      ],
      expect:'order 1 -> 200 ok\norder 2 -> 409 conflict',
     },
     code:`package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
)

func startInventoryServer() *httptest.Server {
	stock := 5
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct{ Qty int }
		_ = json.NewDecoder(r.Body).Decode(&req)
		if stock < req.Qty {
			http.Error(w, "conflict", http.StatusConflict)
			return
		}
		stock -= req.Qty
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("ok"))
	}))
}

func callInventory(baseURL string, qty int) (int, error) {
	body, _ := json.Marshal(map[string]int{"qty": qty})
	// TODO：向 baseURL + "/reserve" 发 POST 请求，关闭 resp.Body 并返回 resp.StatusCode
	_ = body
	return 0, nil
}

func main() {
	srv := startInventoryServer()
	defer srv.Close()
	c1, _ := callInventory(srv.URL, 3)
	c2, _ := callInventory(srv.URL, 4)
	fmt.Println("order 1 status:", c1)
	fmt.Println("order 2 status:", c2)
	_ = bytes.NewReader
}`,
     explain:[
      {at:'package main',to:'import (',text:'导入 Go 标准网络与测试服务器包。'},
      {at:'"bytes"',to:'"net/http/httptest"',text:'用 httptest 起一个真实监听 TCP 端口的库存微服务。'},
      {at:'func startInventoryServer()',to:'_, _ = w.Write([]byte("ok"))',text:'库存服务：库存充足扣减返回 200，不足返回 409 Conflict。'},
      {at:'func callInventory(',to:'return 0, nil',text:'TODO：用 http.Post 发起真实 RPC/HTTP 请求并读状态码。'},
      {at:'func main() {',to:'_ = bytes.NewReader',text:'连续两次下单 3 件和 4 件，验证 200 与 409 状态码。'},
     ],
     solution:{
      code:`package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
)

func startInventoryServer() *httptest.Server {
	stock := 5
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct{ Qty int }
		_ = json.NewDecoder(r.Body).Decode(&req)
		if stock < req.Qty {
			http.Error(w, "conflict", http.StatusConflict)
			return
		}
		stock -= req.Qty
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("ok"))
	}))
}

func callInventory(baseURL string, qty int) (int, error) {
	body, _ := json.Marshal(map[string]int{"qty": qty})
	resp, err := http.Post(baseURL+"/reserve", "application/json", bytes.NewReader(body))
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()
	return resp.StatusCode, nil
}

func main() {
	srv := startInventoryServer()
	defer srv.Close()
	c1, _ := callInventory(srv.URL, 3)
	c2, _ := callInventory(srv.URL, 4)
	fmt.Println("order 1 status:", c1)
	fmt.Println("order 2 status:", c2)
}`,
      explain:[
       {at:'package main',to:'"net/http/httptest"',text:'导入标准库包。'},
       {at:'func startInventoryServer()',to:'_, _ = w.Write([]byte("ok"))',text:'模拟库存服务 HTTP 端，起始库存 5。'},
       {at:'func callInventory(',to:'return resp.StatusCode, nil',text:'序列化 JSON 发 POST 请求，用 defer resp.Body.Close() 防止底层连接泄露，并返回状态码。'},
       {at:'func main() {',to:'fmt.Println("order 2 status:", c2)',text:'运行验证双服务本地互调：第一笔 200，第二笔剩余 2 < 4 返回 409。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 callInventory：使用 Java 11+ HttpClient 向本地 HttpServer 发送 POST 请求并返回状态码。',
       '在操场运行校验输出。',
      ],
      expect:'order 1 status: 200\norder 2 status: 409',
     },
     code:`import com.sun.net.httpserver.HttpServer;
import java.net.*;
import java.net.http.*;
import java.util.concurrent.atomic.AtomicInteger;

public class Main {
    static int callInventory(String url, int qty) throws Exception {
        // TODO：用 HttpClient 发送 POST JSON {"qty":qty} 到 url 并返回 statusCode()
        return 0;
    }

    public static void main(String[] args) throws Exception {
        AtomicInteger stock = new AtomicInteger(5);
        HttpServer srv = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        srv.createContext("/reserve", ex -> {
            String body = new String(ex.getRequestBody().readAllBytes());
            int qty = Integer.parseInt(body.replaceAll("\\D+", ""));
            int code = stock.get() >= qty ? 200 : 409;
            if (code == 200) stock.addAndGet(-qty);
            ex.sendResponseHeaders(code, -1);
            ex.close();
        });
        srv.start();
        String base = "http://127.0.0.1:" + srv.getAddress().getPort() + "/reserve";
        System.out.println("order 1 status: " + callInventory(base, 3));
        System.out.println("order 2 status: " + callInventory(base, 4));
        srv.stop(0);
    }
}`,
     explain:[
      {at:'import com.sun.net.httpserver.HttpServer;',to:'import java.util.concurrent.atomic.AtomicInteger;',text:'引入 JDK 内置 HttpServer 与 HttpClient。'},
      {at:'public class Main {',to:'return 0;',text:'TODO：发 POST 请求到库存服务接口。'},
      {at:'public static void main(String[] args) throws Exception {',to:'srv.stop(0);',text:'拉起本地端口服务并测试两次跨服务调用。'},
     ],
     solution:{
      code:`import com.sun.net.httpserver.HttpServer;
import java.net.*;
import java.net.http.*;
import java.util.concurrent.atomic.AtomicInteger;

public class Main {
    static int callInventory(String url, int qty) throws Exception {
        HttpClient client = HttpClient.newHttpClient();
        HttpRequest req = HttpRequest.newBuilder(URI.create(url))
            .header("Content-Type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString("{\"qty\":" + qty + "}"))
            .build();
        return client.send(req, HttpResponse.BodyHandlers.discarding()).statusCode();
    }

    public static void main(String[] args) throws Exception {
        AtomicInteger stock = new AtomicInteger(5);
        HttpServer srv = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        srv.createContext("/reserve", ex -> {
            String body = new String(ex.getRequestBody().readAllBytes());
            int qty = Integer.parseInt(body.replaceAll("\\D+", ""));
            int code = stock.get() >= qty ? 200 : 409;
            if (code == 200) stock.addAndGet(-qty);
            ex.sendResponseHeaders(code, -1);
            ex.close();
        });
        srv.start();
        String base = "http://127.0.0.1:" + srv.getAddress().getPort() + "/reserve";
        System.out.println("order 1 status: " + callInventory(base, 3));
        System.out.println("order 2 status: " + callInventory(base, 4));
        srv.stop(0);
    }
}`,
      explain:[
       {at:'import com.sun.net.httpserver.HttpServer;',to:'import java.util.concurrent.atomic.AtomicInteger;',text:'引入内置 HTTP 工具包。'},
       {at:'public class Main {',to:'return client.send(req, HttpResponse.BodyHandlers.discarding()).statusCode();',text:'构造 POST JSON 请求发送到库存服务端并读取 HTTP 状态码。'},
       {at:'public static void main(String[] args) throws Exception {',to:'srv.stop(0);',text:'启动服务端并在本地环回端口测试 200 与 409 响应。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 call_inventory：使用 urllib.request 向本地库存 HTTP 服务发送 POST JSON 请求并处理 409 HTTPError。',
       '在操场运行校验输出。',
      ],
      expect:'order 1 status: 200\norder 2 status: 409',
     },
     code:`import http.server, json, threading, urllib.error, urllib.request

STOCK = {"left": 5}

class InvHandler(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0))
        qty = json.loads(self.rfile.read(n))["qty"]
        code = 200 if STOCK["left"] >= qty else 409
        if code == 200:
            STOCK["left"] -= qty
        self.send_response(code)
        self.end_headers()
    def log_message(self, *a): pass

srv = http.server.HTTPServer(("127.0.0.1", 0), InvHandler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{srv.server_port}/reserve"

def call_inventory(qty: int) -> int:
    # TODO：向 url 发送 POST JSON 请求并返回 HTTP 状态码（注意捕获 urllib.error.HTTPError 返回 e.code）
    return 0

print("order 1 status:", call_inventory(3))
print("order 2 status:", call_inventory(4))
srv.shutdown()`,
     explain:[
      {at:'import http.server',to:'url = f"http://127.0.0.1:{srv.server_port}/reserve"',text:'在后台线程启动真实库存 HTTP 服务，初始库存 5。'},
      {at:'def call_inventory(qty: int) -> int:',to:'return 0',text:'TODO：发 POST 请求并正确提取 200/409 状态码。'},
      {at:'print("order 1 status:", call_inventory(3))',to:'srv.shutdown()',text:'验证第一次成功 200，第二次不足返回 409。'},
     ],
     solution:{
      code:`import http.server, json, threading, urllib.error, urllib.request

STOCK = {"left": 5}

class InvHandler(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0))
        qty = json.loads(self.rfile.read(n))["qty"]
        code = 200 if STOCK["left"] >= qty else 409
        if code == 200:
            STOCK["left"] -= qty
        self.send_response(code)
        self.end_headers()
    def log_message(self, *a): pass

srv = http.server.HTTPServer(("127.0.0.1", 0), InvHandler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{srv.server_port}/reserve"

def call_inventory(qty: int) -> int:
    req = urllib.request.Request(url, data=json.dumps({"qty": qty}).encode(), headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status
    except urllib.error.HTTPError as e:
        return e.code

print("order 1 status:", call_inventory(3))
print("order 2 status:", call_inventory(4))
srv.shutdown()`,
      explain:[
       {at:'import http.server',to:'url = f"http://127.0.0.1:{srv.server_port}/reserve"',text:'启动本地库存服务线程。'},
       {at:'def call_inventory(qty: int) -> int:',to:'return e.code',text:'发 POST JSON 请求；urllib 对 4xx 会抛 HTTPError，从异常中取出状态码 409。'},
       {at:'print("order 1 status:", call_inventory(3))',to:'srv.shutdown()',text:'测试双服务本地通信并优雅关闭服务。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'ms-rpc-grpc-1',
   q:'内部微服务之间大量使用 gRPC 而较少直接暴露给浏览器前端，主要原因是？',
   options:['二进制基于 HTTP/2 浏览器不原生支持','无法传输超过 1KB 的业务数据载荷','底层传输协议缺少加密与证书认证机制','接口契约局限于 Python 和 Go 语言互调'],
   why:['','gRPC 支持传输较大载荷并支持流式拆帧传输。','gRPC 原生基于 TLS 与 HTTP/2 运行。','gRPC 支持 Java/C++/Node/Rust 等十几种语言自动生成代码。'],
   answer:0,
   explain:'gRPC 依赖 HTTP/2 帧和二进制 Protobuf，内部高效但浏览器端通常需经由网关或 gRPC-Web 转换。',
   interview:'q-bae3ef9bd253e77c',
  },
  {
   id:'ms-rpc-grpc-2',
   q:'在修改一个已经在线上运行的 .proto 消息定义时，下面哪种做法会破坏前后版本兼容性？',
   options:['在消息末尾增加一个全新编号的字段','把已有字段的编号 2 改为编号 5','把不再需要的旧字段标为 reserved','给字段保留原本的类型与编号不变'],
   why:['新增全新编号时老版本会安全忽略，向后兼容。','','reserved 正是用来防止别人误复用已删除字段编号的正确做法。','保持原有类型和编号是最稳定的兼容策略。'],
   answer:1,
   explain:'Protobuf 靠数字字段编号而不是字段名反序列化，修改已有字段编号会导致新旧程序错位解析甚至崩溃。',
  },
  {
   id:'ms-rpc-grpc-3',
   type:'multi',
   q:'相比 HTTP/1.1 + JSON，gRPC 的主要优势包括哪些？（多选）',
   options:['Protobuf 二进制编码体积小解析快','IDL 契约驱动可自动生成多语言桩代码','基于 HTTP/2 支持多路复用与流式通信','无需定义接口文档就能在浏览器直接调试'],
   why:['','','','gRPC 强依赖 .proto 接口定义且二进制载荷对浏览器和肉眼不直观。'],
   answers:[0,1,2],
   explain:'高效二进制编码、强类型契约代码生成与 HTTP/2 多路复用流是 gRPC 最突出的三大工程优势。',
  },
  {
   id:'ms-rpc-grpc-4',
   type:'judge',
   q:'在使用 gRPC 时，客户端如果只发出请求而完全不用配置超时（Deadline），服务端卡住时连接也会马上自动断开。',
   answer:false,
   explain:'如果不设置 Deadline/Timeout，客户端可能会长时间甚至无限阻塞等待响应，进而耗尽自身线程或 goroutine。',
  },
  {
   id:'ms-rpc-grpc-5',
   type:'fill',
   q:'gRPC 默认使用 ____ 作为接口描述语言（IDL）与数据序列化协议，底层传输跑在 HTTP/2 之上。',
   accepted:['Protobuf','protobuf','Protocol Buffers','proto3'],
   explain:'Protocol Buffers（Protobuf）通过 .proto 文件同时定义数据结构与 RPC 服务接口。',
  },
  {
   id:'ms-rpc-grpc-6',
   q:'一个项目里“对外给 App/网页的 API”与“内部订单调库存的 API”，最常见合理的协议组合是？',
   options:['对外用 HTTP+JSON，内部用 gRPC','对外用纯 TCP，内部用 FTP 传文件','对外用 gRPC，内部用手动拼接字符串','全部强行改成 UDP 广播通信'],
   why:['','Web 与移动端最通用的是 HTTP+JSON。','浏览器无法直接调原生 gRPC，内部手工拼字符串维护极差。','UDP 无连接不可靠，不适合核心交易调用。'],
   answer:0,
   explain:'对外开放 HTTP+JSON（易调试、生态通用），内部高性能高频互调用 gRPC（强类型、低开销）。',
  },
  {
   id:'ms-rpc-grpc-7',
   type:'judge',
   q:'用 Go 的 http.Client 发完跨服务请求拿到 resp 后，即便不读取响应体也应当调用 resp.Body.Close()，否则底层 TCP 连接无法被连接池复用甚至泄漏。',
   answer:true,
   explain:'这是 Go HTTP 客户端高频踩坑点：忘记关闭 Body 会让连接保持占用状态直到文件描述符耗尽。',
  },
  {
   id:'ms-rpc-grpc-8',
   type:'code',
   q:'请编写跨服务客户端调用逻辑：发送请求预占库存时，检查 HTTP 状态码。2xx 返回成功；409 返回业务库存不足错误（不重试）；5xx 返回服务端临时故障错误（供上层决定是否重试）。',
   code:`// TODO: 实现服务间 HTTP 响应状态码映射函数`,
   reference:`func mapRemoteStatus(code int) error {
	if code >= 200 && code < 300 {
		return nil
	}
	if code == 409 {
		return ErrInsufficientStock
	}
	if code >= 500 {
		return ErrRemoteTemporary
	}
	return fmt.Errorf("unexpected status: %d", code)
}`,
   references:{
    go:`func mapRemoteStatus(code int) error {
	if code >= 200 && code < 300 {
		return nil
	}
	if code == 409 {
		return ErrInsufficientStock
	}
	if code >= 500 {
		return ErrRemoteTemporary
	}
	return fmt.Errorf("unexpected status: %d", code)
}`,
    java:`void checkRemoteStatus(int code) {
    if (code >= 200 && code < 300) {
        return;
    }
    if (code == 409) {
        throw new InsufficientStockException();
    }
    if (code >= 500) {
        throw new RetryableRemoteException(code);
    }
    throw new IllegalStateException("unexpected status: " + code);
}`,
    python:`def check_remote_status(code: int) -> None:
    if 200 <= code < 300:
        return
    if code == 409:
        raise InsufficientStockError()
    if code >= 500:
        raise RetryableRemoteError(code)
    raise RuntimeError(f"unexpected status: {code}")`,
   },
   points:[
    '区分 2xx 成功返回',
    '将 409 等 4xx 业务状态映射为非重试业务错误',
    '将 5xx 状态映射为可重试临时故障错误',
   ],
   explain:'服务间通信切忌把所有非 200 一锅端成 500 重试——业务冲突（如 409 库存不足）重试再多次也只会浪费下游资源。',
  },
 ],
};

export const msGateway:AiLevel={
 id:'ms-gateway',
 title:'API 网关、鉴权透传与请求路由',
 summary:'统一入口路由、网关统一鉴权、X-User-Id/Request-Id 透传与 BFF 聚合',
 lessons:[
  {
   title:'为什么需要 API 网关，而不是让前端直接连 20 个微服务',
   body:'如果没有网关，前端要记住订单、库存、用户、支付 20 个域名端口；每个微服务还要自己重复写一套 JWT 验签、CORS 跨域、限流和打日志逻辑。\nAPI 网关站在所有微服务前面做“统一门卫”：\n一、动态路由分发（/api/orders/* → 订单服务，/api/items/* → 商品服务）；\n二、统一认证鉴权、TLS 卸载、CORS 跨域与基础限流；\n三、注入追踪号 X-Request-Id 并透传解析后的身份，内部服务不用再重复查用户或验 JWT。',
  },
  {
   title:'网关鉴权与身份透传：别让内部服务重复验签',
   body:'标准做法：\n一、客户端携带 Authorization: Bearer <token> 到达网关；\n二、网关校验签名/过期时间后，剥离外部伪造头，注入可信内部请求头 X-User-Id: 42 和 X-Request-Id: req-9f1a；\n三、注意安全：网关入口必须先清空客户端自己偷偷传来的 X-User-Id，防止黑客伪造内部身份头越权！',
  },
  {
   title:'自己动手写：一个微网关路由与鉴权透传中间件',
   body:'按你选的语言补全下面极简网关路由与鉴权拦截器：校验 Token、清空伪造的 X-User-Id 并注入真实用户 ID、按前缀路由到对应后端服务。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 Gateway.Handle：先验证 token 得到 userID（无效返回 401），重写 headers["X-User-Id"] 覆盖客户端伪造值，并按路径前缀转发到对应后端。',
       '在操场运行校验输出。',
      ],
      expect:'200 -> order-svc (X-User-Id=42)\n401 -> unauthorized\n404 -> no route',
     },
     code:`package main

import (
	"fmt"
	"strings"
)

type Req struct {
	Path    string
	Token   string
	Headers map[string]string
}

func routeTarget(path string) string {
	if strings.HasPrefix(path, "/api/orders") {
		return "order-svc"
	}
	if strings.HasPrefix(path, "/api/users") {
		return "user-svc"
	}
	return ""
}

func handleGateway(req Req, tokens map[string]string) (int, string) {
	// TODO 1：无论客户端是否传了 X-User-Id，先删掉或校验 Token；Token 不在 tokens 里返回 401, "unauthorized"
	// TODO 2：写入可信的 req.Headers["X-User-Id"] = uid
	// TODO 3：调用 routeTarget(req.Path)，为空返回 404, "no route"，否则返回 200, target
	return 0, ""
}

func main() {
	tokens := map[string]string{"tok-42": "42"}
	r1 := Req{Path: "/api/orders/1", Token: "tok-42", Headers: map[string]string{"X-User-Id": "999"}}
	c1, m1 := handleGateway(r1, tokens)
	fmt.Printf("%d -> %s (X-User-Id=%s)\\n", c1, m1, r1.Headers["X-User-Id"])
	c2, m2 := handleGateway(Req{Path: "/api/orders/1", Token: "bad", Headers: map[string]string{}}, tokens)
	fmt.Printf("%d -> %s\\n", c2, m2)
	c3, m3 := handleGateway(Req{Path: "/api/unknown", Token: "tok-42", Headers: map[string]string{}}, tokens)
	fmt.Printf("%d -> %s\\n", c3, m3)
}`,
     explain:[
      {at:'package main',to:'return ""',text:'定义请求体与基于路径前缀的服务路由表。'},
      {at:'func handleGateway(',to:'return 0, ""',text:'TODO：完成伪造头清理、Token 鉴权、可信身份透传与路由分发。'},
      {at:'func main() {',to:'fmt.Printf("%d -> %s\\n", c3, m3)',text:'测试合法请求（带客户端伪造 X-User-Id=999）、非法 Token 以及未知路径。'},
     ],
     solution:{
      code:`package main

import (
	"fmt"
	"strings"
)

type Req struct {
	Path    string
	Token   string
	Headers map[string]string
}

func routeTarget(path string) string {
	if strings.HasPrefix(path, "/api/orders") {
		return "order-svc"
	}
	if strings.HasPrefix(path, "/api/users") {
		return "user-svc"
	}
	return ""
}

func handleGateway(req Req, tokens map[string]string) (int, string) {
	delete(req.Headers, "X-User-Id")
	uid, ok := tokens[req.Token]
	if !ok {
		return 401, "unauthorized"
	}
	req.Headers["X-User-Id"] = uid
	target := routeTarget(req.Path)
	if target == "" {
		return 404, "no route"
	}
	return 200, target
}

func main() {
	tokens := map[string]string{"tok-42": "42"}
	r1 := Req{Path: "/api/orders/1", Token: "tok-42", Headers: map[string]string{"X-User-Id": "999"}}
	c1, m1 := handleGateway(r1, tokens)
	fmt.Printf("%d -> %s (X-User-Id=%s)\\n", c1, m1, r1.Headers["X-User-Id"])
	c2, m2 := handleGateway(Req{Path: "/api/orders/1", Token: "bad", Headers: map[string]string{}}, tokens)
	fmt.Printf("%d -> %s\\n", c2, m2)
	c3, m3 := handleGateway(Req{Path: "/api/unknown", Token: "tok-42", Headers: map[string]string{}}, tokens)
	fmt.Printf("%d -> %s\\n", c3, m3)
}`,
      explain:[
       {at:'package main',to:'return ""',text:'引入标准库并定义路由映射。'},
       {at:'func handleGateway(',to:'delete(req.Headers, "X-User-Id")',text:'第一步先抹除客户端自带的 X-User-Id，严防头信息伪造越权。'},
       {at:'uid, ok := tokens[req.Token]',to:'req.Headers["X-User-Id"] = uid',text:'验证 Token 无效返回 401；有效时覆写可信的真实用户 ID。'},
       {at:'target := routeTarget(req.Path)',to:'return 200, target',text:'匹配路径前缀路由到目标下游服务，匹配不到返回 404。'},
       {at:'func main() {',to:'fmt.Printf("%d -> %s\\n", c3, m3)',text:'运行验证伪造头已被覆盖成 42。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 handleGateway：先清空客户端伪造的 X-User-Id，验证 Token 后再写入可信值并按路径前缀路由。',
       '在操场运行校验输出。',
      ],
      expect:'200 -> order-svc (X-User-Id=42)\n401 -> unauthorized\n404 -> no route',
     },
     code:`import java.util.*;

public class Main {
    record Req(String path, String token, Map<String, String> headers) {}

    static String routeTarget(String path) {
        if (path.startsWith("/api/orders")) return "order-svc";
        if (path.startsWith("/api/users")) return "user-svc";
        return null;
    }

    static String handleGateway(Req req, Map<String, String> tokens) {
        // TODO：先移除 X-User-Id 防止伪造，校验 token，写入真实 X-User-Id 并返回 "200 -> svc" / "401 -> unauthorized" / "404 -> no route"
        return "";
    }

    public static void main(String[] args) {
        Map<String, String> tokens = Map.of("tok-42", "42");
        Req r1 = new Req("/api/orders/1", "tok-42", new HashMap<>(Map.of("X-User-Id", "999")));
        System.out.println(handleGateway(r1, tokens) + " (X-User-Id=" + r1.headers().get("X-User-Id") + ")");
        System.out.println(handleGateway(new Req("/api/orders/1", "bad", new HashMap<>()), tokens));
        System.out.println(handleGateway(new Req("/api/unknown", "tok-42", new HashMap<>()), tokens));
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'return null;',text:'定义请求记录及路径前缀路由逻辑。'},
      {at:'static String handleGateway(',to:'return "";',text:'TODO：完成网关统一鉴权、防伪造透传及路由。'},
      {at:'public static void main(String[] args) {',to:'"/api/unknown"',text:'运行验证三种典型请求的网关响应。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    record Req(String path, String token, Map<String, String> headers) {}

    static String routeTarget(String path) {
        if (path.startsWith("/api/orders")) return "order-svc";
        if (path.startsWith("/api/users")) return "user-svc";
        return null;
    }

    static String handleGateway(Req req, Map<String, String> tokens) {
        req.headers().remove("X-User-Id");
        String uid = tokens.get(req.token());
        if (uid == null) return "401 -> unauthorized";
        req.headers().put("X-User-Id", uid);
        String target = routeTarget(req.path());
        if (target == null) return "404 -> no route";
        return "200 -> " + target;
    }

    public static void main(String[] args) {
        Map<String, String> tokens = Map.of("tok-42", "42");
        Req r1 = new Req("/api/orders/1", "tok-42", new HashMap<>(Map.of("X-User-Id", "999")));
        System.out.println(handleGateway(r1, tokens) + " (X-User-Id=" + r1.headers().get("X-User-Id") + ")");
        System.out.println(handleGateway(new Req("/api/orders/1", "bad", new HashMap<>()), tokens));
        System.out.println(handleGateway(new Req("/api/unknown", "tok-42", new HashMap<>()), tokens));
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'return null;',text:'定义请求与路由匹配。'},
       {at:'static String handleGateway(',to:'return "200 -> " + target;',text:'先剥离外部伪造头，校验 Token 失败返回 401，通过后注入真实 uid 并按前缀路由。'},
       {at:'public static void main(String[] args) {',to:'"/api/unknown"',text:'验证伪造的 999 已被替换为真实 ID 42。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 handle_gateway：清除伪造的 X-User-Id 头、验证 token 并按路径路由。',
       '在操场运行校验输出。',
      ],
      expect:'200 -> order-svc (X-User-Id=42)\n401 -> unauthorized\n404 -> no route',
     },
     code:`def route_target(path: str):
    if path.startswith("/api/orders"):
        return "order-svc"
    if path.startswith("/api/users"):
        return "user-svc"
    return None

def handle_gateway(req: dict, tokens: dict):
    # TODO：清空客户端自带的 X-User-Id，验证 req["token"]，注入真实 uid，并按路径匹配返回 (status, target)
    return 0, ""

tokens = {"tok-42": "42"}
r1 = {"path": "/api/orders/1", "token": "tok-42", "headers": {"X-User-Id": "999"}}
c1, m1 = handle_gateway(r1, tokens)
print(f"{c1} -> {m1} (X-User-Id={r1['headers'].get('X-User-Id')})")
print("{} -> {}".format(*handle_gateway({"path": "/api/orders/1", "token": "bad", "headers": {}}, tokens)))
print("{} -> {}".format(*handle_gateway({"path": "/api/unknown", "token": "tok-42", "headers": {}}, tokens)))`,
     explain:[
      {at:'def route_target(path: str):',to:'return None',text:'按前缀路由到不同内部微服务。'},
      {at:'def handle_gateway(req: dict, tokens: dict):',to:'return 0, ""',text:'TODO：实现网关鉴权、头清洗透传和路由转发。'},
      {at:'tokens = {"tok-42": "42"}',to:'"/api/unknown"',text:'运行验证正常转发、未授权拦截和未知路由 404。'},
     ],
     solution:{
      code:`def route_target(path: str):
    if path.startswith("/api/orders"):
        return "order-svc"
    if path.startswith("/api/users"):
        return "user-svc"
    return None

def handle_gateway(req: dict, tokens: dict):
    req["headers"].pop("X-User-Id", None)
    uid = tokens.get(req["token"])
    if not uid:
        return 401, "unauthorized"
    req["headers"]["X-User-Id"] = uid
    target = route_target(req["path"])
    if not target:
        return 404, "no route"
    return 200, target

tokens = {"tok-42": "42"}
r1 = {"path": "/api/orders/1", "token": "tok-42", "headers": {"X-User-Id": "999"}}
c1, m1 = handle_gateway(r1, tokens)
print(f"{c1} -> {m1} (X-User-Id={r1['headers'].get('X-User-Id')})")
print("{} -> {}".format(*handle_gateway({"path": "/api/orders/1", "token": "bad", "headers": {}}, tokens)))
print("{} -> {}".format(*handle_gateway({"path": "/api/unknown", "token": "tok-42", "headers": {}}, tokens)))`,
      explain:[
       {at:'def route_target(path: str):',to:'return None',text:'路径前缀路由规则。'},
       {at:'def handle_gateway(',to:'return 200, target',text:'先清理外部 X-User-Id，校验 Token 写入真实用户 ID，最后路由目标服务。'},
       {at:'tokens = {"tok-42": "42"}',to:'"/api/unknown"',text:'测试输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'ms-gateway-1',
   q:'API 网关把外部 JWT 解析成内部请求头 X-User-Id 传给下游微服务时，最容易忽略的安全漏洞是？',
   options:['未清除客户端伪造的 X-User-Id 头','没有把路径全部转成小写字母','没有使用 WebSocket 长连接转发','网关没有直接连写所有微服务的库'],
   why:['','路径大小写与身份伪造漏洞无关。','网关常规使用 HTTP/gRPC，不强求 WebSocket。','网关本就不应该直连下游业务数据库。'],
   answer:0,
   explain:'网关入口必须无条件先剥离外部请求自带的 X-User-Id 等内部信任头，否则攻击者直接伪造该头即可冒充他人。',
  },
  {
   id:'ms-gateway-2',
   q:'在微服务架构中，API 网关不适合承担下面哪项职责？',
   options:['统一验证 JWT 签名与拦截未登录','根据 URL 路径路由转发到后端服务','在网关编写复杂的跨表订单事务逻辑','做入口级 IP 限流与注入请求追踪号'],
   why:['统一鉴权正是网关的标准职责。','路径路由是网关最基本能力。','','限流和注入 Request-Id 是网关常见的横切能力。'],
   answer:2,
   explain:'网关应保持轻量、专注通用横切逻辑（路由、鉴权、限流、日志），不要把具体业务规则和数据库事务塞进网关。',
  },
  {
   id:'ms-gateway-3',
   type:'multi',
   q:'引入统一 API 网关能为微服务架构带来哪些收益？（多选）',
   options:['对外收敛域名端口隐藏内部拓扑','能够代替数据库执行跨表本地事务','集中处理鉴权、跨域与基础限流','自带全自动代码静态漏洞修复功能'],
   why:['','网关负责入口代理与横切逻辑，无法代替数据库事务。','','网关做运行期防护，不修改源代码修复静态代码漏洞。'],
   answers:[0,2],
   explain:'网关收敛访问入口并下沉通用安全/路由/限流横切能力。',
  },
  {
   id:'ms-gateway-4',
   type:'judge',
   q:'网关如果做了单点部署且没有高可用冗余，它会成为整个后端系统的单点故障瓶颈。',
   answer:true,
   explain:'所有外部流量都经由网关进入，网关自身必须无状态、支持水平多实例部署和负载均衡。',
  },
  {
   id:'ms-gateway-5',
   type:'fill',
   q:'为了方便跨多个微服务串联日志排查问题，网关通常会在请求入口生成一个全局唯一编号放入 ____ 请求头并向后透传。',
   accepted:['X-Request-Id','x-request-id','traceparent'],
   explain:'统一注入请求 ID / Trace ID 是构建全链路日志关联的第一步。',
  },
  {
   id:'ms-gateway-6',
   q:'App 首页需要展示用户信息+订单+推荐商品，若让手机在弱网下发 3 次请求不如让一个聚合层一次返回，这个模式叫？',
   options:['BFF（面向前端的后端）','WAL（预写日志机制）','MVCC（多版本并发控制）','TCC（两阶段预留确认）'],
   why:['','WAL 是数据库写日志技术。','MVCC 是数据库并发控制技术。','TCC 是分布式事务补偿模式。'],
   answer:0,
   explain:'BFF（Backend For Frontend）专门负责面向特定端（App/Web）做轻量接口聚合与字段裁剪。',
  },
  {
   id:'ms-gateway-7',
   type:'judge',
   q:'客户端在请求里自带了 X-User-Id: 1，只要网关在鉴权失败时直接返回 401，鉴权成功时用解析出的真实用户 ID 覆盖它，就能防住身份头伪造。',
   answer:true,
   explain:'只要在网关入口先删除/覆盖该头，且内部服务不直接暴露公网，下游就可以信任透传来的 X-User-Id。',
  },
  {
   id:'ms-gateway-8',
   type:'code',
   q:'请编写网关身份透传中间件逻辑：1) 删除请求头中客户端自带的 X-User-Id；2) 从 Authorization 提取 Bearer Token 校验得到 userID，不合法返回 401；3) 写入可信 X-User-Id 并确保存在 X-Request-Id 后放行。',
   code:`// TODO: 实现网关鉴权清洗与透传逻辑`,
   reference:`func AuthGateway(headers map[string]string, verify func(string) (string, bool)) (int, string) {
	delete(headers, "X-User-Id")
	auth := headers["Authorization"]
	if !strings.HasPrefix(auth, "Bearer ") {
		return 401, "missing token"
	}
	uid, ok := verify(strings.TrimPrefix(auth, "Bearer "))
	if !ok {
		return 401, "invalid token"
	}
	headers["X-User-Id"] = uid
	if headers["X-Request-Id"] == "" {
		headers["X-Request-Id"] = "req-auto"
	}
	return 200, "ok"
}`,
   references:{
    go:`func AuthGateway(headers map[string]string, verify func(string) (string, bool)) (int, string) {
	delete(headers, "X-User-Id")
	auth := headers["Authorization"]
	if !strings.HasPrefix(auth, "Bearer ") {
		return 401, "missing token"
	}
	uid, ok := verify(strings.TrimPrefix(auth, "Bearer "))
	if !ok {
		return 401, "invalid token"
	}
	headers["X-User-Id"] = uid
	if headers["X-Request-Id"] == "" {
		headers["X-Request-Id"] = "req-auto"
	}
	return 200, "ok"
}`,
    java:`int authGateway(Map<String, String> headers, Function<String, String> verify) {
    headers.remove("X-User-Id");
    String auth = headers.getOrDefault("Authorization", "");
    if (!auth.startsWith("Bearer ")) {
        return 401;
    }
    String uid = verify.apply(auth.substring(7));
    if (uid == null) {
        return 401;
    }
    headers.put("X-User-Id", uid);
    headers.putIfAbsent("X-Request-Id", "req-auto");
    return 200;
}`,
    python:`def auth_gateway(headers: dict, verify) -> int:
    headers.pop("X-User-Id", None)
    auth = headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        return 401
    uid = verify(auth[7:])
    if not uid:
        return 401
    headers["X-User-Id"] = uid
    headers.setdefault("X-Request-Id", "req-auto")
    return 200`,
   },
   points:[
    '先移除客户端传入的 X-User-Id 防止身份欺骗',
    '提取并校验 Bearer Token，失败返回 401',
    '校验成功写入真实 X-User-Id 并保证 X-Request-Id 存在',
   ],
   explain:'清洗伪造内部头 + 鉴权成功覆写 + 补齐追踪 ID，是网关认证中间件的标准三步。',
  },
 ],
};
