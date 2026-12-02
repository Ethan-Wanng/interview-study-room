import type {AiLevel} from '../journey';

export const bbSecurity:AiLevel={
 id:'bb-security',
 title:'Web 安全攻防与防重放加固',
 summary:'防 SQL 注入 / XSS / CSRF / SSRF、安全头部与签名防重放',
 lessons:[
  {
   title:'四大常见服务端安全陷阱与一招克星',
   body:'任何对外暴露的接口上线前都得过一次安全关，最常中招的是这四个：\n一、SQL 注入：字符串拼接 SQL。克星：全链路参数化预处理语句（Prepared Statement ? / $1 占位符）；\n二、XSS 跨站脚本：把用户昵称或评论当 HTML 直接拼进页面执行。克星：输出自动转义、富文本用白名单清洗并配置 Cookie HttpOnly；\n三、CSRF 跨站请求伪造：黑客页面利用受害者浏览器自动携带 Cookie 发转账 POST。克星：Cookie 加 SameSite=Lax + 校验自定义请求头/CSRF Token；\n四、SSRF 服务端请求伪造：用户传图片抓取 URL=http://169.254.169.254/... 诱导服务端打内网元数据。克星：只允许 http/https、解析 IP 拦截私有内网/回环网段并逐跳检查重定向。',
  },
  {
   title:'对外 API 防刷防重放：Timestamp + Nonce + HMAC',
   body:'如果一个支付回调或发券接口被人截包，对方只要原封不动重发 100 次，就会连发 100 张券。\n工程级防重放三件套：\n一、Timestamp 时间窗口：请求自带时间戳，服务端检查 |now - ts| <= 300s，过期旧包直接拒绝；\n二、Nonce 一次性随机串：利用 Redis SET nonce 1 EX 300 NX 记录已使用过的请求号，存在即判重放拦截；\n三、Signature HMAC 签名：把 Method + Path + Timestamp + Nonce + Body 一并签名，防黑客篡改任何参数。',
   code:`// 完整防重放签名校验流程：
// 1. 校验 |now - ts| <= 300 秒
// 2. 校验 signature == hmac(secret, ts + ":" + nonce + ":" + body)
// 3. Redis SETNX("nonce:" + nonce, 1, EX=300) 成功才放行`,
   explain:[
    {at:'// 1. 校验',text:'先用时间窗收口过期请求，这样 Nonce 记录最多只保存 5 分钟就会自动过期，不爆内存。'},
    {at:'// 2. 校验',text:'确保攻击者改了时间戳或 Body 也过不了签名。'},
    {at:'// 3. Redis',text:'在时间窗口内阻止同一个合法包被原样回放两次。'},
   ],
  },
  {
   title:'自己动手写：一个时间戳 + Nonce 防重放验签守卫',
   body:'按你选的语言补全 ReplayGuard.Verify：1) 超出 ±300s 时间窗口拒绝；2) 校验固定规则签名；3) 检查并记录已使用过的 nonce 防二次重放。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 Verify：依次完成时间窗检查、签名核对和 nonce 排重记录。',
       '在操场运行校验正常请求、二次重放与超时旧包的结果。',
      ],
      expect:'first -> 200 ok\nreplay -> 409 replayed\nexpired -> 401 expired',
     },
     code:`package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
)

type Guard struct {
	secret string
	seen   map[string]int64
}

func (g *Guard) Sign(ts int64, nonce, body string) string {
	m := hmac.New(sha256.New, []byte(g.secret))
	m.Write([]byte(fmt.Sprintf("%d:%s:%s", ts, nonce, body)))
	return hex.EncodeToString(m.Sum(nil))
}

func (g *Guard) Verify(now, ts int64, nonce, body, sig string) (int, string) {
	// TODO 1：若 now-ts > 300 || ts-now > 300 返回 401, "expired"
	// TODO 2：验证 hmac.Equal 签名，不通过返回 401, "bad sig"
	// TODO 3：检查 g.seen[nonce] 是否已存在，存在返回 409, "replayed"；否则写入并返回 200, "ok"
	_ = hmac.Equal
	return 0, ""
}

func main() {
	g := &Guard{secret: "s1", seen: make(map[string]int64)}
	sig := g.Sign(1000, "n1", "pay=10")
	fmt.Println("first ->", g.Verify(1020, 1000, "n1", "pay=10", sig))
	fmt.Println("replay ->", g.Verify(1025, 1000, "n1", "pay=10", sig))
	fmt.Println("expired ->", g.Verify(1500, 1000, "n2", "pay=10", sig))
}`,
     explain:[
      {at:'package main',to:'return hex.EncodeToString(m.Sum(nil))',text:'构造对时间戳、Nonce 和报文体的联合签名。'},
      {at:'func (g *Guard) Verify(',to:'return 0, ""',text:'TODO：实现时间窗截断、签名比对与 Nonce 一次性校验。'},
      {at:'func main() {',to:'fmt.Println("expired ->", g.Verify(1500, 1000, "n2", "pay=10", sig))',text:'运行验证首次放行、重放拦截与超时拦截。'},
     ],
     solution:{
      code:`package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
)

type Guard struct {
	secret string
	seen   map[string]int64
}

func (g *Guard) Sign(ts int64, nonce, body string) string {
	m := hmac.New(sha256.New, []byte(g.secret))
	m.Write([]byte(fmt.Sprintf("%d:%s:%s", ts, nonce, body)))
	return hex.EncodeToString(m.Sum(nil))
}

func (g *Guard) Verify(now, ts int64, nonce, body, sig string) (int, string) {
	if now-ts > 300 || ts-now > 300 {
		return 401, "expired"
	}
	if !hmac.Equal([]byte(g.Sign(ts, nonce, body)), []byte(sig)) {
		return 401, "bad sig"
	}
	if _, used := g.seen[nonce]; used {
		return 409, "replayed"
	}
	g.seen[nonce] = ts
	return 200, "ok"
}

func main() {
	g := &Guard{secret: "s1", seen: make(map[string]int64)}
	sig := g.Sign(1000, "n1", "pay=10")
	fmt.Println("first ->", g.Verify(1020, 1000, "n1", "pay=10", sig))
	fmt.Println("replay ->", g.Verify(1025, 1000, "n1", "pay=10", sig))
	fmt.Println("expired ->", g.Verify(1500, 1000, "n2", "pay=10", sig))
}`,
      explain:[
       {at:'package main',to:'return hex.EncodeToString(m.Sum(nil))',text:'定义签名守卫与签名规则。'},
       {at:'func (g *Guard) Verify(',to:'return 401, "expired"',text:'超出 ±300 秒时间窗立即拒绝，界定 Nonce 存储有效期。'},
       {at:'if !hmac.Equal',to:'return 200, "ok"',text:'验签通过后检查 Nonce 是否已用，首次请求记入并放行。'},
       {at:'func main() {',to:'fmt.Println("expired ->", g.Verify(1500, 1000, "n2", "pay=10", sig))',text:'运行验证结果。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 verify 方法的窗口、签名和 Nonce 去重校验。',
       '在操场运行校验输出。',
      ],
      expect:'first -> 200 ok\nreplay -> 409 replayed\nexpired -> 401 expired',
     },
     code:`import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;

public class Main {
    static final Map<String, Long> seen = new HashMap<>();

    static String sign(long ts, String nonce, String body) throws Exception {
        Mac m = Mac.getInstance("HmacSHA256");
        m.init(new SecretKeySpec("s1".getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return Base64.getUrlEncoder().withoutPadding().encodeToString(m.doFinal((ts + ":" + nonce + ":" + body).getBytes(StandardCharsets.UTF_8)));
    }

    static String verify(long now, long ts, String nonce, String body, String sig) throws Exception {
        // TODO：依次检查时间窗口 ±300、MessageDigest.isEqual 签名、seen.putIfAbsent 防重放
        MessageDigest.isEqual(new byte[]{1}, new byte[]{1});
        return "";
    }

    public static void main(String[] args) throws Exception {
        String sig = sign(1000, "n1", "pay=10");
        System.out.println("first -> " + verify(1020, 1000, "n1", "pay=10", sig));
        System.out.println("replay -> " + verify(1025, 1000, "n1", "pay=10", sig));
        System.out.println("expired -> " + verify(1500, 1000, "n2", "pay=10", sig));
    }
}`,
     explain:[
      {at:'import javax.crypto.Mac;',to:'return Base64.getUrlEncoder().withoutPadding().encodeToString(m.doFinal((ts + ":" + nonce + ":" + body).getBytes(StandardCharsets.UTF_8)));',text:'构造 HmacSHA256 签名逻辑。'},
      {at:'static String verify(',to:'return "";',text:'TODO：完成时间窗、签名比对和 Nonce 排重。'},
      {at:'public static void main(',to:'verify(1500, 1000, "n2", "pay=10", sig));',text:'测试验证输出。'},
     ],
     solution:{
      code:`import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;

public class Main {
    static final Map<String, Long> seen = new HashMap<>();

    static String sign(long ts, String nonce, String body) throws Exception {
        Mac m = Mac.getInstance("HmacSHA256");
        m.init(new SecretKeySpec("s1".getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return Base64.getUrlEncoder().withoutPadding().encodeToString(m.doFinal((ts + ":" + nonce + ":" + body).getBytes(StandardCharsets.UTF_8)));
    }

    static String verify(long now, long ts, String nonce, String body, String sig) throws Exception {
        if (Math.abs(now - ts) > 300) return "401 expired";
        if (!MessageDigest.isEqual(sign(ts, nonce, body).getBytes(StandardCharsets.UTF_8), sig.getBytes(StandardCharsets.UTF_8))) return "401 bad sig";
        if (seen.putIfAbsent(nonce, ts) != null) return "409 replayed";
        return "200 ok";
    }

    public static void main(String[] args) throws Exception {
        String sig = sign(1000, "n1", "pay=10");
        System.out.println("first -> " + verify(1020, 1000, "n1", "pay=10", sig));
        System.out.println("replay -> " + verify(1025, 1000, "n1", "pay=10", sig));
        System.out.println("expired -> " + verify(1500, 1000, "n2", "pay=10", sig));
    }
}`,
      explain:[
       {at:'import javax.crypto.Mac;',to:'return Base64.getUrlEncoder().withoutPadding().encodeToString(m.doFinal((ts + ":" + nonce + ":" + body).getBytes(StandardCharsets.UTF_8)));',text:'生成安全签名摘要。'},
       {at:'static String verify(',to:'return "200 ok";',text:'用 Math.abs 检查时间窗、常数时间验签并通过 putIfAbsent 原子去重 Nonce。'},
       {at:'public static void main(',to:'verify(1500, 1000, "n2", "pay=10", sig));',text:'运行验证三条用例。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 verify：实现 ±300s 窗口校验、compare_digest 与 nonce 排重。',
       '在操场运行校验输出。',
      ],
      expect:'first -> (200, \'ok\')\nreplay -> (409, \'replayed\')\nexpired -> (401, \'expired\')',
     },
     code:`import hashlib, hmac

seen = set()

def sign(ts: int, nonce: str, body: str) -> str:
    return hmac.new(b"s1", f"{ts}:{nonce}:{body}".encode(), hashlib.sha256).hexdigest()

def verify(now: int, ts: int, nonce: str, body: str, sig: str):
    # TODO：检查时间窗口、验签及 seen 防重放
    return 0, ""

s = sign(1000, "n1", "pay=10")
print("first ->", verify(1020, 1000, "n1", "pay=10", s))
print("replay ->", verify(1025, 1000, "n1", "pay=10", s))
print("expired ->", verify(1500, 1000, "n2", "pay=10", s))`,
     explain:[
      {at:'import hashlib, hmac',to:'return hmac.new(b"s1", f"{ts}:{nonce}:{body}".encode(), hashlib.sha256).hexdigest()',text:'签名函数。'},
      {at:'def verify(',to:'return 0, ""',text:'TODO：实现防重放三步骤校验。'},
      {at:'s = sign(',to:'print("expired ->", verify(1500, 1000, "n2", "pay=10", s))',text:'运行测试。'},
     ],
     solution:{
      code:`import hashlib, hmac

seen = set()

def sign(ts: int, nonce: str, body: str) -> str:
    return hmac.new(b"s1", f"{ts}:{nonce}:{body}".encode(), hashlib.sha256).hexdigest()

def verify(now: int, ts: int, nonce: str, body: str, sig: str):
    if abs(now - ts) > 300:
        return 401, "expired"
    if not hmac.compare_digest(sign(ts, nonce, body), sig):
        return 401, "bad sig"
    if nonce in seen:
        return 409, "replayed"
    seen.add(nonce)
    return 200, "ok"

s = sign(1000, "n1", "pay=10")
print("first ->", verify(1020, 1000, "n1", "pay=10", s))
print("replay ->", verify(1025, 1000, "n1", "pay=10", s))
print("expired ->", verify(1500, 1000, "n2", "pay=10", s))`,
      explain:[
       {at:'import hashlib, hmac',to:'return hmac.new(b"s1", f"{ts}:{nonce}:{body}".encode(), hashlib.sha256).hexdigest()',text:'计算请求签名。'},
       {at:'def verify(',to:'return 200, "ok"',text:'按时间窗→验签→Nonce 查重顺序拦截。'},
       {at:'s = sign(',to:'print("expired ->", verify(1500, 1000, "n2", "pay=10", s))',text:'验证输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'bb-security-1',
   q:'用户上传个人头像时可填一个“远程 URL 由后端代下载”，如果未校验解析出的目标 IP 就请求，最容易引发？',
   options:['跨站脚本 XSS','服务端请求伪造 SSRF','磁盘块碎片化','SQL 主键自增跳号'],
   why:['XSS 是在用户浏览器执行恶意 JS 脚本。','','磁盘碎片与远程 URL 抓取无关。','自增跳号属于正常数据库事务行为。'],
   answer:1,
   explain:'攻击者会把 URL 指向 127.0.0.1 或 169.254.169.254 探测内网服务与云元数据，这就是 SSRF 漏洞。',
  },
  {
   id:'bb-security-2',
   q:'彻底根治 SQL 注入漏洞的最根本工程办法是？',
   options:['过滤用户输入里出现的单引号','全部改用参数化预编译占位符','在前端隐藏表结构与输入框','把数据库用户名改成随机串'],
   why:['纯黑名单字符过滤很容易被编码、注释绕过。','','前端隐藏不限制攻击者直接抓包调接口。','换数据库用户名完全挡不住参数拼接改变查询条件。'],
   answer:1,
   explain:'参数化占位符让数据库把 SQL 语法树与用户参数严格分开解析，输入内容不会变成 SQL 指令。',
  },
  {
   id:'bb-security-3',
   type:'multi',
   q:'做接口防重放设计时，Timestamp 与 Nonce 缺一不可的原因是？（多选）',
   options:['光有时间窗会被同秒内反复重放','光有 Nonce 需永久保存消耗内存','时间窗让 Nonce 按固定 TTL 淘汰','二者合用可在有效期内一次放行'],
   why:['','','',''],
   answers:[0,1,2,3],
   explain:'时间窗口界定合法期并让 Redis 的 Nonce 记录到期自动过期；Nonce 则负责把时间窗内的合法请求限制为一次性有效。',
  },
  {
   id:'bb-security-4',
   type:'judge',
   q:'只要首次请求的 URL 不在内网网段，服务端后续收到 302 重定向跳转时不需要再复查新目标的 IP 地址。',
   answer:false,
   explain:'攻击者常用公网域名先返回 200 绕过首跳检查，随后用 HTTP 302 重定向到 127.0.0.1，必须禁用或逐跳校验重定向目标。',
  },
  {
   id:'bb-security-5',
   type:'fill',
   q:'针对第三方页面偷偷利用受害者登录 Cookie 发起敏感操作的跨站请求伪造攻击简称为 ____。',
   accepted:['CSRF','csrf'],
   explain:'CSRF 防护常用 Cookie SameSite、Origin 校验或一次性 CSRF Token。',
  },
  {
   id:'bb-security-6',
   q:'比对服务端计算出来的 HMAC 签名和客户端传来的签名时，安全库强调使用“常数时间比对”函数是为了防止？',
   options:['内存地址越界访问','计时侧信道猜解签名','浏览器缓存签名过期','数据库连接数耗尽'],
   why:['签名比对长度一致不会内存越界。','','比对耗时不影响浏览器本地缓存。','比对发生在内存里，不占用数据库连接池。'],
   answer:1,
   explain:'普通字符串 `==` 碰到第一个不等字节就返回，攻击者能借微弱耗时差异逐字节猜解合法签名。',
  },
  {
   id:'bb-security-7',
   type:'short',
   q:'如果给你一个允许用户传外链并自动抓取摘要的服务端接口，列出三条核心 SSRF 防护措施。',
   reference:'第一，协议白名单仅允许 http 和 https（禁止 file/gopher/dict 等）；第二，在连接发起前解析 DNS，拒绝私有网段（10.0.0.0/8、172.16.0.0/12、192.168.0.0/16）、回环（127.0.0.0/8）和云元数据 IP（169.254.169.254）；第三，关闭自动跳转或对每次 301/302 重定向逐跳重复校验目标。',
   points:['限制仅允许 http/https 协议','解析 IP 拦截私有内网/回环/元数据地址','禁用或逐跳校验 302 重定向','配置出站超时与响应体积上限'],
   explain:'DNS 重绑定和重定向跳转是最容易绕过简单域名检查的两大盲区。',
  },
  {
   id:'bb-security-8',
   type:'code',
   q:'请编写 IPv4 私网拦截函数 isPrivateIPv4：传入标准 IPv4 字符串 a.b.c.d，识别并拦截 127.0.0.0/8（回环）、10.0.0.0/8、172.16.0.0/12、192.168.0.0/16 与 169.254.0.0/16（元数据网段），命中返回 true。',
   code:`// TODO: 拦截私有与云元数据 IPv4 网段`,
   reference:`func IsBlockedIPv4(ip string) bool {
	var a, b, c, d int
	if n, _ := fmt.Sscanf(ip, "%d.%d.%d.%d", &a, &b, &c, &d); n != 4 {
		return true
	}
	if a == 127 || a == 10 || a == 0 {
		return true
	}
	if a == 172 && b >= 16 && b <= 31 {
		return true
	}
	if (a == 192 && b == 168) || (a == 169 && b == 254) {
		return true
	}
	return false
}`,
   references:{
    go:`func IsBlockedIPv4(ip string) bool {
	var a, b, c, d int
	if n, _ := fmt.Sscanf(ip, "%d.%d.%d.%d", &a, &b, &c, &d); n != 4 {
		return true
	}
	if a == 127 || a == 10 || a == 0 {
		return true
	}
	if a == 172 && b >= 16 && b <= 31 {
		return true
	}
	if (a == 192 && b == 168) || (a == 169 && b == 254) {
		return true
	}
	return false
}`,
    java:`boolean isBlockedIPv4(String ip) {
    String[] p = ip.split("\\\\.");
    if (p.length != 4) return true;
    int a = Integer.parseInt(p[0]), b = Integer.parseInt(p[1]);
    if (a == 127 || a == 10 || a == 0) return true;
    if (a == 172 && b >= 16 && b <= 31) return true;
    return (a == 192 && b == 168) || (a == 169 && b == 254);
}`,
    python:`def is_blocked_ipv4(ip: str) -> bool:
    parts = ip.split(".")
    if len(parts) != 4:
        return True
    a, b = int(parts[0]), int(parts[1])
    if a in (0, 10, 127):
        return True
    if a == 172 and 16 <= b <= 31:
        return True
    return (a == 192 and b == 168) or (a == 169 and b == 254)`,
   },
   points:['拦截 127.0.0.0/8 与 10.0.0.0/8','拦截 172.16.0.0/12 (172.16~31.*)','拦截 192.168.0.0/16 与 169.254.0.0/16'],
   explain:'生产环境直接用标准库 netip.Addr / ipaddress 模块解析后检查 IsPrivate() / IsLoopback() / IsLinkLocalUnicast()，连同 IPv6 ::1 一起防住。',
  },
 ],
};

export const bbTestingCi:AiLevel={
 id:'bb-testing-ci',
 title:'工程质量保障：单测、压测指标与灰度发布',
 summary:'表驱动测试、看懂 P95/P99 长尾延迟与金丝雀发布的工程闭环',
 lessons:[
  {
   title:'单元测试：表驱动测试 + Fake 替身覆盖边界条件',
   body:'写完功能只在浏览器点两下“正常路径”，上线遇上空指针或负数立刻翻车。\n高效写单测的两个技巧：\n一、表驱动测试（Table-Driven Test）：把多组 {输入, 期望输出, 期望错误} 放进测试表里循环执行，覆盖空输入、0、边界最大值和非法状态，加一条新 case 只需多写一行；\n二、对外部时间（Clock）、随机号和数据库接口用可控 Fake 替代，让测试 100% 确定且无网络抖动。',
  },
  {
   title:'上线前压测别只看“平均耗时”：理解 QPS、P95 与 P99',
   body:'假设 100 个请求里有 95 个花了 10ms，另外 5 个因为慢 SQL 或 GC 卡了 1000ms：\n平均值 ≈ 59ms，看起来很正常；但 P99 = 1000ms，意味着每 100 个用户就有 1 个人卡死 1 秒！\n核心性能维度：\nQPS（每秒请求数）：衡量并发吞吐能力；\nP95 / P99 分位数延迟：把耗时排序后第 95%/99% 位置的值，专门用来抓“长尾毛刺”。',
   code:`// P99 近似计算：把升序排序后的样本下标定位到 ceil(0.99 * N) - 1`,
   explain:[
    {at:'// P99 近似计算',text:'先对耗时样本从小到大排序，再按 0.99 分位取索引，不要拿算术平均替代分位延迟。'},
   ],
  },
  {
   title:'灰度发布（Canary）与回滚底线',
   body:'切忌把新版本一口气全量推给 100% 用户。\n标准发版节奏：\n一、先发 1% ~ 5% 流量进入新版本（Canary 金丝雀实例）；\n二、盯着 5xx 错误率、P99 延迟与关键业务指标（下单成功率）观察 10 分钟；\n三、一旦异常，先“一键回滚版本恢复流量”，再去分析原因，而不是在线上摸黑打补丁。',
  },
  {
   title:'自己动手写：一个表驱动用例执行器 + P95 耗时统计器',
   body:'按你选的语言补全 CalcP95 与 RunTableTests：对毫秒耗时样本切片排序计算 P95 延迟（空切片返回 0），并运行表驱动断言统计通过数。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 CalcP95（升序排序并取下标 (95*n+99)/100 - 1，边界保底）与 RunTests。',
       '在操场运行校验 P95 结果与表驱动用例统计。',
      ],
      expect:'p95=900ms, avg=158ms\ntests passed: 3/3',
     },
     code:`package main

import (
	"fmt"
	"sort"
)

func CalcP95(latencies []int) int {
	if len(latencies) == 0 {
		return 0
	}
	// TODO 1：复制并 sort.Ints 排序，按 95 分位下标 idx = (95*len(s)+99)/100 - 1 返回对应耗时
	_ = sort.Ints
	return 0
}

type TestCase struct {
	in, want int
}

func RunTests(fn func(int) int, cases []TestCase) int {
	// TODO 2：遍历 cases，统计 fn(tc.in) == tc.want 的通过用例数并返回
	return 0
}

func main() {
	samples := []int{10, 12, 11, 15, 20, 18, 14, 13, 16, 11, 12, 14, 15, 19, 17, 13, 12, 11, 900, 1200}
	sum := 0
	for _, x := range samples {
		sum += x
	}
	fmt.Printf("p95=%dms, avg=%dms\\n", CalcP95(samples), sum/len(samples))
	passed := RunTests(func(x int) int { return x * 2 }, []TestCase{{0, 0}, {-3, -6}, {10, 20}})
	fmt.Printf("tests passed: %d/3\\n", passed)
}`,
     explain:[
      {at:'package main',to:'func CalcP95(',text:'引入 sort 进行分布排序。'},
      {at:'if len(latencies) == 0 {',to:'type TestCase struct {',text:'TODO 1：先拷贝样本防修改原切片，排序后取 P95 位置。'},
      {at:'in, want int',to:'passed)',text:'TODO 2：表驱动测试执行器循环比对预期结果，对比 20 个请求里 2 个慢请求下的 avg 与 p95。'},
     ],
     solution:{
      code:`package main

import (
	"fmt"
	"sort"
)

func CalcP95(latencies []int) int {
	if len(latencies) == 0 {
		return 0
	}
	s := append([]int(nil), latencies...)
	sort.Ints(s)
	idx := (95*len(s)+99)/100 - 1
	if idx < 0 {
		idx = 0
	}
	if idx >= len(s) {
		idx = len(s) - 1
	}
	return s[idx]
}

type TestCase struct {
	in, want int
}

func RunTests(fn func(int) int, cases []TestCase) int {
	passed := 0
	for _, tc := range cases {
		if fn(tc.in) == tc.want {
			passed++
		}
	}
	return passed
}

func main() {
	samples := []int{10, 12, 11, 15, 20, 18, 14, 13, 16, 11, 12, 14, 15, 19, 17, 13, 12, 11, 900, 1200}
	sum := 0
	for _, x := range samples {
		sum += x
	}
	fmt.Printf("p95=%dms, avg=%dms\\n", CalcP95(samples), sum/len(samples))
	passed := RunTests(func(x int) int { return x * 2 }, []TestCase{{0, 0}, {-3, -6}, {10, 20}})
	fmt.Printf("tests passed: %d/3\\n", passed)
}`,
      explain:[
       {at:'package main',to:'s := append([]int(nil), latencies...)',text:'复制样本后升序排列。'},
       {at:'sort.Ints(s)',to:'return s[idx]',text:'按 95 百分位向上取整定位长尾延迟样本。'},
       {at:'type TestCase struct',to:'return passed',text:'批量执行表格中全部用例，统计通过数量。'},
       {at:'func main() {',to:'passed)',text:'运行看出平均才 158ms 时 P95 已经高达 900ms。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 calcP95 计算 95 分位毫秒延迟，并跑通表驱动测试。',
       '在操场运行校验输出。',
      ],
      expect:'p95=900ms\ntests passed: 3/3',
     },
     code:`import java.util.*;

public class Main {
    static int calcP95(int[] samples) {
        if (samples.length == 0) return 0;
        // TODO：拷贝并排序，按 idx = (int) Math.ceil(0.95 * n) - 1 返回
        Arrays.toString(samples);
        return 0;
    }

    public static void main(String[] args) {
        int[] samples = {10,12,11,15,20,18,14,13,16,11,12,14,15,19,17,13,12,11,900,1200};
        System.out.println("p95=" + calcP95(samples) + "ms");
        int[][] cases = {{0,0},{-3,-6},{10,20}};
        int ok = 0;
        for (int[] c : cases) if (c[0] * 2 == c[1]) ok++;
        System.out.println("tests passed: " + ok + "/3");
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'    }',text:'TODO：排序样本切片并取 P95 分位下标。'},
      {at:'public static void main(',to:'System.out.println("tests passed: " + ok + "/3");',text:'验证长尾监控与表驱动测试用例。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static int calcP95(int[] samples) {
        if (samples.length == 0) return 0;
        int[] s = samples.clone();
        Arrays.sort(s);
        int idx = Math.max(0, Math.min(s.length - 1, (int) Math.ceil(0.95 * s.length) - 1));
        return s[idx];
    }

    public static void main(String[] args) {
        int[] samples = {10,12,11,15,20,18,14,13,16,11,12,14,15,19,17,13,12,11,900,1200};
        System.out.println("p95=" + calcP95(samples) + "ms");
        int[][] cases = {{0,0},{-3,-6},{10,20}};
        int ok = 0;
        for (int[] c : cases) if (c[0] * 2 == c[1]) ok++;
        System.out.println("tests passed: " + ok + "/3");
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'return s[idx];',text:'拷贝排序样本后精确定位 95 分位索引。'},
       {at:'public static void main(',to:'System.out.println("tests passed: " + ok + "/3");',text:'打印结果。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 calc_p95 并在表驱动循环里验证通过数。',
       '在操场运行校验输出。',
      ],
      expect:'p95=900ms avg=158.0ms\ntests passed: 3/3',
     },
     code:`import math

def calc_p95(samples: list[int]) -> int:
    # TODO：空返回 0，否则 sorted 后取 ceil(0.95*n)-1 位
    math.ceil(0.95)
    return 0

samples = [10,12,11,15,20,18,14,13,16,11,12,14,15,19,17,13,12,11,900,1200]
print(f"p95={calc_p95(samples)}ms avg={sum(samples)/len(samples):.1f}ms")
cases = [(0, 0), (-3, -6), (10, 20)]
passed = sum(1 for inp, want in cases if inp * 2 == want)
print(f"tests passed: {passed}/3")`,
     explain:[
      {at:'import math',to:'return 0',text:'TODO：完成 P95 计算函数。'},
      {at:'samples = [10,12',to:'print(f"tests passed: {passed}/3")',text:'运行比对 P95 与均值差异及表驱动用例数。'},
     ],
     solution:{
      code:`import math

def calc_p95(samples: list[int]) -> int:
    if not samples:
        return 0
    s = sorted(samples)
    idx = min(len(s) - 1, max(0, math.ceil(0.95 * len(s)) - 1))
    return s[idx]

samples = [10,12,11,15,20,18,14,13,16,11,12,14,15,19,17,13,12,11,900,1200]
print(f"p95={calc_p95(samples)}ms avg={sum(samples)/len(samples):.1f}ms")
cases = [(0, 0), (-3, -6), (10, 20)]
passed = sum(1 for inp, want in cases if inp * 2 == want)
print(f"tests passed: {passed}/3")`,
      explain:[
       {at:'import math',to:'return s[idx]',text:'排序并做上下界钳位计算 P95 耗时。'},
       {at:'samples = [10,12',to:'print(f"tests passed: {passed}/3")',text:'运行输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'bb-testing-ci-1',
   q:'接口平均耗时只有 40ms，但 P99 高达 1800ms，这直接说明线上正遭遇什么问题？',
   options:['所有请求整体都很缓慢','少数长尾请求存在严重阻塞','客户端显卡渲染太慢了','代码注释行太多需要删掉'],
   why:['大多数请求仅 40ms 左右说明正常路径很快。','','后端 P99 统计服务端自身处理延迟，与浏览器显卡无关。','注释量不影响运行时接口耗时。'],
   answer:1,
   explain:'均值容易掩盖慢查询、GC 停顿或锁竞争造成的长尾请求，P95/P99 是定位体验隐患的雷达。',
  },
  {
   id:'bb-testing-ci-2',
   q:'在持续集成测试里推崇“表驱动测试”（Table-Driven Test），主要好处在于？',
   options:['能跳过编译步骤直接部署','用数组列举用例易补充边界','能把测试时间拖得越长越好','让函数不再需要任何入参'],
   why:['表驱动测试依然正常编译执行。','','写测试希望反馈越快越好，不是拖慢运行。','函数入参依然由测试用例表格输入进去。'],
   answer:1,
   explain:'将输入、预期输出和边界情况排成一张表循环执行，逻辑不重复、扩展测试数据成本极低。',
  },
  {
   id:'bb-testing-ci-3',
   type:'multi',
   q:'做生产环境灰度发布（Canary Release）时，推荐包含哪些工程步骤？（多选）',
   options:['先切小比例流量给新实例','监控错误率与 P99 指标变化','准备好一键快速回滚预案','发现报错继续推全量观察'],
   why:['','','','观察到异常指标应该立即停止扩容甚至回滚止损，绝不能继续推全量。'],
   answers:[0,1,2],
   explain:'小流量试跑、观测指标异常和快速止损回滚是灰度发布的核心三要素。',
  },
  {
   id:'bb-testing-ci-4',
   type:'judge',
   q:'只要平均响应时间（Avg Latency）在 50ms 以内，就代表系统在高压下没有任何性能隐患。',
   answer:false,
   explain:'平均值很容易被少量超时 3000ms 的请求拉平而看不出异常，线上告警应该盯紧 P95/P99 与错误率。',
  },
  {
   id:'bb-testing-ci-5',
   type:'fill',
   q:'只把新版本推给 1% 到 5% 的少量实例先行试跑验证，确认健康后再逐步扩流量的发布策略常被称为 ____ 发布（Canary）。',
   accepted:['金丝雀','灰度','canary','Canary'],
   explain:'金丝雀/灰度发布能把潜在新 Bug 的影响面死死锁在极小范围内。',
  },
  {
   id:'bb-testing-ci-6',
   q:'在线上发现一个新版本刚发布后 500 错误率从 0% 飙升到 8%，第一步止损动作应当是？',
   options:['立刻在线改代码重编发布','先执行回滚切回上一稳定版','登录生产库手动删最近数据','关闭所有监控报警让界面干净'],
   why:['现场调试定位编译太慢，每一秒都在持续影响真实用户。','','删库或人工改数据极易引入次生灾难。','掩盖监控报警只会让事故越拖越久。'],
   answer:1,
   explain:'线上止损第一原则：先回滚恢复服务可用性，保留好现场日志与堆栈后再在测试环境从容排错。',
  },
  {
   id:'bb-testing-ci-7',
   type:'short',
   q:'在自动化单元测试里，什么情况下应该用内存 Fake 替身，什么情况下还是得用真实容器跑集成测试？',
   reference:'测试纯业务分支、价格计算、状态机流转时应注入内存 Fake 替身，跑得极快（毫秒级）可覆盖大量边界条件；而验证 SQL 索引命中、事务隔离、锁冲突与 Redis Lua 脚本语义时，必须用 Docker 真实数据库跑集成测试，Fake 无法模拟引擎细节。',
   points:['业务分支单测用内存 Fake 实现毫秒反馈','数据库语法/事务/锁/Lua 用真实容器测','两者分工组成测试金字塔'],
   explain:'单元测试保速度与广度，容器集成测试保存储真实语义。',
  },
  {
   id:'bb-testing-ci-8',
   type:'code',
   q:'请编写灰度发布熔断决策函数 ShouldRollback：给定错误率 errRate（0~1）、P99 耗时 p99Ms 与阈值 maxErrRate、maxP99Ms，只要任一指标超限即返回 true（需回滚）。',
   code:`// TODO: 判断灰度阶段是否需要回滚`,
   reference:`func ShouldRollback(errRate, maxErrRate float64, p99Ms, maxP99Ms int) bool {
	return errRate > maxErrRate || p99Ms > maxP99Ms
}`,
   references:{
    go:`func ShouldRollback(errRate, maxErrRate float64, p99Ms, maxP99Ms int) bool {
	return errRate > maxErrRate || p99Ms > maxP99Ms
}`,
    java:`boolean shouldRollback(double errRate, double maxErrRate, int p99Ms, int maxP99Ms) {
    return errRate > maxErrRate || p99Ms > maxP99Ms;
}`,
    python:`def should_rollback(err_rate: float, max_err_rate: float, p99_ms: int, max_p99_ms: int) -> bool:
    return err_rate > max_err_rate or p99_ms > max_p99_ms`,
   },
   points:['检查错误率是否超过阈值','检查 P99 长尾延迟是否超过阈值','任一异常立即触发止损回滚'],
   explain:'把回滚判定写进 CI/CD 发布门禁后，半夜发布也能自动及时止损。',
  },
 ],
};
