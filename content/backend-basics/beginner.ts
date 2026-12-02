import type {AiLevel} from '../journey';

export const bbHttpApi:AiLevel={
 id:'bb-http-api',
 title:'HTTP 与 REST 接口设计',
 summary:'状态码、幂等语义、统一响应信封与参数校验实战',
 lessons:[
  {
   title:'后端到底在做什么：一次请求的完整旅程',
   body:'当用户在浏览器或 App 里点击“提交订单”，请求会经过 DNS 解析、负载均衡器 / 网关路由到后端应用进程。\n后端代码做的核心事情可以拆成四步：\n一、接请求与校验：解析路径参数、Query、Header 和 JSON Body，先挡掉非法格式与越权访问；\n二、跑业务逻辑：计算价格、检查状态机（比如未支付才能取消）；\n三、读写存储：把状态持久化进 MySQL，用 Redis 缓存在途热点数据，耗时任务丢进队列；\n四、返回标准响应：给出准确的 HTTP 状态码和统一结构的 JSON。',
  },
  {
   title:'RESTful 路径、Method 语义与常见状态码',
   body:'设计接口时，URL 尽量用名词复数表达“资源”，用 HTTP Method 表达“动作”：\nGET：读取资源（安全且幂等，无请求体）；\nPOST：新建资源或触发非幂等动作（返回 201 Created 或 200）；\nPUT：整体替换更新（幂等）；PATCH：局部更新几个字段；\nDELETE：删除资源（幂等）。\n状态码要分清三类：\n2xx 成功（200 OK、201 Created、204 No Content）；\n4xx 调用方问题（400 参数错、401 未登录、403 无权限、404 不存在、409 状态冲突/并发版本冲突、429 限流）；\n5xx 服务端故障（500 未捕获异常、502/503 上游不可用或过载）。',
   code:`{
  "code": 0,
  "message": "ok",
  "requestId": "req-9f2a1c",
  "data": {
    "items": [
      { "id": 101, "status": "PAID" }
    ],
    "nextCursor": "101"
  }
}`,
   explain:[
    {at:'"code": 0,',to:'"message": "ok",',text:'业务状态码与人类可读提示；HTTP 状态码负责传输层与网关语义，业务错误码方便前端细分处理。'},
    {at:'"requestId": "req-9f2a1c",',text:'链路追踪 ID：用户截图报错时凭它 1 秒定位服务端日志。'},
    {at:'"data": {',to:'"nextCursor": "101"',text:'分页列表建议同时返回游标 nextCursor，避免深翻页 OFFSET 拖垮数据库。'},
   ],
  },
  {
   title:'边界防御：Fail-Fast 参数校验与统一错误结构',
   body:'永远不要信任来自客户端的数据。数量传成 -5、分页 size 传 999999、状态传成未知字符串，如果在进入数据库前不拦截，轻则报错重则产生脏数据或拖垮全表。\n标准防御习惯：\n一、入口统一做长度、范围、枚举与必填校验，不通过直接返回 400 + 具体字段错误；\n二、对内部异常做脱敏：日志里记录完整堆栈与 SQL，返回给前端只给 requestId 和安全提示，绝不把数据库字段名或栈帧暴露给公网。',
  },
  {
   title:'自己动手写：一个 REST 请求路由器与参数校验器',
   body:'按你选的语言补全 handleCreateOrder：1) 方法不是 POST 返回 405；2) 校验 userId > 0 且 1 <= qty <= 100，不合法返回 400；3) 合法请求返回 201 与确认信息。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 validateAndRoute：拦截非 POST、校验 userId 与 qty 范围。',
       '在操场运行检查三种输入下的返回码。',
      ],
      expect:'405 method not allowed\n400 invalid params\n201 created user=7 qty=3',
     },
     code:`package main

import "fmt"

type Req struct {
	Method string
	UserID int
	Qty    int
}

func handleCreateOrder(r Req) (int, string) {
	// TODO 1：若 r.Method != "POST" 返回 405, "method not allowed"
	// TODO 2：若 r.UserID <= 0 || r.Qty < 1 || r.Qty > 100 返回 400, "invalid params"
	// TODO 3：返回 201 及 fmt.Sprintf("created user=%d qty=%d", r.UserID, r.Qty)
	return 0, ""
}

func main() {
	fmt.Println(handleCreateOrder(Req{Method: "GET", UserID: 7, Qty: 3}))
	fmt.Println(handleCreateOrder(Req{Method: "POST", UserID: 7, Qty: 0}))
	fmt.Println(handleCreateOrder(Req{Method: "POST", UserID: 7, Qty: 3}))
}`,
     explain:[
      {at:'package main',to:'Qty    int',text:'定义请求结构体与方法/参数字段。'},
      {at:'func handleCreateOrder(r Req) (int, string) {',to:'return 0, ""',text:'TODO：实现 HTTP Method 检查、边界参数校验与 201 创建返回。'},
      {at:'func main() {',to:'Method: "POST", UserID: 7, Qty: 3}))',text:'分别验证非法方法、越界数量与合法下单响应。'},
     ],
     solution:{
      code:`package main

import "fmt"

type Req struct {
	Method string
	UserID int
	Qty    int
}

func handleCreateOrder(r Req) (int, string) {
	if r.Method != "POST" {
		return 405, "method not allowed"
	}
	if r.UserID <= 0 || r.Qty < 1 || r.Qty > 100 {
		return 400, "invalid params"
	}
	return 201, fmt.Sprintf("created user=%d qty=%d", r.UserID, r.Qty)
}

func main() {
	fmt.Println(handleCreateOrder(Req{Method: "GET", UserID: 7, Qty: 3}))
	fmt.Println(handleCreateOrder(Req{Method: "POST", UserID: 7, Qty: 0}))
	fmt.Println(handleCreateOrder(Req{Method: "POST", UserID: 7, Qty: 3}))
}`,
      explain:[
       {at:'package main',to:'Qty    int',text:'定义最小请求体。'},
       {at:'func handleCreateOrder(',to:'return 405, "method not allowed"',text:'先检查 HTTP Method，非创建动作拒绝并返回 405。'},
       {at:'if r.UserID <= 0',to:'return 400, "invalid params"',text:'入口处限制 ID 为正数且单次购买数量在合理区间内。'},
       {at:'return 201,',to:'}',text:'创建成功返回 201 Created 语义。'},
       {at:'func main() {',to:'Method: "POST", UserID: 7, Qty: 3}))',text:'运行验证三种情况。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 handleCreateOrder 方法完成 Method 与边界参数校验。',
       '在操场运行核对输出结果。',
      ],
      expect:'405 method not allowed\n400 invalid params\n201 created user=7 qty=3',
     },
     code:`public class Main {
    static String handleCreateOrder(String method, int userId, int qty) {
        // TODO 1：非 "POST" 返回 "405 method not allowed"
        // TODO 2：userId <= 0 或 qty < 1 或 qty > 100 返回 "400 invalid params"
        // TODO 3：返回 "201 created user=" + userId + " qty=" + qty
        return "";
    }

    public static void main(String[] args) {
        System.out.println(handleCreateOrder("GET", 7, 3));
        System.out.println(handleCreateOrder("POST", 7, 0));
        System.out.println(handleCreateOrder("POST", 7, 3));
    }
}`,
     explain:[
      {at:'public class Main {',to:'return "";',text:'TODO：实现创建订单接口的入口防御校验。'},
      {at:'public static void main(',to:'handleCreateOrder("POST", 7, 3));',text:'运行验证 405、400、201 状态返回。'},
     ],
     solution:{
      code:`public class Main {
    static String handleCreateOrder(String method, int userId, int qty) {
        if (!"POST".equals(method)) return "405 method not allowed";
        if (userId <= 0 || qty < 1 || qty > 100) return "400 invalid params";
        return "201 created user=" + userId + " qty=" + qty;
    }

    public static void main(String[] args) {
        System.out.println(handleCreateOrder("GET", 7, 3));
        System.out.println(handleCreateOrder("POST", 7, 0));
        System.out.println(handleCreateOrder("POST", 7, 3));
    }
}`,
      explain:[
       {at:'public class Main {',to:'if (!"POST".equals(method))',text:'用常量调 equals 避免 method 为 null 时空指针。'},
       {at:'if (userId <= 0',to:'return "201 created user=" + userId + " qty=" + qty;',text:'拦截非法范围并返回 201 Created。'},
       {at:'public static void main(',to:'handleCreateOrder("POST", 7, 3));',text:'验证输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 handle_create_order：限制 POST 方法与 1..100 数量范围。',
       '在操场运行校验输出。',
      ],
      expect:'(405, \'method not allowed\')\n(400, \'invalid params\')\n(201, \'created user=7 qty=3\')',
     },
     code:`def handle_create_order(method: str, user_id: int, qty: int):
    # TODO：校验 POST、user_id > 0 与 1 <= qty <= 100
    return 0, ""

print(handle_create_order("GET", 7, 3))
print(handle_create_order("POST", 7, 0))
print(handle_create_order("POST", 7, 3))`,
     explain:[
      {at:'def handle_create_order(',to:'return 0, ""',text:'TODO：完成方法与参数边界判断。'},
      {at:'print(handle_create_order("GET", 7, 3))',to:'print(handle_create_order("POST", 7, 3))',text:'验证 405、400、201 三种结果。'},
     ],
     solution:{
      code:`def handle_create_order(method: str, user_id: int, qty: int):
    if method != "POST":
        return 405, "method not allowed"
    if user_id <= 0 or not (1 <= qty <= 100):
        return 400, "invalid params"
    return 201, f"created user={user_id} qty={qty}"

print(handle_create_order("GET", 7, 3))
print(handle_create_order("POST", 7, 0))
print(handle_create_order("POST", 7, 3))`,
      explain:[
       {at:'def handle_create_order(',to:'return 201, f"created user={user_id} qty={qty}"',text:'先阻断错误 HTTP Method，再拦截越界数量并给出 201 Created。'},
       {at:'print(handle_create_order("GET", 7, 3))',to:'print(handle_create_order("POST", 7, 3))',text:'打印三组测试结果。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'bb-http-api-1',
   q:'用户提交订单时缺少必填收货地址字段，服务端应返回哪个 HTTP 状态码最恰当？',
   options:['200 OK','400 Bad Request','404 Not Found','500 Internal Error'],
   why:['请求本身参数校验失败，不应伪装成 200 成功。','','404 表示目标路由或资源不存在，不是必填字段缺失。','500 代表服务端未知故障，不是调用方参数问题。'],
   answer:1,
   explain:'调用方输入参数不合法、缺字段或越界，应统一快速失败并返回 400 Bad Request。',
   interview:'q-7314d29f4c8ca639',
  },
  {
   id:'bb-http-api-2',
   q:'下面哪种 HTTP 方法在标准 REST 语义下按定义“不是幂等的”？',
   options:['GET 读取订单详情','PUT 整体覆盖更新','POST 创建一笔新订单','DELETE 按主键删除'],
   why:['重复 GET 不会改变服务端状态，天然幂等。','PUT 重复覆盖同一份全量内容，结果一致。','','重复 DELETE 同一资源，最终结果都是资源不存在。'],
   answer:2,
   explain:'POST 每次执行都可能新建一条资源，默认非幂等，因此超时重试需要配合幂等键保护。',
  },
  {
   id:'bb-http-api-3',
   type:'multi',
   q:'设计健壮的后端 HTTP 接口时，哪些做法值得长期坚持？（多选）',
   options:['入口集中做字段范围校验','响应附带链路 requestId','线上接口直接返回栈信息','写接口跳过权限归属检查'],
   why:['','','对外暴露内部堆栈和 SQL 会泄露表结构并引发安全风险。','跳过权限归属校验会直接导致越权修改他人数据。'],
   answers:[0,1],
   explain:'参数 Fail-Fast 校验和返回 requestId 便于排障是基础工程习惯；异常细节只写服务端日志，且写操作必须校验归属。',
  },
  {
   id:'bb-http-api-4',
   type:'judge',
   q:'为了让前端处理方便，后端无论参数错误还是数据库崩溃都返回 HTTP 200 和 success:true。',
   answer:false,
   explain:'错误响应需要清晰的 status 或明确错误码，滥用 200 会让监控、网关重试和缓存失效策略全部失灵。',
  },
  {
   id:'bb-http-api-5',
   type:'fill',
   q:'当用户携带已过期的登录凭证请求接口时，最贴切的 HTTP 状态码是 ____；登录成功但无权操作别人数据时应返回 403。',
   accepted:['401','401 Unauthorized'],
   explain:'401 表示未认证/凭证失效，403 表示已认证但没有权限（Authorization 失败）。',
  },
  {
   id:'bb-http-api-6',
   q:'并发修改同一笔订单时，另一个请求已经抢先支付完成了，此时当前状态冲突最合适返回？',
   options:['409 Conflict','302 Found','204 No Content','418 Teapot'],
   why:['','302 用于临时重定向跳转。','204 表示请求已成功执行且无返回体。','418 是历史彩蛋状态码，不用于业务并发冲突。'],
   answer:0,
   explain:'409 Conflict 精准表达资源当前状态或版本号与本次操作发生冲突。',
  },
  {
   id:'bb-http-api-7',
   type:'short',
   q:'为什么接口异常时不能把数据库报错原封不动返回给公网用户？日常应该怎么做？',
   reference:'直接返回数据库报错会暴露表名、列名、SQL 语句与中间件版本，帮助攻击者做注入或漏洞探测。工程上应把详细错误与堆栈写入服务端日志并打上 requestId，对外仅返回脱敏错误提示和 requestId。',
   points:['防止泄露表结构与堆栈信息','降低被针对性攻击的风险','日志记录完整上下文','响应仅透传 requestId 与脱敏文案'],
   explain:'内紧外松：内部日志尽量详尽，外部响应保持最小必要安全信息。',
  },
  {
   id:'bb-http-api-8',
   type:'code',
   q:'请编写参数校验函数：接收分页参数 page 与 pageSize，要求 page >= 1 且 1 <= pageSize <= 100；非法返回错误，合法则返回 SQL OFFSET 值 (page - 1) * pageSize。',
   code:`// TODO: 校验分页参数并计算 offset`,
   reference:`func CalcOffset(page, pageSize int) (int, bool) {
	if page < 1 || pageSize < 1 || pageSize > 100 {
		return 0, false
	}
	return (page - 1) * pageSize, true
}`,
   references:{
    go:`func CalcOffset(page, pageSize int) (int, bool) {
	if page < 1 || pageSize < 1 || pageSize > 100 {
		return 0, false
	}
	return (page - 1) * pageSize, true
}`,
    java:`int calcOffset(int page, int pageSize) {
    if (page < 1 || pageSize < 1 || pageSize > 100) {
        throw new IllegalArgumentException("invalid page");
    }
    return (page - 1) * pageSize;
}`,
    python:`def calc_offset(page: int, page_size: int) -> int:
    if page < 1 or not (1 <= page_size <= 100):
        raise ValueError("invalid page")
    return (page - 1) * page_size`,
   },
   points:['校验 page >= 1','限制 pageSize 在 1 到 100 之间防止拖库','正确计算 (page - 1) * pageSize'],
   explain:'分页边界和单页上限是防止恶意传入 pageSize=10000000 拖垮数据库的关键防线。',
  },
 ],
};

export const bbAuthSession:AiLevel={
 id:'bb-auth-session',
 title:'身份认证与权限控制（Session / JWT / RBAC）',
 summary:'分清认证与鉴权，掌握 JWT 签名校验、刷新与越权防御',
 lessons:[
  {
   title:'Authentication vs Authorization：别混淆“你是谁”和“你能干嘛”',
   body:'每次用户发请求，后端都要回答两个完全不同的问题：\n一、认证（Authentication，简称 AuthN）：你是谁？对应登录态 Cookie Session、Bearer JWT 或 API Token，失败返回 401；\n二、鉴权（Authorization，简称 AuthZ）：你能不能做这件事？包括角色权限（RBAC，比如 admin 才能删课程）和资源归属（水平权限，比如普通用户只能改自己的订单，不能把 URL 里的 order_id 改成别人的就改掉），失败返回 403。',
  },
  {
   title:'Session + Cookie vs 无状态 JWT：工程里怎么选',
   body:'Session 方案：登录成功后服务端在 Redis 存一份 sid -> {userId, role}，通过 Set-Cookie（HttpOnly + Secure + SameSite=Lax）下发给浏览器。优点是随时可踢人下线、改角色即时生效；\nJWT 方案：把 userId 和 exp 过期时间编码成 Payload，再用服务端密钥做 HMAC-SHA256 签名。优点是服务端无需查库就能验签，但缺点是一旦签发在过期前难以立即吊销。\n真实系统常用折中做法：\n短有效期 Access Token（15 分钟）+ 可在 Redis 吊销的 Refresh Token（7 天），或在敏感接口/踢人时加一层 Redis 黑名单或 tokenVersion。',
   code:`// HMAC 签名 Token 思路（简化结构）
payload = base64url({"uid": 42, "role": "user", "exp": 1796300000})
sig     = hmacSha256(secret, payload)
token   = payload + "." + sig`,
   explain:[
    {at:'payload = base64url(',text:'注意 Payload 只是 Base64 编码而非加密，任何人都能解码看到内容，绝不能放密码或私钥。'},
    {at:'sig     = hmacSha256(secret, payload)',text:'安全性来自服务端密钥参与的签名：只要 payload 被篡改 1 个字节，验签立即失败。'},
    {at:'token   = payload + "." + sig',text:'验签时必须先校验签名，再检查 exp 是否大于当前时间。'},
   ],
  },
  {
   title:'最致命的两类越权漏洞：IDOR 与前端传 userId',
   body:'一、前端传 userId 越权：切忌在订单接口里直接信 req.body.userId。必须只从已验签的 Session / JWT 上下文里取 currentUser.id；\n二、水平越权（IDOR）：用户 A 登录后访问 GET /api/orders/1002（属于用户 B）。即使接口校验了“已登录”，如果 SQL 只写 WHERE id = 1002 而没带上 AND user_id = ?，就发生了数据泄露。\n口诀：所有读、改、删私有资源的语句，条件里必须同时绑定当前登录 user_id（或校验 admin 权限）。',
  },
  {
   title:'自己动手写：一个签名 Token 校验 + 资源归属鉴权器',
   body:'按你选的语言补全 verifyAndAuthorize：1) 用恒定签名规则验证 token 是否被篡改；2) 判断 token 是否过期（now > exp 返回 401）；3) 判断当前用户是否是订单主人或 role=="admin"（否则返回 403）。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 signPayload 与 verifyAndAuthorize 的签名校验、过期判断与水平越权检查。',
       '在操场运行校验合法用户、普通用户越权访问他人订单、以及伪造签名三种结果。',
      ],
      expect:'owner access -> 200 ok\nother user -> 403 forbidden\ntampered -> 401 unauthorized',
     },
     code:`package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"strings"
)

const secret = "dev-secret-key"

func sign(payload string) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(payload))
	return hex.EncodeToString(mac.Sum(nil))
}

func checkAccess(token string, orderOwner string) int {
	parts := strings.Split(token, ".")
	if len(parts) != 2 {
		return 401
	}
	// TODO 1：用 hmac.Equal 比对 []byte(sign(parts[0])) 与 []byte(parts[1])，不一致返回 401
	// TODO 2：若 parts[0] != orderOwner 且 parts[0] != "admin" 返回 403，否则返回 200
	return 0
}

func main() {
	tok := "u42." + sign("u42")
	fmt.Println("owner access ->", checkAccess(tok, "u42"))
	fmt.Println("other user ->", checkAccess(tok, "u99"))
	fmt.Println("tampered ->", checkAccess("u99."+sign("u42"), "u99"))
	_ = hmac.Equal
}`,
     explain:[
      {at:'package main',to:'return hex.EncodeToString(mac.Sum(nil))',text:'用标准库 HMAC-SHA256 对用户身份生成防篡改签名。'},
      {at:'func checkAccess(',to:'return 0',text:'TODO：先常数时间比对签名（防未认证/伪造），再校验资源归属（防水平越权）。'},
      {at:'func main() {',to:'_ = hmac.Equal',text:'分别测试本人访问、越权访问他人订单与篡改用户名。'},
     ],
     solution:{
      code:`package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"strings"
)

const secret = "dev-secret-key"

func sign(payload string) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(payload))
	return hex.EncodeToString(mac.Sum(nil))
}

func checkAccess(token string, orderOwner string) int {
	parts := strings.Split(token, ".")
	if len(parts) != 2 {
		return 401
	}
	expected := sign(parts[0])
	if !hmac.Equal([]byte(expected), []byte(parts[1])) {
		return 401
	}
	if parts[0] != orderOwner && parts[0] != "admin" {
		return 403
	}
	return 200
}

func main() {
	tok := "u42." + sign("u42")
	fmt.Println("owner access ->", checkAccess(tok, "u42"))
	fmt.Println("other user ->", checkAccess(tok, "u99"))
	fmt.Println("tampered ->", checkAccess("u99."+sign("u42"), "u99"))
}`,
      explain:[
       {at:'package main',to:'return hex.EncodeToString(mac.Sum(nil))',text:'生成不可伪造的 HMAC-SHA256 摘要签名。'},
       {at:'func checkAccess(',to:'expected := sign(parts[0])',text:'先拆出 payload 与签名并检查格式完整。'},
       {at:'if !hmac.Equal',to:'return 200',text:'用 hmac.Equal 防时序侧信道；验签通过后核对订单归属或管理员角色，拦截 IDOR 越权。'},
       {at:'func main() {',to:'sign("u42"), "u99"))',text:'运行验证 200、403、401。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 checkAccess：使用 MessageDigest.isEqual 比对 HMAC 签名并检查资源归属。',
       '在操场运行校验输出。',
      ],
      expect:'owner access -> 200\nother user -> 403\ntampered -> 401',
     },
     code:`import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;

public class Main {
    static String sign(String payload) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec("dev-secret-key".getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
    }

    static int checkAccess(String token, String orderOwner) throws Exception {
        String[] parts = token.split("\\.");
        if (parts.length != 2) return 401;
        // TODO 1：使用 MessageDigest.isEqual 校验 sign(parts[0]) 与 parts[1]，不相等返回 401
        // TODO 2：若 parts[0] 既不是 orderOwner 也不是 "admin"，返回 403，否则返回 200
        return 0;
    }

    public static void main(String[] args) throws Exception {
        String tok = "u42." + sign("u42");
        System.out.println("owner access -> " + checkAccess(tok, "u42"));
        System.out.println("other user -> " + checkAccess(tok, "u99"));
        System.out.println("tampered -> " + checkAccess("u99." + sign("u42"), "u99"));
        MessageDigest.isEqual(new byte[]{1}, new byte[]{1});
    }
}`,
     explain:[
      {at:'import javax.crypto.Mac;',to:'return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));',text:'构造 HmacSHA256 签名函数。'},
      {at:'static int checkAccess(',to:'return 0;',text:'TODO：先比对摘要签名返回 401，再校验归属权返回 403/200。'},
      {at:'public static void main(',to:'new byte[]{1});',text:'验证三种场景状态码。'},
     ],
     solution:{
      code:`import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;

public class Main {
    static String sign(String payload) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec("dev-secret-key".getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
    }

    static int checkAccess(String token, String orderOwner) throws Exception {
        String[] parts = token.split("\\.");
        if (parts.length != 2) return 401;
        byte[] expected = sign(parts[0]).getBytes(StandardCharsets.UTF_8);
        byte[] actual = parts[1].getBytes(StandardCharsets.UTF_8);
        if (!MessageDigest.isEqual(expected, actual)) return 401;
        if (!parts[0].equals(orderOwner) && !"admin".equals(parts[0])) return 403;
        return 200;
    }

    public static void main(String[] args) throws Exception {
        String tok = "u42." + sign("u42");
        System.out.println("owner access -> " + checkAccess(tok, "u42"));
        System.out.println("other user -> " + checkAccess(tok, "u99"));
        System.out.println("tampered -> " + checkAccess("u99." + sign("u42"), "u99"));
    }
}`,
      explain:[
       {at:'import javax.crypto.Mac;',to:'return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));',text:'引入标准加密包计算 HMAC。'},
       {at:'static int checkAccess(',to:'if (!MessageDigest.isEqual(expected, actual)) return 401;',text:'使用常数时间比对签名，防篡改。'},
       {at:'if (!parts[0].equals(orderOwner)',to:'return 200;',text:'核对用户身份是否为资源所有者或管理员。'},
       {at:'public static void main(',to:'checkAccess("u99." + sign("u42"), "u99"));',text:'验证输出 200、403、401。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 check_access：使用 hmac.compare_digest 验证签名并核对 order_owner。',
       '在操场运行校验输出。',
      ],
      expect:'owner access -> 200\nother user -> 403\ntampered -> 401',
     },
     code:`import hashlib, hmac

SECRET = b"dev-secret-key"

def sign(payload: str) -> str:
    return hmac.new(SECRET, payload.encode(), hashlib.sha256).hexdigest()

def check_access(token: str, order_owner: str) -> int:
    # TODO：拆分 payload 与 sig，用 hmac.compare_digest 校验，再校验归属返回 200 / 403 / 401
    return 0

tok = "u42." + sign("u42")
print("owner access ->", check_access(tok, "u42"))
print("other user ->", check_access(tok, "u99"))
print("tampered ->", check_access("u99." + sign("u42"), "u99"))`,
     explain:[
      {at:'import hashlib, hmac',to:'return hmac.new(SECRET, payload.encode(), hashlib.sha256).hexdigest()',text:'计算 HMAC-SHA256 签名。'},
      {at:'def check_access(',to:'return 0',text:'TODO：实现验签与权限校验。'},
      {at:'tok = "u42." + sign("u42")',to:'check_access("u99." + sign("u42"), "u99"))',text:'测试合法、越权与伪造情况。'},
     ],
     solution:{
      code:`import hashlib, hmac

SECRET = b"dev-secret-key"

def sign(payload: str) -> str:
    return hmac.new(SECRET, payload.encode(), hashlib.sha256).hexdigest()

def check_access(token: str, order_owner: str) -> int:
    if "." not in token:
        return 401
    payload, sig = token.split(".", 1)
    if not hmac.compare_digest(sign(payload), sig):
        return 401
    if payload != order_owner and payload != "admin":
        return 403
    return 200

tok = "u42." + sign("u42")
print("owner access ->", check_access(tok, "u42"))
print("other user ->", check_access(tok, "u99"))
print("tampered ->", check_access("u99." + sign("u42"), "u99"))`,
      explain:[
       {at:'import hashlib, hmac',to:'return hmac.new(SECRET, payload.encode(), hashlib.sha256).hexdigest()',text:'标准库 HMAC 工具。'},
       {at:'def check_access(',to:'payload, sig = token.split(".", 1)',text:'检查格式并拆出载荷与签名部分。'},
       {at:'if not hmac.compare_digest(sign(payload), sig):',to:'return 200',text:'用 compare_digest 安全验签并校对归属关系，拦截伪造与越权。'},
       {at:'tok = "u42." + sign("u42")',to:'check_access("u99." + sign("u42"), "u99"))',text:'验证三种场景状态码。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'bb-auth-session-1',
   q:'用户 A 已正常登录，但尝试通过把 URL 参数改成订单号 1002 读取用户 B 的收货地址，这种漏洞属于？',
   options:['SQL 注入漏洞','水平越权漏洞','跨站脚本攻击','服务端请求伪造'],
   why:['SQL 注入是拼接恶意 SQL 语法。','','XSS 是在页面中执行恶意 JS 脚本。','SSRF 是诱导服务端访问内网目标地址。'],
   answer:1,
   explain:'同一权限等级的用户访问了不属于自己的他人数据，称为水平越权（IDOR），必须在服务端按登录态 user_id 校验归属。',
  },
  {
   id:'bb-auth-session-2',
   q:'下面关于 JWT（JSON Web Token）的说法，哪一项最准确？',
   options:['Payload 部分默认加密所以别人看不到','服务端不用密钥也能验证令牌签名','签发后未过期前不查库较难主动吊销','用户改密后旧令牌会自带通知立即失效'],
   why:['Payload 只是 Base64Url 编码，任何人都能解码查看。','服务端必须用同一密钥或对应公钥验证签名。','','纯无状态 JWT 本身不会感知改密，需结合版本号或黑名单吊销。'],
   answer:2,
   explain:'纯无状态 JWT 难以在有效期内主动吊销，工程上通常设短过期时间 + Refresh Token 或在改密/踢人时加版本黑名单。',
  },
  {
   id:'bb-auth-session-3',
   type:'multi',
   q:'登录 Cookie 为了兼顾安全防护，推荐加上哪些属性？（多选）',
   options:['HttpOnly 防止前端脚本偷读','Secure 限制在 HTTPS 传输','SameSite=Lax 缓解跨站伪造','把明文用户密码直接存进 Cookie'],
   why:['','','','Cookie 只放随机 Session ID 或签名令牌，绝不存明文密码。'],
   answers:[0,1,2],
   explain:'HttpOnly 防 XSS 窃取、Secure 防明文窃听、SameSite 缓解 CSRF；敏感凭据不放明文密码。',
  },
  {
   id:'bb-auth-session-4',
   type:'judge',
   q:'如果接口只供自己写的 App 调用，只要在请求 JSON 里传一个 userId 字段就不用验证 Token 了。',
   answer:false,
   explain:'任何客户端发出的请求参数都可以被抓包篡改；真实身份只能从服务端校验通过的 Session 或签名令牌里读取。',
  },
  {
   id:'bb-auth-session-5',
   type:'fill',
   q:'在密码存储方面，即使用户设置了同一口令，也应该给每个用户单独生成随机 ____ 再做慢哈希（如 bcrypt/Argon2），防止彩虹表批量撞库。',
   accepted:['盐','salt','盐值'],
   explain:'加随机盐（Salt）后，即使两个用户密码相同，落库后的哈希值也完全不同。',
  },
  {
   id:'bb-auth-session-6',
   q:'用户忘记密码并重设后，为了让旧设备上还有效的 JWT 马上作废，最常用的轻量机制是？',
   options:['等到旧令牌到期自然淘汰自动作废','维护 tokenVersion 校验','重启全部后端微服务和边缘网关进程','清理客户端浏览器内全部图片和样式缓存'],
   why:['敏感安全事件后等到旧令牌自然过期会留出长期风险窗口。','','重启无状态服务并不会让签名好的 JWT 失效。','图片缓存与身份认证凭据无关。'],
   answer:1,
   explain:'用户改密或注销全部设备时把 tokenVersion 加 1（可缓存进 Redis），比对不一致即拒绝旧 JWT。',
  },
  {
   id:'bb-auth-session-7',
   type:'short',
   q:'简述 Session 模式与 JWT 模式在“主动踢人下线”和“水平扩展”上的核心权衡。',
   reference:'Session 把状态放在 Redis 等共享存储里，任何时候删除一条记录就能立刻让指定用户下线或实时生效新权限，但每次请求都要访问一次存储；JWT 把用户状态签名后带在客户端，服务端水平扩展时可以本地验签不查库，但单靠令牌自身在过期前很难立刻主动吊销。',
   points:['Session 状态集中在共享存储，可随时吊销','Session 每次请求需查共享存储','JWT 可无状态本地验签易水平扩展','JWT 过期前主动吊销需额外机制'],
   explain:'选型没有银弹：后台系统常用 Session 或短效 JWT+黑名单，开放多微服务常配合网关验签。',
  },
  {
   id:'bb-auth-session-8',
   type:'code',
   q:'请编写水平越权校验函数：传入认证上下文 userID、role 与订单所属者 ownerID，只有当 userID == ownerID 或 role == "admin" 时允许放行返回 true，其余（含空 userID）返回 false。',
   code:`// TODO: 校验访问权限`,
   reference:`func CanAccessOrder(userID, role, ownerID string) bool {
	if userID == "" {
		return false
	}
	return userID == ownerID || role == "admin"
}`,
   references:{
    go:`func CanAccessOrder(userID, role, ownerID string) bool {
	if userID == "" {
		return false
	}
	return userID == ownerID || role == "admin"
}`,
    java:`boolean canAccessOrder(String userId, String role, String ownerId) {
    if (userId == null || userId.isEmpty()) return false;
    return userId.equals(ownerId) || "admin".equals(role);
}`,
    python:`def can_access_order(user_id: str, role: str, owner_id: str) -> bool:
    if not user_id:
        return False
    return user_id == owner_id or role == "admin"`,
   },
   points:['拒绝未登录空 userID','校验 userID == ownerID 归属匹配','支持 admin 角色管理员越级管理'],
   explain:'哪怕是管理员放行也必须明确先判断认证态非空，不能让空字符串在异常数据下误匹配。',
  },
 ],
};
