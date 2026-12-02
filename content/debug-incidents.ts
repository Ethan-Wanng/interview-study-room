export type DebugIncidentLang = 'ts' | 'python' | 'sql' | 'go';

export type DebugIncident = {
 id: string;
 lang: DebugIncidentLang;
 difficulty: '进阶' | '高阶';
 title: [string, string];
 tags: string[];
 symptoms: [string[], string[]];
 starterCode: string;
 buildVerifyCode: (userCode: string) => string;
 hints: [string[], string[]];
 rootCause: [string, string];
 referenceCode: string;
};

function sanitizeSqlSelect(raw: string): string {
 const stripped = raw
  .replace(/--[^\r\n]*/g, '')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .trim()
  .replace(/;+\s*$/, '')
  .trim();
 if (!stripped || stripped.includes(';')) {
  throw new Error('请仅编写单条 SELECT / WITH 查询语句');
 }
 if (!/^(?:SELECT|WITH)\b/i.test(stripped)) {
  throw new Error('查询必须以 SELECT 或 WITH 开头');
 }
 return stripped;
}

export const DEBUG_INCIDENTS: DebugIncident[] = [
 {
  id: 'ts-stale-race',
  lang: 'ts',
  difficulty: '进阶',
  title: ['异步竞态：旧搜索请求覆盖新结果', 'Async Race: Stale Search Overwrite'],
  tags: ['TypeScript', 'Race Condition', 'Frontend'],
  symptoms: [
   ['先输入 "g" 后输入 "go"，界面最终展示 "g" 的结果', '旧请求抛错会覆盖最新已成功结果'],
   ['Typing "g" then "go" leaves results for "g"', 'Late error from stale request clobbers latest state'],
  ],
  starterCode: `class SearchController {
  query = '';
  results: string[] = [];
  error = '';

  constructor(private fetcher: (q: string) => Promise<string[]>) {}

  async search(q: string): Promise<void> {
    this.query = q;
    this.error = '';
    try {
      const list = await this.fetcher(q);
      this.results = list;
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    }
  }
}`,
  buildVerifyCode: (userCode: string) => `
${userCode.replace(/^\s*export\s+(?=(?:class|function|const|let|var|async)\b)/gm, '')}

const __cases: { name: string; pass: boolean; detail?: string }[] = [];
const __check = (name: string, cond: boolean, detail = '') => {
  __cases.push({ name, pass: Boolean(cond), detail });
};

await (async () => {
  const pending = new Map<string, { resolve: (v: string[]) => void; reject: (e: Error) => void }>();
  const ctrl = new SearchController((q) => new Promise((resolve, reject) => {
    pending.set(q, { resolve, reject });
  }));

  const p1 = ctrl.search('g');
  const p2 = ctrl.search('go');

  // Newer request resolves first
  pending.get('go')!.resolve(['go-1', 'go-2']);
  await p2;
  // Stale request resolves later with slower data
  pending.get('g')!.resolve(['g-stale']);
  await p1;

  __check(
    'newer-query-wins',
    ctrl.query === 'go' && JSON.stringify(ctrl.results) === JSON.stringify(['go-1', 'go-2']),
    'got results=' + JSON.stringify(ctrl.results)
  );

  // Stale error must not overwrite latest success
  const ctrl2 = new SearchController((q) => new Promise((resolve, reject) => {
    pending.set('c2:' + q, { resolve, reject });
  }));
  const qOld = ctrl2.search('old');
  const qNew = ctrl2.search('new');
  pending.get('c2:new')!.resolve(['ok-item']);
  await qNew;
  pending.get('c2:old')!.reject(new Error('timeout'));
  await qOld;

  __check(
    'stale-error-ignored',
    ctrl2.error === '' && JSON.stringify(ctrl2.results) === JSON.stringify(['ok-item']),
    'error=' + ctrl2.error + ' results=' + JSON.stringify(ctrl2.results)
  );

  // Latest genuine error still surfaces
  const ctrl3 = new SearchController(async () => { throw new Error('503'); });
  await ctrl3.search('fail');
  __check('latest-error-reported', ctrl3.error === '503', 'error=' + ctrl3.error);
})();

for (const c of __cases) {
  console.log((c.pass ? '[PASS] ' : '[FAIL] ') + c.name + (!c.pass && c.detail ? ': ' + c.detail : ''));
}
if (__cases.some(c => !c.pass)) {
  throw new Error('Verification failed');
}
`,
  hints: [
   ['为每次 search 调用递增一个本地请求序号 seq = ++this.seq', 'Increment a request sequence token seq = ++this.seq per search call'],
   ['await 之后（包括 catch 分支）仅当 seq === this.seq 时才更新 results / error', 'After await (including catch), update results/error only if seq === this.seq'],
  ],
  rootCause: [
   '缺少单调递增的请求序号校验（或 AbortController），导致慢速旧请求的响应或异常在 await 返回后覆盖了最新状态。',
   'Missing request sequence token check (or AbortController) allowed slow stale responses/errors to overwrite newer state.',
  ],
  referenceCode: `class SearchController {
  query = '';
  results: string[] = [];
  error = '';
  private seq = 0;

  constructor(private fetcher: (q: string) => Promise<string[]>) {}

  async search(q: string): Promise<void> {
    const id = ++this.seq;
    this.query = q;
    this.error = '';
    try {
      const list = await this.fetcher(q);
      if (id !== this.seq) return;
      this.results = list;
    } catch (e) {
      if (id !== this.seq) return;
      this.error = e instanceof Error ? e.message : String(e);
    }
  }
}`,
 },
 {
  id: 'py-ctx-leak',
  lang: 'python',
  difficulty: '进阶',
  title: ['异步批处理：跨租户缓存串数据与并发失控', 'Async Batch: Tenant Cache Leak & Unbounded Concurrency'],
  tags: ['Python', 'asyncio', 'Concurrency'],
  symptoms: [
   ['租户 B 读取到租户 A 的配置缓存', '并发峰值超过 max_concurrency 限制'],
   ['Tenant B receives Tenant A cached values', 'Peak concurrency exceeds max_concurrency'],
  ],
  starterCode: `import asyncio

async def run_tenant_batch(tenant_id: str, keys: list[str], loader, max_concurrency: int = 2, cache={}):
    sem = asyncio.Semaphore(max_concurrency)

    async def load_one(k: str):
        if k in cache:
            return cache[k]
        val = await loader(tenant_id, k)
        cache[k] = val
        return val

    async with sem:
        return await asyncio.gather(*(load_one(k) for k in keys))`,
  buildVerifyCode: (userCode: string) => `${userCode}

import asyncio as _asyncio

async def _verify():
    active = 0
    peak = 0

    async def fake_loader(tid: str, key: str):
        nonlocal active, peak
        active += 1
        peak = max(peak, active)
        await _asyncio.sleep(0.02)
        active -= 1
        return f"{tid}:{key}"

    res_a = await run_tenant_batch("tenant_a", ["cfg", "quota", "flag"], fake_loader, max_concurrency=2)
    res_b = await run_tenant_batch("tenant_b", ["cfg", "quota"], fake_loader, max_concurrency=2)

    checks = [
        ("tenant-a-values", res_a == ["tenant_a:cfg", "tenant_a:quota", "tenant_a:flag"], f"got {res_a}"),
        ("tenant-isolation", res_b == ["tenant_b:cfg", "tenant_b:quota"], f"leaked {res_b}"),
        ("concurrency-bounded", peak <= 2, f"peak={peak} > 2"),
    ]
    for name, ok, detail in checks:
        print(f"[PASS] {name}" if ok else f"[FAIL] {name}: {detail}")
    if not all(ok for _, ok, _ in checks):
        raise SystemExit(1)

await _verify()
`,
  hints: [
   ['Python 可变默认参数 cache={} 在多次函数调用间共享，必须改为 cache=None 并在内部新建，或按 (tenant_id, k) 隔离', 'Mutable default cache={} is shared across calls; use cache=None or key by (tenant_id, k)'],
   ['async with sem 必须放在 load_one 内部包住 loader 调用，放在 gather 外层只限制了一次批任务而非单条请求', 'Place async with sem inside load_one around loader(), not outside asyncio.gather'],
  ],
  rootCause: [
   '1）默认参数 cache={} 在函数定义时只创建一次，导致跨租户缓存污染；2）async with sem 包在 gather 外面，导致内部并发任务完全不受信号量限制。',
   '1) Mutable default cache={} persists across calls and leaks tenant data; 2) Semaphore wrapped gather instead of each load_one task.',
  ],
  referenceCode: `import asyncio

async def run_tenant_batch(tenant_id: str, keys: list[str], loader, max_concurrency: int = 2, cache=None):
    sem = asyncio.Semaphore(max_concurrency)
    local_cache = {} if cache is None else cache

    async def load_one(k: str):
        cache_key = (tenant_id, k)
        if cache_key in local_cache:
            return local_cache[cache_key]
        async with sem:
            val = await loader(tenant_id, k)
            local_cache[cache_key] = val
            return val

    return await asyncio.gather(*(load_one(k) for k in keys))`,
 },
 {
  id: 'sql-refund-inflate',
  lang: 'sql',
  difficulty: '高阶',
  title: ['财务对账翻倍：多表 1:N JOIN 笛卡尔膨胀', 'SQL Reconciliation: 1:N Multi-Join Inflation'],
  tags: ['MySQL', 'SQL', 'JOIN'],
  symptoms: [
   ['商户 GMV 与退款总额在多明细订单下被成倍放大', '无退款订单不能丢失'],
   ['GMV and refund totals inflate on multi-item orders', 'Zero-refund orders must remain included'],
  ],
  starterCode: `SELECT
  o.merchant_id,
  SUM(oi.amount) AS gmv,
  COALESCE(SUM(r.amount), 0) AS refund_total
FROM orders o
LEFT JOIN order_items oi ON oi.order_id = o.id
LEFT JOIN refunds r ON r.order_id = o.id
GROUP BY o.merchant_id
ORDER BY o.merchant_id;`,
  buildVerifyCode: (userCode: string) => {
   let clean = '';
   try {
    clean = sanitizeSqlSelect(userCode);
   } catch (e) {
    return `SELECT '${e instanceof Error ? e.message : 'Invalid SQL'}' AS error;\nCREATE TABLE __fail(x INT CHECK(x=1));\nINSERT INTO __fail VALUES(0);`;
   }
   return `
CREATE TABLE orders (id INT PRIMARY KEY, merchant_id VARCHAR(20));
CREATE TABLE order_items (id INT PRIMARY KEY, order_id INT, amount INT);
CREATE TABLE refunds (id INT PRIMARY KEY, order_id INT, amount INT);

INSERT INTO orders VALUES (1, 'm1'), (2, 'm1'), (3, 'm2');
INSERT INTO order_items VALUES (10, 1, 200), (11, 1, 100), (12, 2, 100), (13, 3, 150), (14, 3, 100);
INSERT INTO refunds VALUES (20, 1, 30), (21, 1, 20), (22, 3, 40);

CREATE TEMP TABLE actual AS
${clean};

SELECT * FROM actual;

SELECT
  CASE WHEN EXISTS (SELECT 1 FROM actual WHERE merchant_id='m1' AND gmv=400 AND refund_total=50)
       THEN '[PASS] m1-reconciled'
       ELSE '[FAIL] m1-reconciled: expected gmv=400, refund_total=50'
  END AS case_1,
  CASE WHEN EXISTS (SELECT 1 FROM actual WHERE merchant_id='m2' AND gmv=250 AND refund_total=40)
       THEN '[PASS] m2-reconciled'
       ELSE '[FAIL] m2-reconciled: expected gmv=250, refund_total=40'
  END AS case_2,
  CASE WHEN (SELECT COUNT(*) FROM actual) = 2
       THEN '[PASS] row-count'
       ELSE '[FAIL] row-count: expected 2 merchants'
  END AS case_3;

CREATE TEMP TABLE __assert_ok (ok INT CHECK(ok = 1));
INSERT INTO __assert_ok
SELECT CASE WHEN
  EXISTS (SELECT 1 FROM actual WHERE merchant_id='m1' AND gmv=400 AND refund_total=50)
  AND EXISTS (SELECT 1 FROM actual WHERE merchant_id='m2' AND gmv=250 AND refund_total=40)
  AND (SELECT COUNT(*) FROM actual) = 2
THEN 1 ELSE 0 END;
`;
  },
  hints: [
   ['orders 同时 LEFT JOIN 两张 1:N 子表会先形成 N×M 笛卡尔积再做 SUM', 'Joining two 1:N child tables directly creates an N×M Cartesian product before SUM'],
   ['先分别按 order_id 或 merchant_id 预聚合 order_items 和 refunds（CTE 或子查询），再 JOIN', 'Pre-aggregate order_items and refunds separately in CTEs/subqueries before joining'],
  ],
  rootCause: [
   '同级对多张一对多明细表执行 LEFT JOIN，使同一订单的明细行与退款行两两组合膨胀；应先按订单或商户维度分别聚合后再关联。',
   'Joining multiple 1:N tables at the same grain multiplies rows (N×M). Aggregate each child table independently first.',
  ],
  referenceCode: `WITH item_agg AS (
  SELECT o.merchant_id, COALESCE(SUM(oi.amount), 0) AS gmv
  FROM orders o
  LEFT JOIN order_items oi ON oi.order_id = o.id
  GROUP BY o.merchant_id
),
refund_agg AS (
  SELECT o.merchant_id, COALESCE(SUM(r.amount), 0) AS refund_total
  FROM orders o
  LEFT JOIN refunds r ON r.order_id = o.id
  GROUP BY o.merchant_id
)
SELECT
  i.merchant_id,
  i.gmv,
  COALESCE(r.refund_total, 0) AS refund_total
FROM item_agg i
LEFT JOIN refund_agg r ON r.merchant_id = i.merchant_id
ORDER BY i.merchant_id;`,
 },
 {
  id: 'py-token-burst',
  lang: 'python',
  difficulty: '进阶',
  title: ['限流器失效：令牌桶上限溢出与负数透支', 'Rate Limiter: Token Overflow & Negative Overdraft'],
  tags: ['Python', 'Rate Limit', 'Backend'],
  symptoms: [
   ['长期空闲后令牌数突破 capacity 放行超额突发流量', 'cost 大于剩余令牌时仍错误扣成负数'],
   ['Idle refill exceeds capacity', 'Requests with cost > tokens overdraft into negative balance'],
  ],
  starterCode: `class TokenBucket:
    def __init__(self, capacity: float, rate_per_sec: float):
        self.capacity = float(capacity)
        self.rate = float(rate_per_sec)
        self.tokens = float(capacity)
        self.last_ts = 0.0

    def allow(self, now: float, cost: float = 1.0) -> bool:
        elapsed = now - self.last_ts
        self.tokens = self.tokens + elapsed * self.rate
        self.last_ts = now
        self.tokens -= cost
        return self.tokens >= 0`,
  buildVerifyCode: (userCode: string) => `${userCode}

b = TokenBucket(capacity=5, rate_per_sec=1.0)
c1 = all(b.allow(0.0) for _ in range(5))
c2 = not b.allow(0.0)
c3 = not b.allow(0.5)  # only 0.5 tokens available, must reject cost=1
c4 = b.allow(1.5)      # 0.5 + 1.0 = 1.5 -> consume 1.0, 0.5 left

b2 = TokenBucket(capacity=3, rate_per_sec=2.0)
b2.allow(0.0, cost=3)  # empty
b2.allow(100.0, cost=0)  # idle 100s -> capped at 3
c5 = b2.allow(100.0, cost=3) and (not b2.allow(100.0, cost=1))

checks = [
    ("initial-capacity-allowed", c1, "failed initial 5 requests"),
    ("empty-bucket-rejected", c2, "allowed 6th request"),
    ("no-negative-overdraft", c3, "overdrafted below zero"),
    ("rejected-call-preserves-tokens", c4, "rejected request consumed partial tokens"),
    ("refill-capped-at-capacity", c5, "tokens exceeded capacity after idle time"),
]
for name, ok, detail in checks:
    print(f"[PASS] {name}" if ok else f"[FAIL] {name}: {detail}")
if not all(ok for _, ok, _ in checks):
    raise SystemExit(1)
`,
  hints: [
   ['补充令牌时必须用 min(self.capacity, ...) 封顶，并处理 elapsed < 0 的时钟回拨保护', 'Clamp refilled tokens with min(self.capacity, ...) and guard elapsed >= 0'],
   ['先判断 self.tokens < cost 直接 return False，不能先扣减再判断', 'Check self.tokens < cost and return False BEFORE deducting cost'],
  ],
  rootCause: [
   '1）补充令牌未用 capacity 封顶；2）先执行扣减再判断是否 >= 0，导致被拒绝的请求依然白扣了桶内剩余令牌，甚至让后继请求继续消费。',
   '1) Missing min(capacity, ...) clamp; 2) Deducting before checking drained tokens on rejected requests.',
  ],
  referenceCode: `class TokenBucket:
    def __init__(self, capacity: float, rate_per_sec: float):
        self.capacity = float(capacity)
        self.rate = float(rate_per_sec)
        self.tokens = float(capacity)
        self.last_ts = 0.0

    def allow(self, now: float, cost: float = 1.0) -> bool:
        elapsed = max(0.0, now - self.last_ts)
        self.tokens = min(self.capacity, self.tokens + elapsed * self.rate)
        self.last_ts = now
        if self.tokens < cost:
            return False
        self.tokens -= cost
        return True`,
 },
 {
  id: 'sql-topn-ties',
  lang: 'sql',
  difficulty: '进阶',
  title: ['报表漏人：并列 Top2 丢失与 NOT IN NULL 陷阱', 'SQL Top-N: Tie Loss & NOT IN (NULL) Trap'],
  tags: ['MySQL', 'Window Function', 'NULL'],
  symptoms: [
   ['同部门并列第二高薪员工被漏掉', '加入离职黑名单过滤后整张报表返回 Empty set'],
   ['Tied 2nd highest earners are dropped', 'NOT IN subquery with NULL returns 0 rows'],
  ],
  starterCode: `WITH ranked AS (
  SELECT
    dept_id,
    name,
    salary,
    ROW_NUMBER() OVER (PARTITION BY dept_id ORDER BY salary DESC) AS rn
  FROM employees
  WHERE id NOT IN (SELECT emp_id FROM blacklist)
)
SELECT dept_id, name, salary
FROM ranked
WHERE rn <= 2
ORDER BY dept_id, salary DESC, name;`,
  buildVerifyCode: (userCode: string) => {
   let clean = '';
   try {
    clean = sanitizeSqlSelect(userCode);
   } catch (e) {
    return `SELECT '${e instanceof Error ? e.message : 'Invalid SQL'}' AS error;\nCREATE TABLE __fail(x INT CHECK(x=1));\nINSERT INTO __fail VALUES(0);`;
   }
   return `
CREATE TABLE employees (id INT PRIMARY KEY, dept_id INT, name VARCHAR(30), salary INT);
CREATE TABLE blacklist (id INT PRIMARY KEY, emp_id INT);

INSERT INTO employees VALUES
  (1, 10, 'Alice', 300),
  (2, 10, 'Bob', 200),
  (3, 10, 'Carol', 200),
  (4, 10, 'Dave', 100),
  (5, 20, 'Eve', 400);
INSERT INTO blacklist VALUES (1, 4), (2, NULL);

CREATE TEMP TABLE actual AS
${clean};

SELECT * FROM actual;

SELECT
  CASE WHEN (SELECT COUNT(*) FROM actual) = 4
       THEN '[PASS] ties-and-null-safe'
       ELSE '[FAIL] ties-and-null-safe: expected 4 rows (Alice,Bob,Carol,Eve)'
  END AS case_1,
  CASE WHEN EXISTS (SELECT 1 FROM actual WHERE name='Carol') AND NOT EXISTS (SELECT 1 FROM actual WHERE name='Dave')
       THEN '[PASS] tie-included-blacklist-excluded'
       ELSE '[FAIL] tie-included-blacklist-excluded'
  END AS case_2;

CREATE TEMP TABLE __assert_ok (ok INT CHECK(ok = 1));
INSERT INTO __assert_ok
SELECT CASE WHEN
  (SELECT COUNT(*) FROM actual) = 4
  AND EXISTS (SELECT 1 FROM actual WHERE name='Carol')
  AND NOT EXISTS (SELECT 1 FROM actual WHERE name='Dave')
THEN 1 ELSE 0 END;
`;
  },
  hints: [
   ['SQL 中 x NOT IN (..., NULL) 会评估为 UNKNOWN，导致整条 WHERE 永远不成立，改用 NOT EXISTS', 'x NOT IN (..., NULL) evaluates to UNKNOWN; replace with NOT EXISTS'],
   ['并列排名保留第 2 名所有同薪员工应使用 DENSE_RANK() 而不是 ROW_NUMBER()', 'Use DENSE_RANK() instead of ROW_NUMBER() to keep all tied top-2 earners'],
  ],
  rootCause: [
   '1）子查询含 NULL 时 NOT IN 返回 UNKNOWN 导致零结果，应改为 NOT EXISTS 或过滤 IS NOT NULL；2）ROW_NUMBER 会把同分随机截断，并列 Top-N 需用 DENSE_RANK。',
   '1) NOT IN with NULL evaluates to UNKNOWN (use NOT EXISTS); 2) ROW_NUMBER breaks ties arbitrarily (use DENSE_RANK).',
  ],
  referenceCode: `WITH ranked AS (
  SELECT
    e.dept_id,
    e.name,
    e.salary,
    DENSE_RANK() OVER (PARTITION BY e.dept_id ORDER BY e.salary DESC) AS rn
  FROM employees e
  WHERE NOT EXISTS (
    SELECT 1 FROM blacklist b WHERE b.emp_id = e.id
  )
)
SELECT dept_id, name, salary
FROM ranked
WHERE rn <= 2
ORDER BY dept_id, salary DESC, name;`,
 },
 {
  id: 'go-fanout-leak',
  lang: 'go',
  difficulty: '高阶',
  title: ['服务雪崩：扇出协程泄漏与上下文未取消', 'Go Fan-out: Goroutine Leak on Early Return'],
  tags: ['Go', 'Goroutine', 'Context'],
  symptoms: [
   ['任一下游失败提前返回后，其余协程永久阻塞导致内存持续上涨', '未通过 cancel() 通知慢下游中止'],
   ['Remaining goroutines block forever after early error return', 'Slow downstreams are not cancelled promptly'],
  ],
  starterCode: `package main

import (
	"context"
	"errors"
	"fmt"
	"runtime"
	"time"
)

func fetchAll(ctx context.Context, tasks []func(context.Context) (int, error)) ([]int, error) {
	errCh := make(chan error)
	resCh := make(chan int)
	for _, fn := range tasks {
		go func(f func(context.Context) (int, error)) {
			v, err := f(ctx)
			if err != nil {
				errCh <- err
				return
			}
			resCh <- v
		}(fn)
	}
	out := make([]int, 0, len(tasks))
	for range tasks {
		select {
		case err := <-errCh:
			return nil, err
		case v := <-resCh:
			out = append(out, v)
		}
	}
	return out, nil
}`,
  buildVerifyCode: (userCode: string) => {
   const stripped = userCode
    .replace(/^\s*package\s+\w+\s*/m, '')
    .replace(/"fmt"\s*/g, '')
    .replace(/"runtime"\s*/g, '');
   return `package main

import (
	"context"
	"errors"
	"fmt"
	"runtime"
	"time"
)

${stripped.replace(/import\s*\([\s\S]*?\)/m, match => {
  // Strip duplicate top-level import block if user kept standard imports
  return '';
 })}

func main() {
	baseG := runtime.NumGoroutine()
	tasks := []func(context.Context) (int, error){
		func(ctx context.Context) (int, error) {
			return 0, errors.New("downstream boom")
		},
		func(ctx context.Context) (int, error) {
			<-ctx.Done()
			return 0, ctx.Err()
		},
		func(ctx context.Context) (int, error) {
			select {
			case <-time.After(80 * time.Millisecond):
				return 42, nil
			case <-ctx.Done():
				return 0, ctx.Err()
			}
		},
	}
	_, err := fetchAll(context.Background(), tasks)
	time.Sleep(120 * time.Millisecond)
	afterG := runtime.NumGoroutine()

	pass1 := err != nil
	pass2 := afterG <= baseG+1

	okTasks := []func(context.Context) (int, error){
		func(ctx context.Context) (int, error) { return 10, nil },
		func(ctx context.Context) (int, error) { return 20, nil },
	}
	vals, err2 := fetchAll(context.Background(), okTasks)
	pass3 := err2 == nil && len(vals) == 2 && (vals[0]+vals[1] == 30)

	fmt.Printf("%s error-returned\\n", map[bool]string{true: "[PASS]", false: "[FAIL]"}[pass1])
	fmt.Printf("%s no-goroutine-leak (before=%d after=%d)\\n", map[bool]string{true: "[PASS]", false: "[FAIL]"}[pass2], baseG, afterG)
	fmt.Printf("%s happy-path-sum\\n", map[bool]string{true: "[PASS]", false: "[FAIL]"}[pass3])
	if !pass1 || !pass2 || !pass3 {
		panic("verification failed")
	}
}
`;
  },
  hints: [
   ['给 errCh 和 resCh 设置容量为 len(tasks) 的缓冲区，防止提前返回后发送方永久阻塞', 'Buffer errCh and resCh with capacity len(tasks) so workers never block on send'],
   ['使用 context.WithCancel(ctx) 并在函数返回时 defer cancel()，通知慢下游立即退出', 'Derive a cancellable sub-context with defer cancel() to stop remaining workers'],
  ],
  rootCause: [
   '无缓冲 channel 在主协程遇到首个错误 return 后再无接收者，导致其余子协程发送结果或错误时永久挂起泄漏；同时未派生可取消子 context 及时中止慢任务。',
   'Unbuffered channels leak all remaining goroutines after an early return, and missing WithCancel keeps slow workers running.',
  ],
  referenceCode: `package main

import (
	"context"
	"errors"
	"fmt"
	"runtime"
	"time"
)

func fetchAll(ctx context.Context, tasks []func(context.Context) (int, error)) ([]int, error) {
	subCtx, cancel := context.WithCancel(ctx)
	defer cancel()

	errCh := make(chan error, len(tasks))
	resCh := make(chan int, len(tasks))
	for _, fn := range tasks {
		go func(f func(context.Context) (int, error)) {
			v, err := f(subCtx)
			if err != nil {
				errCh <- err
				return
			}
			resCh <- v
		}(fn)
	}
	out := make([]int, 0, len(tasks))
	for range tasks {
		select {
		case err := <-errCh:
			return nil, err
		case v := <-resCh:
			out = append(out, v)
		}
	}
	return out, nil
}`,
 },
];
