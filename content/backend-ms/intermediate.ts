import type {AiLevel} from '../journey';

// 微服务、云原生与系统设计 · 进阶（第 4–6 关）：超时与重试 → 限流实战 → 熔断、降级与隔离。
export const msTimeoutRetry:AiLevel={
 id:'ms-timeout-retry',
 title:'超时控制、Deadline 透传与幂等重试',
 summary:'全链路超时预算传播、幂等键防重复、指数退避加抖动与防重试风暴',
 lessons:[
  {
   title:'为什么一次远程调用不设超时，会把整条链路拖垮',
   body:'本地函数调用要么成功要么抛异常；网络调用还有第三种结局：对方卡死不回包！\n如果服务 A 调服务 B 没设超时，B 卡住后 A 的工作线程或 goroutine 就一直干等，新请求源源不断进来，A 的连接池和内存很快耗尽，进而把调用 A 的网关也拖垮——这就是微服务“雪崩”。\n所以每次远程调用都必须按正常 P99 延迟设合理超时（比如正常 80ms，超时设 300ms，别随手写 30 秒）。',
  },
  {
   title:'全链路 Deadline 透传：别在每一层各自重算 1 秒',
   body:'假设用户请求进网关总预算 1000ms：网关 → 订单（花了 400ms）→ 库存（花了 450ms）→ 支付。\n如果订单调库存、库存调支付各自都硬写“超时 1000ms”，用户早就等不及关页面了，后面支付还在白白扣款！\n正确做法是传递绝对截止时间（Deadline）：入口定好 deadline = now + 1000ms，每经过一跳只剩 remaining = deadline - now，到了支付时只剩 150ms，一旦超时整条链路同步快速放弃。',
  },
  {
   title:'重试四原则：只重幂等、退避抖动、预算控制、单层重试',
   body:'网络抖一下重发能提升成功率，但乱重试会直接打垮过载的下游：\n一、只重试幂等操作：GET 查询或带 Idempotency-Key（幂等键）的 POST 才可重试，否则重试扣款会扣两次钱；\n二、指数退避 + 随机抖动（Exponential Backoff + Jitter）：100ms → 200ms → 400ms 再乘随机数，防止成千上万客户端同一毫秒齐刷刷重试（惊群效应）；\n三、设置重试预算（比如重试请求不超过正常流量 10%）；\n四、只在一层重试：网关、SDK、Service Mesh 三层同时配“重试 3 次”，一次故障流量会被放大 3×3×3=27 倍！',
  },
  {
   title:'自己动手写：Deadline 感知的指数退避重试器',
   body:'按你选的语言补全 retryWithDeadline：每次失败等待 baseMs * 2^attempt，但绝不能超过剩余 Deadline 截止时间，且遇到非幂等或 4xx 业务错立即停止不重试。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 nextWaitMs 与 retryWithDeadline 中的截止时间判断和重试循环。',
       '在操场运行校验输出。',
      ],
      expect:'succeeded at attempt 3, total wait=300ms',
     },
     code:`package main

import "fmt"

type CallErr struct {
	Retryable bool
	Msg       string
}

func retryWithDeadline(deadlineMs int64, nowMs *int64, baseWait int64, maxAttempts int, fn func(attempt int) *CallErr) string {
	for i := 1; i <= maxAttempts; i++ {
		err := fn(i)
		if err == nil {
			return fmt.Sprintf("ok at attempt %d", i)
		}
		if !err.Retryable || i == maxAttempts {
			return "fail: " + err.Msg
		}
		// TODO：计算退避时间 wait = baseWait << (i - 1)；若 *nowMs + wait >= deadlineMs 则立即返回 "fail: deadline exceeded"，否则推进 *nowMs += wait
	}
	return "fail"
}

func main() {
	now := int64(0)
	res := retryWithDeadline(1000, &now, 100, 4, func(a int) *CallErr {
		if a < 3 {
			return &CallErr{Retryable: true, Msg: "503"}
		}
		return nil
	})
	fmt.Println(res, "elapsed:", now)
}`,
     explain:[
      {at:'package main',to:'Msg       string',text:'定义带可重试标志的错误结构。'},
      {at:'func retryWithDeadline(',to:'// TODO：计算退避时间',text:'在循环里执行调用，成功直接返回，不可重试错误立即停止。'},
      {at:'return "fail"',to:'fmt.Println(res, "elapsed:", now)',text:'补全指数退避并检查是否超出总 Deadline 预算。'},
     ],
     solution:{
      code:`package main

import "fmt"

type CallErr struct {
	Retryable bool
	Msg       string
}

func retryWithDeadline(deadlineMs int64, nowMs *int64, baseWait int64, maxAttempts int, fn func(attempt int) *CallErr) string {
	for i := 1; i <= maxAttempts; i++ {
		err := fn(i)
		if err == nil {
			return fmt.Sprintf("ok at attempt %d", i)
		}
		if !err.Retryable || i == maxAttempts {
			return "fail: " + err.Msg
		}
		wait := baseWait << (i - 1)
		if *nowMs+wait >= deadlineMs {
			return "fail: deadline exceeded"
		}
		*nowMs += wait
	}
	return "fail"
}

func main() {
	now := int64(0)
	res := retryWithDeadline(1000, &now, 100, 4, func(a int) *CallErr {
		if a < 3 {
			return &CallErr{Retryable: true, Msg: "503"}
		}
		return nil
	})
	fmt.Println(res, "elapsed:", now)
}`,
      explain:[
       {at:'package main',to:'Msg       string',text:'定义带可重试标签的调用错误。'},
       {at:'func retryWithDeadline(',to:'return "fail: " + err.Msg',text:'拦截成功与不可重试错误（如 400/409），避免无意义重复调用。'},
       {at:'wait := baseWait << (i - 1)',to:'return "fail"',text:'指数退避 100→200→400ms；在等待前先检查是否超过全局 Deadline。'},
       {at:'func main() {',to:'fmt.Println(res, "elapsed:", now)',text:'运行验证第 3 次尝试成功，累计等待 100+200=300ms。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 retryWithDeadline 中的指数退避时间计算和 Deadline 剩余时间校验。',
       '在操场运行校验输出。',
      ],
      expect:'ok at attempt 3 elapsed=300',
     },
     code:`import java.util.function.IntFunction;

public class Main {
    record Res(boolean ok, boolean retryable, String msg) {}

    static String retryWithDeadline(long deadlineMs, long[] now, long baseWait, int maxAttempts, IntFunction<Res> fn) {
        for (int i = 1; i <= maxAttempts; i++) {
            Res r = fn.apply(i);
            if (r.ok()) return "ok at attempt " + i;
            if (!r.retryable() || i == maxAttempts) return "fail: " + r.msg();
            // TODO：计算 wait = baseWait << (i - 1)；若 now[0] + wait >= deadlineMs 返回 "fail: deadline exceeded"，否则 now[0] += wait
        }
        return "fail";
    }

    public static void main(String[] args) {
        long[] now = {0};
        String out = retryWithDeadline(1000, now, 100, 4, a -> a < 3 ? new Res(false, true, "503") : new Res(true, false, ""));
        System.out.println(out + " elapsed=" + now[0]);
    }
}`,
     explain:[
      {at:'import java.util.function.IntFunction;',to:'record Res(boolean ok, boolean retryable, String msg) {}',text:'定义调用返回记录。'},
      {at:'static String retryWithDeadline(',to:'return "fail";',text:'TODO：实现 Deadline 约束下的指数退避等待控制。'},
      {at:'public static void main(String[] args) {',to:'System.out.println(out + " elapsed=" + now[0]);',text:'运行验证第 3 次成功与累计耗时 300ms。'},
     ],
     solution:{
      code:`import java.util.function.IntFunction;

public class Main {
    record Res(boolean ok, boolean retryable, String msg) {}

    static String retryWithDeadline(long deadlineMs, long[] now, long baseWait, int maxAttempts, IntFunction<Res> fn) {
        for (int i = 1; i <= maxAttempts; i++) {
            Res r = fn.apply(i);
            if (r.ok()) return "ok at attempt " + i;
            if (!r.retryable() || i == maxAttempts) return "fail: " + r.msg();
            long wait = baseWait << (i - 1);
            if (now[0] + wait >= deadlineMs) return "fail: deadline exceeded";
            now[0] += wait;
        }
        return "fail";
    }

    public static void main(String[] args) {
        long[] now = {0};
        String out = retryWithDeadline(1000, now, 100, 4, a -> a < 3 ? new Res(false, true, "503") : new Res(true, false, ""));
        System.out.println(out + " elapsed=" + now[0]);
    }
}`,
      explain:[
       {at:'import java.util.function.IntFunction;',to:'record Res(boolean ok, boolean retryable, String msg) {}',text:'定义调用结果结构。'},
       {at:'static String retryWithDeadline(',to:'return "fail";',text:'不可重试错误直接中止；可重试时计算指数退避时间并确保不超过总截止时间。'},
       {at:'public static void main(String[] args) {',to:'System.out.println(out + " elapsed=" + now[0]);',text:'验证输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 retry_with_deadline 中的退避等待时间计算与超时截止校验。',
       '在操场运行校验输出。',
      ],
      expect:'ok at attempt 3 elapsed= 300',
     },
     code:`def retry_with_deadline(deadline_ms: int, clock: list, base_wait: int, max_attempts: int, fn) -> str:
    for i in range(1, max_attempts + 1):
        ok, retryable, msg = fn(i)
        if ok:
            return f"ok at attempt {i}"
        if not retryable or i == max_attempts:
            return f"fail: {msg}"
        # TODO：计算 wait = base_wait << (i - 1)，若 clock[0] + wait >= deadline_ms 返回 "fail: deadline exceeded"，否则推进 clock[0] += wait
    return "fail"

clock = [0]
res = retry_with_deadline(1000, clock, 100, 4, lambda a: (False, True, "503") if a < 3 else (True, False, ""))
print(res, "elapsed=", clock[0])`,
     explain:[
      {at:'def retry_with_deadline(',to:'return f"fail: {msg}"',text:'循环尝试，成功或不可重试时立刻返回。'},
      {at:'# TODO：计算 wait',to:'print(res, "elapsed=", clock[0])',text:'TODO：实现带总截止时间约束的指数退避逻辑。'},
     ],
     solution:{
      code:`def retry_with_deadline(deadline_ms: int, clock: list, base_wait: int, max_attempts: int, fn) -> str:
    for i in range(1, max_attempts + 1):
        ok, retryable, msg = fn(i)
        if ok:
            return f"ok at attempt {i}"
        if not retryable or i == max_attempts:
            return f"fail: {msg}"
        wait = base_wait << (i - 1)
        if clock[0] + wait >= deadline_ms:
            return "fail: deadline exceeded"
        clock[0] += wait
    return "fail"

clock = [0]
res = retry_with_deadline(1000, clock, 100, 4, lambda a: (False, True, "503") if a < 3 else (True, False, ""))
print(res, "elapsed=", clock[0])`,
      explain:[
       {at:'def retry_with_deadline(',to:'return f"fail: {msg}"',text:'成功或遇到非幂等/4xx 错误立即返回不重发。'},
       {at:'wait = base_wait << (i - 1)',to:'return "fail"',text:'计算指数退避并在超截止时间时快速失败，避免无谓阻塞。'},
       {at:'clock = [0]',to:'print(res, "elapsed=", clock[0])',text:'运行校验总耗时 300ms 成功。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'ms-timeout-retry-1',
   q:'用户请求进入网关总超时预算为 1 秒，依次调订单、库存、支付 3 个服务。合理的超时传递方式是？',
   options:['三层服务各自固定配置 1 秒','逐跳传递剩余的截止时间预算','全部设置 60 秒防止误伤正常请求','只在最内层支付服务上配置超时'],
   why:['三层各自 1 秒叠加起来会变 3 秒，用户早已断开而下游仍在空耗。','','过长超时会让卡死的连接占满线程池引发雪崩。','如果订单或库存先卡死，支付的超时根本不起作用。'],
   answer:1,
   explain:'全链路共享一个绝对 Deadline，每经过一跳扣减已消耗时间，保证整条链按时退出。',
   interview:'q-b47c07d071d43bf2',
  },
  {
   id:'ms-timeout-retry-2',
   q:'如果网关、订单 SDK、Service Mesh 三层各自独立配了“失败重试 3 次”，下游出现一次故障时请求会被放大多少倍？',
   options:['放大为 3 倍','放大为 9 倍','放大为 27 倍','不会发生放大'],
   why:['只有单层重试 3 次时才是 3 倍（含首次共 4 次）。','两层叠乘才是 3×3=9 倍。','','三层各重 3 次相乘会把故障流量指数级放大。'],
   answer:2,
   explain:'多层叠加重试是典型重试风暴诱因：3 × 3 × 3 = 27 倍，会把原本能恢复的下游直接打死。',
  },
  {
   id:'ms-timeout-retry-3',
   type:'multi',
   q:'设计微服务远程调用的重试策略时，哪些做法值得采纳？（多选）',
   options:['只对幂等请求或带幂等键的操作重试','采用指数退避加上随机抖动（Jitter）','配置重试预算防止压垮已过载下游','收到 400 参数错误也坚持重试 5 次'],
   why:['','','','客户端参数错误重试 100 次也会继续报错，浪费资源。'],
   answers:[0,1,2],
   explain:'重试必须满足幂等性、退避加随机抖动错峰、控制重试比例上限，并且不重试确定的 4xx 业务错。',
   interview:'q-45ddd805046a1bb9',
  },
  {
   id:'ms-timeout-retry-4',
   type:'judge',
   q:'在指数退避重试中加入随机抖动（Jitter），可以避免成千上万个客户端在故障恢复瞬间同一毫秒一起重发打垮服务端。',
   answer:true,
   explain:'纯指数退避会让同一批超时的请求在同一时间点同时醒来，加上随机抖动可以把重试峰值打散。',
  },
  {
   id:'ms-timeout-retry-5',
   type:'fill',
   q:'为了让 POST 创建订单或扣款接口也能安全地支持网络超时重试，客户端每次生成并透传给服务端去重的唯一标识叫 ____ 键（Idempotency Key）。',
   accepted:['幂等','Idempotency','idempotency'],
   explain:'服务端利用幂等键加唯一约束保证多次重试只扣款或建单一次。',
  },
  {
   id:'ms-timeout-retry-6',
   q:'某下游接口正常 P99 耗时为 120ms，下面哪个超时阈值相对最合理？',
   options:['设置为 50ms','设置为 300ms 左右','设置为 30000ms','不设置保持默认无限'],
   why:['50ms 比正常 P99 还小，会导致大量正常请求被误杀触发重试。','','30 秒过长，遇到故障时大量线程干等几十秒会把系统拖垮。','无限等待极易引发级联雪崩。'],
   answer:1,
   explain:'超时通常按正常 P99 的 2–3 倍（如 250–400ms）设定，既容忍正常长尾又能快速失败。',
  },
  {
   id:'ms-timeout-retry-7',
   type:'judge',
   q:'在 Go 中，如果父 context 已经设置了 500ms 超时，子函数再用 context.WithTimeout(ctx, 2*time.Second) 可以把剩余超时时间延长到 2 秒。',
   answer:false,
   explain:'context 的截止时间只能收紧不能放宽，取父子两者中更早的那个 Deadline。',
  },
  {
   id:'ms-timeout-retry-8',
   type:'code',
   q:'请实现带指数退避加抖动的等待时间计算函数 nextBackoffMs(attempt, baseMs, maxMs, jitterRatio)：第 1 次失败 attempt=1 返回 baseMs 左右，随 attempt 指数翻倍但不超过 maxMs，并叠加 [-jitter, +jitter] 区间内的扰动（确保结果 >= 0）。',
   code:`// TODO: 实现带上限与抖动的退避毫秒计算函数`,
   reference:`func nextBackoffMs(attempt int, baseMs, maxMs int64, randFloat float64) int64 {
	wait := baseMs << (attempt - 1)
	if wait > maxMs {
		wait = maxMs
	}
	jitter := int64(float64(wait) * 0.2 * (randFloat*2 - 1))
	if wait+jitter < 0 {
		return 0
	}
	return wait + jitter
}`,
   references:{
    go:`func nextBackoffMs(attempt int, baseMs, maxMs int64, randFloat float64) int64 {
	wait := baseMs << (attempt - 1)
	if wait > maxMs {
		wait = maxMs
	}
	jitter := int64(float64(wait) * 0.2 * (randFloat*2 - 1))
	if wait+jitter < 0 {
		return 0
	}
	return wait + jitter
}`,
    java:`long nextBackoffMs(int attempt, long baseMs, long maxMs, double randFloat) {
    long wait = Math.min(maxMs, baseMs << (attempt - 1));
    long jitter = (long) (wait * 0.2 * (randFloat * 2 - 1));
    return Math.max(0L, wait + jitter);
}`,
    python:`def next_backoff_ms(attempt: int, base_ms: int, max_ms: int, rand_float: float) -> int:
    wait = min(max_ms, base_ms << (attempt - 1))
    jitter = int(wait * 0.2 * (rand_float * 2 - 1))
    return max(0, wait + jitter)`,
   },
   points:[
    '按 2^(attempt-1) 倍增等待时间并受 maxMs 上限限制',
    '根据随机因子计算正向/负向抖动偏移',
    '保证最终返回的等待时间非负',
   ],
   explain:'上限封顶防止越等越久，随机抖动避免惊群齐射。',
  },
 ],
};

export const msRatelimit:AiLevel={
 id:'ms-ratelimit',
 title:'限流实战：从单机令牌桶到 Redis 分布式限流',
 summary:'四大限流算法对比、固定窗口临界突刺与 Redis+Lua 原子分布式限流',
 lessons:[
  {
   title:'四大限流算法对比：为什么最常用令牌桶与滑动窗口',
   body:'当突发流量超过系统承载上限时，必须拒绝多余请求保住核心服务，不能大家一起死：\n一、固定窗口：每秒一个计数器。简单，但有临界突刺问题——第 0.9 秒放 100 个、第 1.0 秒放 100 个，短短 0.2 秒挤进 200 个（2 倍限额）；\n二、滑动窗口：记录最近 1 秒精确时间戳或细粒度小格子，消除边界突刺，常用于防刷/验证码；\n三、漏桶：请求进桶排队，以恒定速率流出，输出最平滑但完全不能处理合理突发流量；\n四、令牌桶：按恒定速率放令牌，桶有容量上限；平时攒的令牌可应对合法小突发，长期平均速率又受限于放令牌速率，API 网关最常用。',
  },
  {
   title:'单机限流 vs 分布式限流（Redis + Lua）',
   body:'一个服务跑了 10 个实例，单机限流“每秒 100”就会变成集群“每秒 1000”，而且如果单用户恶意请求被随机打到不同机器，单机统计就失效了。\n全局维度限流（如按用户 ID、IP、API Key）要靠 Redis：\n注意不能“先 GET 计数，小于上限再 INCR”，这在多实例并发下同样超限！必须把“检查+扣减+设过期”放进一段 Redis Lua 脚本里原子执行。',
   code:`local key = KEYS[1]
local limit = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local cur = tonumber(redis.call('GET', key) or '0')
if cur + 1 > limit then
    return 0
end
cur = redis.call('INCR', key)
if cur == 1 then
    redis.call('EXPIRE', key, window)
end
return 1`,
   explain:[
    {at:'local key = KEYS[1]',to:'local window = tonumber(ARGV[2])',text:'接收限流 key、阈值上限和窗口秒数参数。'},
    {at:"local cur = tonumber(redis.call('GET', key) or '0')",to:'end',text:'若已达上限原子拒绝返回 0。'},
    {at:"cur = redis.call('INCR', key)",to:'return 1',text:'计数加 1；首次创建 key 时设置过期时间防止内存泄漏，最后放行返回 1。'},
   ],
  },
  {
   title:'自己动手写：令牌桶限流器与固定窗口突刺对比',
   body:'按你选的语言补全 TokenBucket 的 Allow 方法（按时间差补令牌、上限封顶 capacity、够 1 个就扣减放行），并与固定窗口在边界突刺场景（800ms 和 1000ms 各涌入 10 个请求）对比效果。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 TokenBucket.Allow：根据 (nowMs - b.lastMs) 补充令牌、封顶 capacity，并扣减 1 个令牌放行。',
       '在操场运行对比固定窗口和令牌桶在边界处放行的请求数。',
      ],
      expect:'fixed=20, token=12',
     },
     code:`package main

import (
	"fmt"
	"math"
)

type TokenBucket struct {
	rate, cap, tokens float64
	lastMs            int64
}

func (b *TokenBucket) Allow(nowMs int64) bool {
	// TODO：1) 按 (nowMs - b.lastMs) * b.rate / 1000 补充令牌并用 math.Min 封顶 b.cap；2) 更新 b.lastMs；3) tokens >= 1 则减 1 返回 true，否则 false
	return false
}

func main() {
	tb := &TokenBucket{rate: 10, cap: 10, tokens: 10, lastMs: 0}
	ok := 0
	for _, t := range []int64{800, 800, 800, 800, 800, 800, 800, 800, 800, 800, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000} {
		if tb.Allow(t) {
			ok++
		}
	}
	fmt.Println("token bucket allowed:", ok)
	_ = math.Min
}`,
     explain:[
      {at:'package main',to:'lastMs            int64',text:'定义令牌桶结构体：存放每秒生成速率、桶容量、当前令牌数和上次更新时间。'},
      {at:'func (b *TokenBucket) Allow(',to:'return false',text:'TODO：按时间流逝补充令牌并判断能否放行。'},
      {at:'func main() {',to:'_ = math.Min',text:'模拟 800ms 与 1000ms 各瞬间来 10 个请求的临界突刺场景。'},
     ],
     solution:{
      code:`package main

import (
	"fmt"
	"math"
)

type TokenBucket struct {
	rate, cap, tokens float64
	lastMs            int64
}

func (b *TokenBucket) Allow(nowMs int64) bool {
	if nowMs > b.lastMs {
		b.tokens = math.Min(b.cap, b.tokens+float64(nowMs-b.lastMs)*b.rate/1000.0)
		b.lastMs = nowMs
	}
	if b.tokens >= 1 {
		b.tokens -= 1
		return true
	}
	return false
}

func main() {
	tb := &TokenBucket{rate: 10, cap: 10, tokens: 10, lastMs: 0}
	ok := 0
	for _, t := range []int64{800, 800, 800, 800, 800, 800, 800, 800, 800, 800, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000} {
		if tb.Allow(t) {
			ok++
		}
	}
	fmt.Println("token bucket allowed:", ok)
}`,
      explain:[
       {at:'package main',to:'lastMs            int64',text:'导入标准库并定义 TokenBucket。'},
       {at:'func (b *TokenBucket) Allow(',to:'b.lastMs = nowMs',text:'懒计算补发令牌：不必开后台定时器，每次请求来时按时间差算出新令牌并受容量封顶。'},
       {at:'if b.tokens >= 1 {',to:'return false',text:'有至少 1 个令牌则消耗并放行，否则拒绝。'},
       {at:'func main() {',to:'fmt.Println("token bucket allowed:", ok)',text:'验证 200ms 内 20 个突刺请求令牌桶只放行 12 个（初始 10 + 200ms 补 2）。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 TokenBucket.allow：按时间增量补令牌（封顶 capacity），足够 1 个则扣减放行。',
       '在操场运行校验输出。',
      ],
      expect:'token bucket allowed: 12',
     },
     code:`public class Main {
    static class TokenBucket {
        final double rate, cap;
        double tokens;
        long lastMs = 0;

        TokenBucket(double rate, double cap) {
            this.rate = rate; this.cap = cap; this.tokens = cap;
        }

        boolean allow(long nowMs) {
            // TODO：补令牌并限制上限 cap，更新 lastMs；若 tokens >= 1 扣减返回 true
            return false;
        }
    }

    public static void main(String[] args) {
        TokenBucket tb = new TokenBucket(10, 10);
        int ok = 0;
        for (int i = 0; i < 20; i++) {
            long t = i < 10 ? 800 : 1000;
            if (tb.allow(t)) ok++;
        }
        System.out.println("token bucket allowed: " + ok);
    }
}`,
     explain:[
      {at:'public class Main {',to:'this.rate = rate; this.cap = cap; this.tokens = cap;',text:'初始化满桶状态的令牌桶。'},
      {at:'boolean allow(long nowMs) {',to:'return false;',text:'TODO：惰性补充令牌并扣除放行。'},
      {at:'public static void main(String[] args) {',to:'System.out.println("token bucket allowed: " + ok);',text:'模拟第 800ms 和第 1000ms 各 10 个请求。'},
     ],
     solution:{
      code:`public class Main {
    static class TokenBucket {
        final double rate, cap;
        double tokens;
        long lastMs = 0;

        TokenBucket(double rate, double cap) {
            this.rate = rate; this.cap = cap; this.tokens = cap;
        }

        boolean allow(long nowMs) {
            if (nowMs > lastMs) {
                tokens = Math.min(cap, tokens + (nowMs - lastMs) * rate / 1000.0);
                lastMs = nowMs;
            }
            if (tokens >= 1) {
                tokens -= 1;
                return true;
            }
            return false;
        }
    }

    public static void main(String[] args) {
        TokenBucket tb = new TokenBucket(10, 10);
        int ok = 0;
        for (int i = 0; i < 20; i++) {
            long t = i < 10 ? 800 : 1000;
            if (tb.allow(t)) ok++;
        }
        System.out.println("token bucket allowed: " + ok);
    }
}`,
      explain:[
       {at:'public class Main {',to:'this.rate = rate; this.cap = cap; this.tokens = cap;',text:'初始化令牌桶参数。'},
       {at:'boolean allow(long nowMs) {',to:'return false;',text:'惰性计算时间差补发令牌，再判断是否足够 1 枚放行。'},
       {at:'public static void main(String[] args) {',to:'System.out.println("token bucket allowed: " + ok);',text:'运行输出 12 个放行，成功抑制 2 倍临界突刺。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 TokenBucket.allow 方法，对比在 0.2s 窗口边界处对突发流量的控制效果。',
       '在操场运行校验输出。',
      ],
      expect:'token bucket allowed: 12',
     },
     code:`class TokenBucket:
    def __init__(self, rate: float, cap: float):
        self.rate, self.cap, self.tokens, self.last_ms = rate, cap, cap, 0

    def allow(self, now_ms: int) -> bool:
        # TODO：计算经过时间补充令牌（不超过 self.cap），若 tokens >= 1 扣 1 返回 True
        return False

tb = TokenBucket(10, 10)
burst = [800] * 10 + [1000] * 10
print("token bucket allowed:", sum(tb.allow(t) for t in burst))`,
     explain:[
      {at:'class TokenBucket:',to:'self.rate, self.cap, self.tokens, self.last_ms = rate, cap, cap, 0',text:'初始化令牌桶参数与当前时刻。'},
      {at:'def allow(self, now_ms: int) -> bool:',to:'return False',text:'TODO：补全令牌补充、容量封顶和扣减判断。'},
      {at:'tb = TokenBucket(10, 10)',to:'print("token bucket allowed:", sum(tb.allow(t) for t in burst))',text:'在 800ms 与 1000ms 边界发送 20 个请求验证结果。'},
     ],
     solution:{
      code:`class TokenBucket:
    def __init__(self, rate: float, cap: float):
        self.rate, self.cap, self.tokens, self.last_ms = rate, cap, cap, 0

    def allow(self, now_ms: int) -> bool:
        if now_ms > self.last_ms:
            self.tokens = min(self.cap, self.tokens + (now_ms - self.last_ms) * self.rate / 1000.0)
            self.last_ms = now_ms
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False

tb = TokenBucket(10, 10)
burst = [800] * 10 + [1000] * 10
print("token bucket allowed:", sum(tb.allow(t) for t in burst))`,
      explain:[
       {at:'class TokenBucket:',to:'self.rate, self.cap, self.tokens, self.last_ms = rate, cap, cap, 0',text:'定义令牌桶，初态满桶。'},
       {at:'def allow(',to:'return False',text:'惰性计算期间生成的令牌（不超过 cap），够 1 个就放行。'},
       {at:'tb = TokenBucket(10, 10)',to:'print("token bucket allowed:", sum(tb.allow(t) for t in burst))',text:'验证 20 个临界请求只放行 12 个。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'ms-ratelimit-1',
   q:'限制接口每秒最多 100 次请求，但实际在 0.99 秒和 1.01 秒短短 20 毫秒内涌入了 200 个请求。发生这种情况最可能用了哪种算法？',
   options:['固定窗口计数器','滑动日志窗口','匀速漏桶算法','分布式令牌桶'],
   why:['','滑动窗口按过去 1 秒实时滑动统计，能防住边界突刺。','漏桶强行平滑输出，20ms 不可能放出 200 个。','令牌桶在满桶之后也只能按速率慢慢补充，不会 20ms 放 2 倍。'],
   answer:0,
   explain:'固定窗口把时间切成离散整秒，在两秒交界处会叠加出 2 倍限额的突刺流量。',
   interview:'q-0fc17c67c73985e3',
  },
  {
   id:'ms-ratelimit-2',
   q:'比较令牌桶和漏桶两种限流算法，它们最核心的区别在于？',
   options:['令牌桶允许适度突发而漏桶强制平滑','漏桶比令牌桶更容易在集群间同步状态','令牌桶会导致内存无限增长无法封顶','漏桶可以直接替代数据库里的行级锁'],
   why:['','单机状态同步和算法种类没有必然关系。','令牌桶有容量 cap 上限，内存只存两个数字。','限流算法与数据库行锁毫无关联。'],
   answer:0,
   explain:'令牌桶平时攒的令牌可应对短时合理突发，而漏桶无论系统多空闲都只按固定速率往外放请求。',
  },
  {
   id:'ms-ratelimit-3',
   type:'multi',
   q:'用 Redis 实现全局分布式限流时，为什么推荐把限流逻辑写进 Lua 脚本？（多选）',
   options:['保证检查计数与扣减操作原子执行','减少多次往返造成的网络延迟开销','避免并发下先查后改导致超出限额','能让 Redis 自动持久化存储全部日志'],
   why:['','','','Lua 脚本用于原子执行命令，不负责扩展日志持久化。'],
   answers:[0,1,2],
   explain:'Redis 单线程顺序原子执行整个 Lua 脚本，一次网络 RTT 完成检查、扣减与设置过期，零竞态超放。',
  },
  {
   id:'ms-ratelimit-4',
   type:'judge',
   q:'如果某个服务被触发了限流，直接返回 HTTP 429 Too Many Requests，并可按需附带 Retry-After 响应头通知客户端稍后再试。',
   answer:true,
   explain:'429 是标准的限流拒绝状态码，清晰告知调用方不要立刻疯狂重试。',
  },
  {
   id:'ms-ratelimit-5',
   type:'fill',
   q:'在令牌桶限流器中，为了避免启动后台定时器每秒往桶里塞令牌的开销，工程上通常采用按时间差做 ____ 计算，即请求到来时再结算这段时间应补发的令牌数。',
   accepted:['惰性','懒','lazy'],
   explain:'惰性计算只需要记录上次时间戳和当前令牌数两个字段，内存极省且无定时调度抖动。',
  },
  {
   id:'ms-ratelimit-6',
   q:'对于抢购前几秒正常用户同时点提交产生的轻微合法并发波动，又不希望长期过载，最适合的限流器是？',
   options:['固定窗口','令牌桶','纯随机丢弃','无上限队列'],
   why:['固定窗口会在整点边界处允许 2 倍持续超发。','','纯随机丢弃在正常低流量时也会误杀用户。','无上限队列会被瞬间流量打爆内存 OOM。'],
   answer:1,
   explain:'令牌桶通过桶容量允许短时突发，同时靠放令牌速率压住长期平均负载。',
  },
  {
   id:'ms-ratelimit-7',
   type:'judge',
   q:'在一个有 10 个实例的微服务集群中，如果只在每个实例进程内存里限流 QPS 100，那么对单个恶意用户 IP 而言，整个集群实际最多可能放行接近 QPS 1000。',
   answer:true,
   explain:'负载均衡会把同一 IP 分散到各台实例，单机限流各自计数互不知情，需要分布式网关或 Redis 统一计数。',
  },
  {
   id:'ms-ratelimit-8',
   type:'code',
   q:'请实现滑动窗口限流器 SlidingWindow.Allow(nowMs)：窗口长度 1000ms，上限 limit。每次请求到来时先清理队头所有 <= nowMs - 1000 的过期时间戳；若剩余数量 < limit 则追加 nowMs 并返回 true，否则拒绝返回 false。',
   code:`// TODO: 实现滑动窗口限流器 Allow 方法`,
   reference:`func (w *SlidingWindow) Allow(nowMs int64) bool {
	cutoff := nowMs - 1000
	i := 0
	for i < len(w.ts) && w.ts[i] <= cutoff {
		i++
	}
	w.ts = w.ts[i:]
	if len(w.ts) >= w.limit {
		return false
	}
	w.ts = append(w.ts, nowMs)
	return true
}`,
   references:{
    go:`func (w *SlidingWindow) Allow(nowMs int64) bool {
	cutoff := nowMs - 1000
	i := 0
	for i < len(w.ts) && w.ts[i] <= cutoff {
		i++
	}
	w.ts = w.ts[i:]
	if len(w.ts) >= w.limit {
		return false
	}
	w.ts = append(w.ts, nowMs)
	return true
}`,
    java:`boolean allow(long nowMs) {
    long cutoff = nowMs - 1000;
    while (!queue.isEmpty() && queue.peekFirst() <= cutoff) {
        queue.pollFirst();
    }
    if (queue.size() >= limit) {
        return false;
    }
    queue.addLast(nowMs);
    return true;
}`,
    python:`def allow(self, now_ms: int) -> bool:
    cutoff = now_ms - 1000
    while self.q and self.q[0] <= cutoff:
        self.q.popleft()
    if len(self.q) >= self.limit:
        return False
    self.q.append(now_ms)
    return True`,
   },
   points:[
    '先移除窗口边界（<= nowMs - 1000）之外的过期记录',
    '判断当前有效窗口内数量是否达到 limit',
    '未超限时记录本次时间戳并放行，超限直接拒绝',
   ],
   explain:'滑动日志窗口精确计算最近 1 秒内的真实请求数，彻底消除固定窗口在边界处的突刺。',
  },
 ],
};

export const msCircuitBreaker:AiLevel={
 id:'ms-circuit-breaker',
 title:'熔断、降级与舱壁隔离实战',
 summary:'三态熔断状态机、核心链路降级兜底、舱壁信号量隔离与代码实现',
 lessons:[
  {
   title:'超时还不够，为什么需要熔断器（Circuit Breaker）',
   body:'假设支付服务彻底挂了，即使每次调用只等 300ms 超时，在每秒 5000 QPS 下还是有 1500 个请求同时挂在半空等那 300ms！\n熔断器像电路里的保险丝，在本地统计下游最近一段时间的错误率或超时率：\n一、Closed（闭合正常）：正常放行并统计失败率，一旦触发阈值跳到 Open；\n二、Open（断开熔断）：在冷却时间内直接本地秒级返回降级结果，根本不发网络请求，既保护自己的线程也给下游喘息恢复的时间；\n三、Half-Open（半开试探）：冷却时间一到，放行少量试探请求过去，成功了切回 Closed，还失败就再跳回 Open 冷却。',
  },
  {
   title:'降级与舱壁隔离：保主干、防一舱进水全船沉',
   body:'降级（Degradation）：大促高峰或非核心服务故障时，关闭次要能力保住下单和支付。比如“猜你喜欢推荐服务”挂了，详情页直接返回一份默认热门商品兜底，不能因为推荐报错让整个详情页 500。\n舱壁隔离（Bulkhead）：像轮船把船舱隔成独立水密舱——给调推荐、调库存、调积分分别配置独立的并发信号量或线程池/连接池。即使推荐接口彻底卡死占满了分配给它的 10 个并发名额，下单调库存依然稳稳运行不受影响。',
  },
  {
   title:'自己动手写：一个三态熔断器（Closed / Open / Half-Open）',
   body:'按你选的语言补全 CircuitBreaker 的 Execute 方法：支持连续失败 N 次触发 Open 熔断、冷却期后切入 Half-Open 试探、成功后复位回 Closed，并在熔断打开时自动走 fallback 降级函数。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 Call 方法中的三态流转（Open 冷却判断、Half-Open 试探恢复、Closed 连续失败计数跳闸）。',
       '在操场运行观察熔断打开、直接走降级以及半开恢复的完整过程。',
      ],
      expect:'1:err 2:err(open) 3:fallback 4:ok(closed)',
     },
     code:`package main

import "fmt"

type Breaker struct {
	state       string // "CLOSED", "OPEN", "HALF_OPEN"
	failCount   int
	threshold   int
	cooldownMs  int64
	openUntilMs int64
}

func (b *Breaker) Call(nowMs int64, fn func() (string, error), fallback func() string) string {
	// TODO 1：若 state == "OPEN" 且 nowMs < openUntilMs，直接返回 fallback()；若已过冷却期切为 "HALF_OPEN"
	// TODO 2：执行 fn()；失败时 failCount++，若在 HALF_OPEN 或 failCount >= threshold 则切到 "OPEN" 并设置 openUntilMs = nowMs + cooldownMs，然后返回 fallback()
	// TODO 3：成功时重置 state="CLOSED", failCount=0，返回结果
	return ""
}

func main() {
	b := &Breaker{state: "CLOSED", threshold: 2, cooldownMs: 1000}
	fail := func() (string, error) { return "", fmt.Errorf("down") }
	ok := func() (string, error) { return "live", nil }
	fb := func() string { return "fallback" }

	fmt.Println("t=0:", b.Call(0, fail, fb), b.state)
	fmt.Println("t=10:", b.Call(10, fail, fb), b.state)
	fmt.Println("t=200(in open):", b.Call(200, ok, fb), b.state)
	fmt.Println("t=1200(recover):", b.Call(1200, ok, fb), b.state)
}`,
     explain:[
      {at:'package main',to:'openUntilMs int64',text:'定义熔断器结构：状态、连续失败次数、阈值以及冷却截止时间。'},
      {at:'func (b *Breaker) Call(',to:'return ""',text:'TODO：实现三态熔断器状态流转与降级回调。'},
      {at:'func main() {',to:'fmt.Println("t=1200(recover):", b.Call(1200, ok, fb), b.state)',text:'模拟连续失败 2 次跳闸、冷却期被拦截降级、过冷却期试探恢复的过程。'},
     ],
     solution:{
      code:`package main

import "fmt"

type Breaker struct {
	state       string // "CLOSED", "OPEN", "HALF_OPEN"
	failCount   int
	threshold   int
	cooldownMs  int64
	openUntilMs int64
}

func (b *Breaker) Call(nowMs int64, fn func() (string, error), fallback func() string) string {
	if b.state == "OPEN" {
		if nowMs < b.openUntilMs {
			return fallback()
		}
		b.state = "HALF_OPEN"
	}
	res, err := fn()
	if err != nil {
		b.failCount++
		if b.state == "HALF_OPEN" || b.failCount >= b.threshold {
			b.state = "OPEN"
			b.openUntilMs = nowMs + b.cooldownMs
		}
		return fallback()
	}
	b.state = "CLOSED"
	b.failCount = 0
	return res
}

func main() {
	b := &Breaker{state: "CLOSED", threshold: 2, cooldownMs: 1000}
	fail := func() (string, error) { return "", fmt.Errorf("down") }
	ok := func() (string, error) { return "live", nil }
	fb := func() string { return "fallback" }

	fmt.Println("t=0:", b.Call(0, fail, fb), b.state)
	fmt.Println("t=10:", b.Call(10, fail, fb), b.state)
	fmt.Println("t=200(in open):", b.Call(200, ok, fb), b.state)
	fmt.Println("t=1200(recover):", b.Call(1200, ok, fb), b.state)
}`,
      explain:[
       {at:'package main',to:'openUntilMs int64',text:'定义三态熔断器结构。'},
       {at:'func (b *Breaker) Call(',to:'b.state = "HALF_OPEN"',text:'OPEN 状态且未过冷却期直接秒级走 fallback()；冷却期一过先放试探请求进入 HALF_OPEN。'},
       {at:'res, err := fn()',to:'return fallback()',text:'调用失败则累加计数，半开试探失败或达到阈值立刻打开熔断并计时。'},
       {at:'b.state = "CLOSED"',to:'return res',text:'调用成功说明下游恢复，重置为 CLOSED 状态返回真实响应。'},
       {at:'func main() {',to:'fmt.Println("t=1200(recover):", b.Call(1200, ok, fb), b.state)',text:'运行验证状态从 CLOSED→OPEN→HALF_OPEN→CLOSED 的完整闭环。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 Breaker.call 中的三态熔断与降级逻辑。',
       '在操场运行校验状态转换输出。',
      ],
      expect:'t=0: fallback CLOSED\nt=10: fallback OPEN\nt=200: fallback OPEN\nt=1200: live CLOSED',
     },
     code:`import java.util.function.Supplier;

public class Main {
    static class Breaker {
        String state = "CLOSED";
        int failCount = 0, threshold = 2;
        long cooldownMs = 1000, openUntilMs = 0;

        String call(long nowMs, Supplier<String> fn, Supplier<String> fallback) {
            // TODO：实现 OPEN 拦截与半开切入、失败计数跳闸、成功复位回 CLOSED
            return "";
        }
    }

    public static void main(String[] args) {
        Breaker b = new Breaker();
        Supplier<String> fail = () -> { throw new RuntimeException("down"); };
        Supplier<String> ok = () -> "live";
        Supplier<String> fb = () -> "fallback";
        System.out.println("t=0: " + b.call(0, fail, fb) + " " + b.state);
        System.out.println("t=10: " + b.call(10, fail, fb) + " " + b.state);
        System.out.println("t=200: " + b.call(200, ok, fb) + " " + b.state);
        System.out.println("t=1200: " + b.call(1200, ok, fb) + " " + b.state);
    }
}`,
     explain:[
      {at:'import java.util.function.Supplier;',to:'long cooldownMs = 1000, openUntilMs = 0;',text:'定义三态熔断器状态与参数。'},
      {at:'String call(',to:'return "";',text:'TODO：实现状态判断、试探以及降级保护。'},
      {at:'public static void main(String[] args) {',to:'System.out.println("t=1200: " + b.call(1200, ok, fb) + " " + b.state);',text:'验证跳闸、熔断直返与冷却后恢复。'},
     ],
     solution:{
      code:`import java.util.function.Supplier;

public class Main {
    static class Breaker {
        String state = "CLOSED";
        int failCount = 0, threshold = 2;
        long cooldownMs = 1000, openUntilMs = 0;

        String call(long nowMs, Supplier<String> fn, Supplier<String> fallback) {
            if ("OPEN".equals(state)) {
                if (nowMs < openUntilMs) return fallback.get();
                state = "HALF_OPEN";
            }
            try {
                String res = fn.get();
                state = "CLOSED";
                failCount = 0;
                return res;
            } catch (RuntimeException e) {
                failCount++;
                if ("HALF_OPEN".equals(state) || failCount >= threshold) {
                    state = "OPEN";
                    openUntilMs = nowMs + cooldownMs;
                }
                return fallback.get();
            }
        }
    }

    public static void main(String[] args) {
        Breaker b = new Breaker();
        Supplier<String> fail = () -> { throw new RuntimeException("down"); };
        Supplier<String> ok = () -> "live";
        Supplier<String> fb = () -> "fallback";
        System.out.println("t=0: " + b.call(0, fail, fb) + " " + b.state);
        System.out.println("t=10: " + b.call(10, fail, fb) + " " + b.state);
        System.out.println("t=200: " + b.call(200, ok, fb) + " " + b.state);
        System.out.println("t=1200: " + b.call(1200, ok, fb) + " " + b.state);
    }
}`,
      explain:[
       {at:'import java.util.function.Supplier;',to:'long cooldownMs = 1000, openUntilMs = 0;',text:'定义状态字段与阈值。'},
       {at:'String call(',to:'state = "HALF_OPEN";',text:'OPEN 态未过冷却期直接降级；过期则切至 HALF_OPEN 准备试探。'},
       {at:'try {',to:'return fallback.get();',text:'调用成功复位 CLOSED；失败则累计次数跳闸 OPEN 并执行降级兜底。'},
       {at:'public static void main(String[] args) {',to:'System.out.println("t=1200: " + b.call(1200, ok, fb) + " " + b.state);',text:'运行验证状态流转。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 Breaker.call 方法中的三态熔断逻辑与降级回调。',
       '在操场运行验证状态变化。',
      ],
      expect:'t=0: fallback CLOSED\nt=10: fallback OPEN\nt=200: fallback OPEN\nt=1200: live CLOSED',
     },
     code:`class Breaker:
    def __init__(self, threshold=2, cooldown_ms=1000):
        self.state, self.fails, self.threshold = "CLOSED", 0, threshold
        self.cooldown_ms, self.open_until = cooldown_ms, 0

    def call(self, now_ms: int, fn, fallback):
        # TODO：处理 OPEN/HALF_OPEN 状态流转、异常计数跳闸与成功复位
        return ""

b = Breaker()
def fail(): raise RuntimeError("down")
def ok(): return "live"
def fb(): return "fallback"
for t, f in [(0, fail), (10, fail), (200, ok), (1200, ok)]:
    print(f"t={t}:", b.call(t, f, fb), b.state)`,
     explain:[
      {at:'class Breaker:',to:'self.cooldown_ms, self.open_until = cooldown_ms, 0',text:'初始化熔断器状态与参数。'},
      {at:'def call(',to:'return ""',text:'TODO：实现三态熔断与降级函数执行。'},
      {at:'b = Breaker()',to:'print(f"t={t}:", b.call(t, f, fb), b.state)',text:'按时间点序列模拟跳闸、拦截和恢复。'},
     ],
     solution:{
      code:`class Breaker:
    def __init__(self, threshold=2, cooldown_ms=1000):
        self.state, self.fails, self.threshold = "CLOSED", 0, threshold
        self.cooldown_ms, self.open_until = cooldown_ms, 0

    def call(self, now_ms: int, fn, fallback):
        if self.state == "OPEN":
            if now_ms < self.open_until:
                return fallback()
            self.state = "HALF_OPEN"
        try:
            res = fn()
            self.state, self.fails = "CLOSED", 0
            return res
        except Exception:
            self.fails += 1
            if self.state == "HALF_OPEN" or self.fails >= self.threshold:
                self.state = "OPEN"
                self.open_until = now_ms + self.cooldown_ms
            return fallback()

b = Breaker()
def fail(): raise RuntimeError("down")
def ok(): return "live"
def fb(): return "fallback"
for t, f in [(0, fail), (10, fail), (200, ok), (1200, ok)]:
    print(f"t={t}:", b.call(t, f, fb), b.state)`,
      explain:[
       {at:'class Breaker:',to:'self.cooldown_ms, self.open_until = cooldown_ms, 0',text:'定义熔断器初始状态。'},
       {at:'def call(',to:'self.state = "HALF_OPEN"',text:'OPEN 态冷却期内直接降级，过冷却期切到 HALF_OPEN 试探。'},
       {at:'try:',to:'return fallback()',text:'试探成功复位 CLOSED；异常计数达阈值触发跳闸并走降级。'},
       {at:'b = Breaker()',to:'print(f"t={t}:", b.call(t, f, fb), b.state)',text:'验证输出符合预期流转。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'ms-circuit-breaker-1',
   q:'熔断器处于 Open（打开）状态且尚未过冷却时间时，新请求到达后会发生什么？',
   options:['发往远端等待完整超时再算','本地直接快速失败并走降级','自动把请求转发给主数据库','永久挂起等待人工手动重启'],
   why:['Open 状态的意义就是不发请求过去消耗资源和等待超时。','','数据库与服务降级逻辑无关。','过冷却期后会自动进入半开试探，不需要人工重启。'],
   answer:1,
   explain:'Open 状态快速失败直接走降级兜底，既避免自身线程被拖死，也让故障下游有机会喘息恢复。',
   interview:'q-cfbeeb3c8e1b795c',
  },
  {
   id:'ms-circuit-breaker-2',
   q:'商品详情页依赖“核心商品信息服务”和“非核心猜你喜欢推荐服务”。给两者分别设置独立的并发信号量上限，避免推荐卡死耗尽全局线程，这属于哪种容错模式？',
   options:['两阶段提交','舱壁隔离模式','主从异步复制','固定窗口限流'],
   why:['两阶段提交解决分布式日志一致性。','','主从复制用于数据库读写扩展。','固定窗口是按时间速率限制流量。'],
   answer:1,
   explain:'舱壁模式（Bulkhead）按下游依赖隔离并发/连接池资源，防止单个依赖拖垮整个服务。',
  },
  {
   id:'ms-circuit-breaker-3',
   type:'multi',
   q:'关于熔断器三种状态流转的说法，哪些正确？（多选）',
   options:['Closed 下失败率达阈值切换到 Open','Open 到冷却期后切换到 Half-Open','Half-Open 试探成功切换回 Closed','Half-Open 试探失败保持在 Closed'],
   why:['','','','半开试探一旦再次失败，应立刻切回 Open 重新计时冷却，而不是切回 Closed。'],
   answers:[0,1,2],
   explain:'三态流转闭环：Closed → Open → Half-Open →（成功回 Closed / 失败回 Open）。',
  },
  {
   id:'ms-circuit-breaker-4',
   type:'judge',
   q:'服务降级意味着哪怕核心的下单和支付功能也可以随便关掉返回空内容。',
   answer:false,
   explain:'降级的核心原则是“保主干、舍枝叶”，牺牲非核心功能（推荐、积分弹窗、非关键日志）来保全核心链路可用。',
  },
  {
   id:'ms-circuit-breaker-5',
   type:'fill',
   q:'熔断器进入断开态并经过一段冷却时间后，会先切入 ____ 状态，只放行少量探测请求确认下游是否已恢复。',
   accepted:['Half-Open','HALF_OPEN','半开','half-open'],
   explain:'半开试探成功后熔断器才闭合恢复全部流量。',
  },
  {
   id:'ms-circuit-breaker-6',
   q:'如果某个下游接口报错是因为用户传错了参数（400 Bad Request），熔断器应该把 400 计入熔断失败率吗？',
   options:['应该计入，只要非 200 全算故障','不应该计入，这属于正常业务校验','只有 404 时才把整台机器熔断','应该直接把调用方封禁一小时'],
   why:['若把客户端乱传参数算进故障率，攻击者故意传错参就能恶意触发全站熔断！','','404 资源不存在同样属于业务态而非下游宕机。','参数校验失败只需正常返回 400 提示。'],
   answer:1,
   explain:'熔断统计的是超时、连接拒绝、5xx 等系统性故障，4xx 客户端参数/业务错误不能计入。',
  },
  {
   id:'ms-circuit-breaker-7',
   type:'judge',
   q:'用非阻塞信号量限制同时访问某个慢接口的最多并发数（超出直接走降级），就是一种简单有效的舱壁隔离实现。',
   answer:true,
   explain:'控制单个依赖允许同时占用的最大并发槽位，确保它即使变慢也不会把整个进程的 Goroutine/线程池耗尽。',
  },
  {
   id:'ms-circuit-breaker-8',
   type:'code',
   q:'请实现舱壁信号量并发隔离包装器 BulkheadCall(sem chan struct{}, fn, fallback)：使用非阻塞尝试占用 1 个并发槽位，若槽位已满立即执行 fallback 降级；若抢到槽位则执行 fn 并在结束时保证释放槽位。',
   code:`// TODO: 实现非阻塞信号量舱壁隔离调用`,
   reference:`func BulkheadCall(sem chan struct{}, fn func() string, fallback func() string) string {
	select {
	case sem <- struct{}{}:
		defer func() { <-sem }()
		return fn()
	default:
		return fallback()
	}
}`,
   references:{
    go:`func BulkheadCall(sem chan struct{}, fn func() string, fallback func() string) string {
	select {
	case sem <- struct{}{}:
		defer func() { <-sem }()
		return fn()
	default:
		return fallback()
	}
}`,
    java:`String bulkheadCall(Semaphore sem, Supplier<String> fn, Supplier<String> fallback) {
    if (!sem.tryAcquire()) {
        return fallback.get();
    }
    try {
        return fn.get();
    } finally {
        sem.release();
    }
}`,
    python:`def bulkhead_call(sem, fn, fallback):
    if not sem.acquire(blocking=False):
        return fallback()
    try:
        return fn()
    finally:
        sem.release()`,
   },
   points:[
    '非阻塞尝试获取信号量（不干等）',
    '获取失败时立即执行 fallback 降级',
    '获取成功后在 finally/defer 中确保释放信号量',
   ],
   explain:'非阻塞 TryAcquire + finally/defer 释放，把慢接口的影响严格锁在独立并发上限之内。',
  },
 ],
};
