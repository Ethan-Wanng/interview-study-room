import type {AiLevel} from '../journey';

// MySQL 与关系型数据库 · 专家（第 10–12 关）：三日志与 WAL → 主从复制与读写分离 → 归档、分库分表与雪花 ID。
export const dbWalLogs:AiLevel={
 id:'db-wal-logs',
 title:'MySQL 内核三日志：undo、redo、binlog 与崩溃恢复',
 summary:'WAL 预写日志、undo/redo/binlog 职责、两阶段提交与双 1 刷盘参数',
 lessons:[
  {
   title:'WAL：为什么不直接把数据页写回磁盘',
   body:'一个事务修改可能散落在磁盘各个随机位置的 16KB 数据页上，直接随机写盘非常慢。\n数据库普遍采用 WAL（Write-Ahead Logging，预写日志）：提交事务时先把“改了什么”顺序追加进日志并刷盘，内存里的脏页稍后再批量刷回磁盘。顺序追加比随机写快几十倍，断电后还能靠日志恢复。',
  },
  {
   title:'undo log 与 redo log：一个管“后悔”，一个管“持久”',
   body:'这两种日志都由 InnoDB 引擎维护：\n一、undo log（回滚日志）：逻辑日志，记录修改前的旧值（比如余额原来是 100）。有两个作用：事务失败时按它回滚（保证原子性 A），以及串起多版本链供 MVCC 快照读；\n二、redo log（重做日志）：物理日志，记录“哪个数据页的哪个偏移量改成了什么”。保证持久性（D）：只要事务提交时 redo log 落盘，即使脏页还没刷盘就断电，重启后重放 redo log 就能补回来。\nredo log 固定大小循环写入，不能覆盖“对应脏页还没刷盘”的那段日志。',
  },
  {
   title:'binlog 与两阶段提交：让引擎和复制说法一致',
   body:'binlog 是 MySQL Server 层写的逻辑变更日志（所有引擎通用），按文件不断追加，用来做主从复制和按时间点恢复（全量备份 + binlog 回放）。格式推荐用 ROW（记录每一行变更前后的值）。\n为什么提交要分“两阶段提交”？\n如果先写完 redo log、没写 binlog 就崩溃：主库重启靠 redo 恢复了这条记录，但 binlog 里没有，从库就永久少了一条数据！反之先写 binlog 后崩溃，从库多了一条而主库没有。\n两阶段提交步骤：redo log 先写入 prepare 状态 → 写 binlog 并刷盘 → redo log 改为 commit 状态。崩溃恢复时只要发现 redo 处于 prepare，就去查 binlog 完整与否，决定提交还是回滚。',
  },
  {
   title:'双 1 刷盘参数：数据安全与吞吐的权衡',
   body:'写入操作系统文件还留在 OS Page Cache 里，必须调用 fsync 才能真落盘：\n一、innodb_flush_log_at_trx_commit：1 = 每次提交都把 redo log fsync 落盘（最安全）；2 = 只写 OS 缓存每秒刷盘；0 = 每秒写并刷盘；\n二、sync_binlog：1 = 每次提交都把 binlog fsync 落盘；0 = 交给 OS；N = 每 N 次提交刷一次。\n金融、交易、订单等核心业务必配“双 1”（两个都设为 1）；日志/统计允许丢最近 1 秒数据时可调大换更高吞吐。',
   code:`SHOW VARIABLES LIKE 'innodb_flush_log_at_trx_commit';
SHOW VARIABLES LIKE 'sync_binlog';`,
   explain:[
    {at:'SHOW VARIABLES LIKE \'innodb_flush_log_at_trx_commit\';',text:'检查 redo log 刷盘策略（1 为每次提交同步落盘）。'},
    {at:'SHOW VARIABLES LIKE \'sync_binlog\';',text:'检查 binlog 刷盘策略（1 为每次提交同步落盘）。'},
   ],
  },
  {
   title:'自己动手写：模拟 WAL 崩溃恢复（含未提交丢弃）',
   body:'按你选的语言补全下面的 WAL 恢复器：日志里混杂了已提交（COMMIT）和崩溃前未提交的 SET 记录，在重启重放时只把已提交事务真正应用到磁盘页上，未提交的予以丢弃。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 recover 函数，仅当读到 COMMIT 记录时才将暂存的修改应用到 pages，未提交的丢弃。',
       '在操场运行确认输出为 A=70, B=30（第二个未提交事务 A=0 被丢弃）。',
      ],
      expect:'recovered: map[A:70 B:30]',
     },
     code:`package main

import "fmt"

type LogRec struct {
	Op  string // "SET" or "COMMIT"
	Key string
	Val int
}

func recoverWAL(pages map[string]int, wal []LogRec) {
	var pending []LogRec
	// TODO：遍历 wal，遇到 SET 放入 pending；遇到 COMMIT 把 pending 应用到 pages 并清空 pending
	_ = pending
}

func main() {
	pages := map[string]int{"A": 100, "B": 0}
	wal := []LogRec{
		{Op: "SET", Key: "A", Val: 70}, {Op: "SET", Key: "B", Val: 30}, {Op: "COMMIT"},
		{Op: "SET", Key: "A", Val: 0},
	}
	recoverWAL(pages, wal)
	fmt.Println("recovered:", pages)
}`,
     explain:[
      {at:'package main',to:'Val int',text:'定义日志记录结构（SET 变更或 COMMIT 提交标记）。'},
      {at:'func recoverWAL(pages map[string]int, wal []LogRec) {',to:'}',text:'TODO：实现按 COMMIT 边界重放已提交变更的恢复逻辑。'},
      {at:'func main() {',to:'fmt.Println("recovered:", pages)',text:'构造一笔已提交转账和一笔崩溃前未提交修改，运行验证恢复结果。'},
     ],
     solution:{
      code:`package main

import "fmt"

type LogRec struct {
	Op  string // "SET" or "COMMIT"
	Key string
	Val int
}

func recoverWAL(pages map[string]int, wal []LogRec) {
	var pending []LogRec
	for _, r := range wal {
		if r.Op == "SET" {
			pending = append(pending, r)
		} else if r.Op == "COMMIT" {
			for _, p := range pending {
				pages[p.Key] = p.Val
			}
			pending = nil
		}
	}
}

func main() {
	pages := map[string]int{"A": 100, "B": 0}
	wal := []LogRec{
		{Op: "SET", Key: "A", Val: 70}, {Op: "SET", Key: "B", Val: 30}, {Op: "COMMIT"},
		{Op: "SET", Key: "A", Val: 0},
	}
	recoverWAL(pages, wal)
	fmt.Println("recovered:", pages)
}`,
      explain:[
       {at:'package main',to:'Val int',text:'导入标准库并定义 WAL 记录结构。'},
       {at:'func recoverWAL(',to:'var pending []LogRec',text:'pending 暂存当前尚未看到 COMMIT 的修改。'},
       {at:'for _, r := range wal {',to:'pending = append(pending, r)',text:'扫描到 SET 时先放入暂存队列。'},
       {at:'} else if r.Op == "COMMIT" {',to:'pending = nil',text:'只有遇到 COMMIT 才把该事务所有修改写回数据页，循环结束留在 pending 里的未提交操作自动丢弃。'},
       {at:'func main() {',to:'fmt.Println("recovered:", pages)',text:'验证崩溃后已提交账目恢复、未提交修改被回滚。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 recoverWAL：暂存 SET 记录，仅在遇到 COMMIT 时写入 pages。',
       '在操场运行校验输出。',
      ],
      expect:'recovered: {A=70, B=30}',
     },
     code:`import java.util.*;

public class Main {
    record LogRec(String op, String key, int val) {}

    static void recoverWAL(Map<String, Integer> pages, List<LogRec> wal) {
        List<LogRec> pending = new ArrayList<>();
        // TODO：扫描 wal，遇到 SET 放入 pending；遇到 COMMIT 将 pending 应用到 pages 并清空
    }

    public static void main(String[] args) {
        Map<String, Integer> pages = new LinkedHashMap<>(Map.of("A", 100, "B", 0));
        List<LogRec> wal = List.of(
            new LogRec("SET", "A", 70), new LogRec("SET", "B", 30), new LogRec("COMMIT", "", 0),
            new LogRec("SET", "A", 0)
        );
        recoverWAL(pages, wal);
        System.out.println("recovered: " + pages);
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'record LogRec(String op, String key, int val) {}',text:'定义 WAL 记录。'},
      {at:'static void recoverWAL(',to:'// TODO：扫描 wal',text:'TODO：完成基于 COMMIT 标记的重放恢复。'},
      {at:'public static void main(String[] args) {',to:'System.out.println("recovered: " + pages);',text:'验证已提交事务恢复且未提交部分丢弃。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    record LogRec(String op, String key, int val) {}

    static void recoverWAL(Map<String, Integer> pages, List<LogRec> wal) {
        List<LogRec> pending = new ArrayList<>();
        for (LogRec r : wal) {
            if ("SET".equals(r.op())) {
                pending.add(r);
            } else if ("COMMIT".equals(r.op())) {
                for (LogRec p : pending) {
                    pages.put(p.key(), p.val());
                }
                pending.clear();
            }
        }
    }

    public static void main(String[] args) {
        Map<String, Integer> pages = new LinkedHashMap<>(Map.of("A", 100, "B", 0));
        List<LogRec> wal = List.of(
            new LogRec("SET", "A", 70), new LogRec("SET", "B", 30), new LogRec("COMMIT", "", 0),
            new LogRec("SET", "A", 0)
        );
        recoverWAL(pages, wal);
        System.out.println("recovered: " + pages);
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'record LogRec(String op, String key, int val) {}',text:'引入集合并定义日志结构。'},
       {at:'static void recoverWAL(',to:'pending.clear();',text:'扫描 WAL：遇到 SET 暂存，遇到 COMMIT 才正式写回内存页并清空暂存。'},
       {at:'public static void main(String[] args) {',to:'System.out.println("recovered: " + pages);',text:'测试运行并输出恢复后的页面数据。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 recover_wal 函数：只重放有 COMMIT 标记的修改，舍弃未提交部分。',
       '在操场运行校验输出。',
      ],
      expect:'recovered: {\'A\': 70, \'B\': 30}',
     },
     code:`def recover_wal(pages: dict, wal: list):
    pending = []
    # TODO：遍历 wal，SET 暂存进 pending，COMMIT 时写回 pages 并清空 pending

pages = {"A": 100, "B": 0}
wal = [("SET", "A", 70), ("SET", "B", 30), ("COMMIT", None, None), ("SET", "A", 0)]
recover_wal(pages, wal)
print("recovered:", pages)`,
     explain:[
      {at:'def recover_wal(pages: dict, wal: list):',to:'pending = []',text:'TODO：补全 WAL 崩溃恢复逻辑。'},
      {at:'pages = {"A": 100, "B": 0}',to:'print("recovered:", pages)',text:'测试一笔已提交与一笔未提交事务的恢复效果。'},
     ],
     solution:{
      code:`def recover_wal(pages: dict, wal: list):
    pending = []
    for op, k, v in wal:
        if op == "SET":
            pending.append((k, v))
        elif op == "COMMIT":
            for pk, pv in pending:
                pages[pk] = pv
            pending.clear()

pages = {"A": 100, "B": 0}
wal = [("SET", "A", 70), ("SET", "B", 30), ("COMMIT", None, None), ("SET", "A", 0)]
recover_wal(pages, wal)
print("recovered:", pages)`,
      explain:[
       {at:'def recover_wal(pages: dict, wal: list):',to:'pending = []',text:'初始化未提交暂存列表。'},
       {at:'for op, k, v in wal:',to:'pending.clear()',text:'遇到 SET 暂存，遇到 COMMIT 将这一组修改应用到 pages，没遇到 COMMIT 的留到最后被丢弃。'},
       {at:'pages = {"A": 100, "B": 0}',to:'print("recovered:", pages)',text:'运行验证结果。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'db-wal-logs-1',
   q:'MySQL 突然断电重启，把已提交但还没刷进磁盘数据页的修改补回来，靠的是哪种日志？',
   options:['redo log','undo log','binlog','slow log'],
   why:['','undo log 存旧值用来回滚未提交事务及提供 MVCC 版本。','binlog 主要用于主从复制和按时间点恢复。','slow log 记录耗时超阈值的 SQL。'],
   answer:0,
   explain:'redo log 记录数据页的物理修改，确保事务提交后的数据即使遇到断电也不会丢失（持久性）。',
   interview:'q-f53de83dacee392c',
  },
  {
   id:'db-wal-logs-2',
   q:'MySQL 提交事务时使用“两阶段提交”协调 redo log 和 binlog，它解决的核心问题是？',
   options:['加快普通 SELECT 的索引查询','防止主库与从库数据不一致','自动压缩历史归档大表体积','替代事务执行过程中的行级锁'],
   why:['两阶段提交只发生在事务提交写日志阶段，不加速查询。','','压缩归档和两阶段提交无关。','两阶段提交不替代锁机制。'],
   answer:1,
   explain:'如果一份日志写成功另一份失败时崩溃，会导致主库恢复结果和从库通过 binlog 重放出的结果不一致。',
  },
  {
   id:'db-wal-logs-3',
   type:'multi',
   q:'关于 binlog 和 redo log 的区别，下面哪些描述正确？（多选）',
   options:['binlog 属于 Server 层，redo 属于 InnoDB','redo log 固定大小循环写，binlog 追加写','redo log 是物理页日志，binlog 是逻辑日志','redo log 用于主从复制，binlog 仅用于回滚'],
   why:['','','','主从复制靠的是 binlog，回滚靠的是 undo log，redo log 负责崩溃恢复。'],
   answers:[0,1,2],
   explain:'记清三日志分工：undo（回滚+MVCC）、redo（InnoDB 物理持久性）、binlog（Server 层逻辑复制与 PITR）。',
  },
  {
   id:'db-wal-logs-4',
   type:'judge',
   q:'undo log 只用于事务主动 ROLLBACK 回滚，在事务提交之后就没有任何作用了。',
   answer:false,
   explain:'正在运行的其他长事务如果还需要通过 MVCC 读旧版本快照，undo log 版本链就不能马上清理（由 purge 线程延后清理）。',
  },
  {
   id:'db-wal-logs-5',
   type:'fill',
   q:'强一致性交易场景常配“双 1”：innodb_flush_log_at_trx_commit=1 以及 sync_____=1。',
   accepted:['binlog'],
   explain:'两个参数都设为 1，保证每次事务提交时 redo log 和 binlog 都调用 fsync 刷入磁盘。',
   interview:'q-51bd3b77aa3fb0b1',
  },
  {
   id:'db-wal-logs-6',
   q:'线上误删了一张核心表的全部数据（没有加 WHERE），最可靠的恢复方式是？',
   options:['靠循环覆盖的 redo log 重放','全量备份加 binlog 按点回放','调大连接池并重启 MySQL','把隔离级别临时改读未提交'],
   why:['redo log 是物理循环日志，已提交的 DELETE 也会被保留下来无法撤销误操作。','','重启不会还原已提交的删除操作。','隔离级别无法找回已删除提交的数据。'],
   answer:1,
   explain:'按时间点恢复（PITR）依赖于最近一次全量备份加上期间完整的 binlog（配合 binlog2sql 等工具跳过误操作那条事件）。',
  },
  {
   id:'db-wal-logs-7',
   type:'judge',
   q:'WAL（预写日志）之所以比每次提交直接写脏页快，主要是因为日志写盘是顺序追加，而数据页修改分散在磁盘各处属于随机 I/O。',
   answer:true,
   explain:'把随机写转化为顺序追加写，再后台批量合并刷脏页，是主流存储引擎高性能的共同秘密。',
  },
  {
   id:'db-wal-logs-8',
   type:'code',
   q:'请实现两阶段崩溃恢复判定函数 resolvePreparedTx：当发现某事务的 redo 状态为 "prepare" 时，检查该事务 ID 是否完整存在于 binlog 集合中，决定最终是返回 "COMMIT" 还是 "ROLLBACK"（如果 redo 已是 "commit" 直接返回 "COMMIT"）。',
   code:`// TODO: 实现两阶段崩溃恢复判定逻辑`,
   reference:`func resolvePreparedTx(redoState string, txID int64, committedBinlog map[int64]bool) string {
	if redoState == "commit" {
		return "COMMIT"
	}
	if redoState == "prepare" && committedBinlog[txID] {
		return "COMMIT"
	}
	return "ROLLBACK"
}`,
   references:{
    go:`func resolvePreparedTx(redoState string, txID int64, committedBinlog map[int64]bool) string {
	if redoState == "commit" {
		return "COMMIT"
	}
	if redoState == "prepare" && committedBinlog[txID] {
		return "COMMIT"
	}
	return "ROLLBACK"
}`,
    java:`String resolvePreparedTx(String redoState, long txId, Set<Long> committedBinlog) {
    if ("commit".equals(redoState)) {
        return "COMMIT";
    }
    if ("prepare".equals(redoState) && committedBinlog.contains(txId)) {
        return "COMMIT";
    }
    return "ROLLBACK";
}`,
    python:`def resolve_prepared_tx(redo_state: str, tx_id: int, committed_binlog: set[int]) -> str:
    if redo_state == "commit":
        return "COMMIT"
    if redo_state == "prepare" and tx_id in committed_binlog:
        return "COMMIT"
    return "ROLLBACK"`,
   },
   points:[
    'redoState 为 commit 时直接返回 COMMIT',
    'redoState 为 prepare 且 txID 在 binlog 中存在时返回 COMMIT',
    '其他情况（prepare 且 binlog 无记录）返回 ROLLBACK',
   ],
   explain:'两阶段恢复核心准则：以 binlog 是否落盘完整作为崩溃瞬间决定提交或回滚的依据。',
  },
 ],
};

export const dbReplication:AiLevel={
 id:'db-replication',
 title:'主从复制、读写分离与延迟治理',
 summary:'binlog 复制链路、半同步与并行复制、延迟原因以及写后必读主库路由',
 lessons:[
  {
   title:'主从复制的三步流程：一个线程拉，一个线程重放',
   body:'当单台数据库扛不住大量读请求时，通常架设一主多从（写走主库，读分摊到从库）：\n一、主库提交事务写 binlog；\n二、从库启动 I/O 线程连主库，把新产生的 binlog 拉回来写进自己的 relay log（中继日志）；\n三、从库 SQL 线程读取 relay log，重放修改。\n默认是异步复制：主库提交不等从库，吞吐最高但主库刚写完掉盘可能丢几条未同步；金融级可选半同步复制：主库至少等一个从库收到并写入 relay log 才返回成功。',
   code:`SHOW REPLICA STATUS\\G`,
   explain:[
    {at:'SHOW REPLICA STATUS\\G',text:'在从库查看复制健康度：重点看 Replica_IO_Running、Replica_SQL_Running 是否均为 Yes，以及 Seconds_Behind_Source 落后秒数。'},
   ],
  },
  {
   title:'从库延迟为什么会飙到几十秒，怎么治',
   body:'从库复制延迟突然涨高，最常见三个元凶：\n一、主库跑了大事务（例如一条 DELETE 删 500 万行，主库跑 5 分钟，从库重放也要 5 分钟，后续修改全排队）；\n二、从库单线程重放或机器配置比主库差；\n三、从库本身接了太多繁重的后台统计查询。\n治理手段：把大事务拆成每批 1000 行的小批次循环执行；开启从库多线程并行复制（replica_parallel_workers > 1）；统计报表走单独的分析从库。',
  },
  {
   title:'写后马上读不到：“读己之写”问题怎么解决',
   body:'经典线上 Bug：用户修改昵称或刚下单成功，页面立刻跳转详情页发 GET 请求，结果被路由到还没同步完的从库，用户看到旧昵称甚至“订单不存在”！\n应用层三种常用解法：\n一、关键链路写后直接走主库读（例如刚提交完写操作，在请求上下文或 Redis 里给该用户记一个 3 秒的“写后走主”标记）；\n二、写接口在响应里直接返回最新数据给前端展示，不立即回查；\n三、要求极强一致性的校验（如扣款前查余额）永远固定走主库。',
  },
  {
   title:'自己动手写：实现带“写后走主”标记的读写分离路由器',
   body:'按你选的语言补全下面的 DBRouter：写操作永远路由到主库并记录该 userID 的最近写入时间；读操作在“写入后短窗口内”强制走主库，过了窗口再轮询分发给从库。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 PickReadNode：若当前时间与用户最后写入时间差 < stickyMs，返回 "master"，否则轮询返回从库名称。',
       '在操场运行校验输出。',
      ],
      expect:'刚写完读 -> master\n过窗口后读 -> replica-1, replica-2',
     },
     code:`package main

import "fmt"

type Router struct {
	replicas  []string
	lastWrite map[int]int64
	stickyMs  int64
	rr        int
}

func (r *Router) MarkWrite(userID int, nowMs int64) {
	r.lastWrite[userID] = nowMs
}

func (r *Router) PickReadNode(userID int, nowMs int64) string {
	// TODO：若 userID 在 stickyMs 窗口内刚写过，返回 "master"；否则轮询返回 r.replicas 中的一个从库
	return ""
}

func main() {
	r := &Router{replicas: []string{"replica-1", "replica-2"}, lastWrite: map[int]int64{}, stickyMs: 3000}
	r.MarkWrite(42, 1000)
	fmt.Println("t=1500:", r.PickReadNode(42, 1500))
	fmt.Println("t=5000:", r.PickReadNode(42, 5000))
	fmt.Println("t=5100:", r.PickReadNode(42, 5100))
}`,
     explain:[
      {at:'package main',to:'func (r *Router) MarkWrite(userID int, nowMs int64) {',text:'定义读写路由器并在写入时登记时间戳。'},
      {at:'r.lastWrite[userID] = nowMs',to:'return ""',text:'TODO：判断读己之写窗口期，决定走主库还是轮询从库。'},
      {at:'func main() {',to:'fmt.Println("t=5100:", r.PickReadNode(42, 5100))',text:'测试写入后 500ms 走主库、超过 3s 后均匀分发到两个从库。'},
     ],
     solution:{
      code:`package main

import "fmt"

type Router struct {
	replicas  []string
	lastWrite map[int]int64
	stickyMs  int64
	rr        int
}

func (r *Router) MarkWrite(userID int, nowMs int64) {
	r.lastWrite[userID] = nowMs
}

func (r *Router) PickReadNode(userID int, nowMs int64) string {
	if wt, ok := r.lastWrite[userID]; ok && nowMs-wt < r.stickyMs {
		return "master"
	}
	node := r.replicas[r.rr%len(r.replicas)]
	r.rr++
	return node
}

func main() {
	r := &Router{replicas: []string{"replica-1", "replica-2"}, lastWrite: map[int]int64{}, stickyMs: 3000}
	r.MarkWrite(42, 1000)
	fmt.Println("t=1500:", r.PickReadNode(42, 1500))
	fmt.Println("t=5000:", r.PickReadNode(42, 5000))
	fmt.Println("t=5100:", r.PickReadNode(42, 5100))
}`,
      explain:[
       {at:'package main',to:'r.lastWrite[userID] = nowMs',text:'定义读写路由器并在写入时记录该用户的最新写时间戳。'},
       {at:'func (r *Router) PickReadNode(',to:'return "master"',text:'刚写完在窗口期内，强制路由到主库防止读到未同步旧数据。'},
       {at:'node := r.replicas[r.rr%len(r.replicas)]',to:'return node',text:'窗口外采用轮询策略将读压力均匀打到各从库。'},
       {at:'func main() {',to:'fmt.Println("t=5100:", r.PickReadNode(42, 5100))',text:'运行验证不同时间点的路由节点。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 pickReadNode 方法，支持写后粘滞窗口读主库，窗口外轮询从库。',
       '在操场运行校验输出。',
      ],
      expect:'t=1500: master\nt=5000: replica-1\nt=5100: replica-2',
     },
     code:`import java.util.*;

public class Main {
    static class Router {
        final List<String> replicas;
        final Map<Integer, Long> lastWrite = new HashMap<>();
        final long stickyMs;
        int rr = 0;

        Router(List<String> replicas, long stickyMs) {
            this.replicas = replicas;
            this.stickyMs = stickyMs;
        }

        void markWrite(int userId, long nowMs) {
            lastWrite.put(userId, nowMs);
        }

        String pickReadNode(int userId, long nowMs) {
            // TODO：在 stickyMs 窗口内返回 "master"，否则轮询返回 replicas 元素
            return "";
        }
    }

    public static void main(String[] args) {
        Router r = new Router(List.of("replica-1", "replica-2"), 3000);
        r.markWrite(42, 1000);
        System.out.println("t=1500: " + r.pickReadNode(42, 1500));
        System.out.println("t=5000: " + r.pickReadNode(42, 5000));
        System.out.println("t=5100: " + r.pickReadNode(42, 5100));
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'lastWrite.put(userId, nowMs);',text:'定义读写分离路由器并登记最近写入时间戳。'},
      {at:'String pickReadNode(int userId, long nowMs) {',to:'return "";',text:'TODO：实现写后读主库窗口判断与从库轮询。'},
      {at:'public static void main(String[] args) {',to:'System.out.println("t=5100: " + r.pickReadNode(42, 5100));',text:'运行校验三个时间点的节点选择结果。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static class Router {
        final List<String> replicas;
        final Map<Integer, Long> lastWrite = new HashMap<>();
        final long stickyMs;
        int rr = 0;

        Router(List<String> replicas, long stickyMs) {
            this.replicas = replicas;
            this.stickyMs = stickyMs;
        }

        void markWrite(int userId, long nowMs) {
            lastWrite.put(userId, nowMs);
        }

        String pickReadNode(int userId, long nowMs) {
            Long wt = lastWrite.get(userId);
            if (wt != null && nowMs - wt < stickyMs) {
                return "master";
            }
            String node = replicas.get(rr % replicas.size());
            rr++;
            return node;
        }
    }

    public static void main(String[] args) {
        Router r = new Router(List.of("replica-1", "replica-2"), 3000);
        r.markWrite(42, 1000);
        System.out.println("t=1500: " + r.pickReadNode(42, 1500));
        System.out.println("t=5000: " + r.pickReadNode(42, 5000));
        System.out.println("t=5100: " + r.pickReadNode(42, 5100));
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'lastWrite.put(userId, nowMs);',text:'定义路由器数据结构。'},
       {at:'String pickReadNode(int userId, long nowMs) {',to:'return "master";',text:'刚写后还在粘滞窗口内时，直接返回 master 避免主从延迟造成读不到新数据。'},
       {at:'String node = replicas.get(rr % replicas.size());',to:'return node;',text:'窗口结束后轮询从库分担读负载。'},
       {at:'public static void main(String[] args) {',to:'System.out.println("t=5100: " + r.pickReadNode(42, 5100));',text:'测试验证路由行为。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 pick_read_node，在写后 sticky_ms 窗口内返回 "master"，否则轮询从库。',
       '在操场运行校验输出。',
      ],
      expect:'t=1500: master\nt=5000: replica-1\nt=5100: replica-2',
     },
     code:`class Router:
    def __init__(self, replicas, sticky_ms=3000):
        self.replicas = replicas
        self.sticky_ms = sticky_ms
        self.last_write = {}
        self.rr = 0

    def mark_write(self, user_id: int, now_ms: int):
        self.last_write[user_id] = now_ms

    def pick_read_node(self, user_id: int, now_ms: int) -> str:
        # TODO：在写后 sticky_ms 窗口内走 master，否则轮询 self.replicas
        return ""

r = Router(["replica-1", "replica-2"], 3000)
r.mark_write(42, 1000)
print("t=1500:", r.pick_read_node(42, 1500))
print("t=5000:", r.pick_read_node(42, 5000))
print("t=5100:", r.pick_read_node(42, 5100))`,
     explain:[
      {at:'class Router:',to:'self.last_write[user_id] = now_ms',text:'初始化读写路由器并记录最近写时间戳。'},
      {at:'def pick_read_node(self, user_id: int, now_ms: int) -> str:',to:'return ""',text:'TODO：实现写后读主库判定和从库轮询。'},
      {at:'r = Router(["replica-1", "replica-2"], 3000)',to:'print("t=5100:", r.pick_read_node(42, 5100))',text:'运行测试不同时间点的读节点选择。'},
     ],
     solution:{
      code:`class Router:
    def __init__(self, replicas, sticky_ms=3000):
        self.replicas = replicas
        self.sticky_ms = sticky_ms
        self.last_write = {}
        self.rr = 0

    def mark_write(self, user_id: int, now_ms: int):
        self.last_write[user_id] = now_ms

    def pick_read_node(self, user_id: int, now_ms: int) -> str:
        wt = self.last_write.get(user_id)
        if wt is not None and now_ms - wt < self.sticky_ms:
            return "master"
        node = self.replicas[self.rr % len(self.replicas)]
        self.rr += 1
        return node

r = Router(["replica-1", "replica-2"], 3000)
r.mark_write(42, 1000)
print("t=1500:", r.pick_read_node(42, 1500))
print("t=5000:", r.pick_read_node(42, 5000))
print("t=5100:", r.pick_read_node(42, 5100))`,
      explain:[
       {at:'class Router:',to:'self.last_write[user_id] = now_ms',text:'记录从库列表、粘滞窗口以及用户最后写入时刻。'},
       {at:'def pick_read_node(',to:'return "master"',text:'在粘滞时间窗内优先走主库保证读己之写。'},
       {at:'node = self.replicas[self.rr % len(self.replicas)]',to:'return node',text:'窗口期结束后轮询分发到从库。'},
       {at:'r = Router(["replica-1", "replica-2"], 3000)',to:'print("t=5100:", r.pick_read_node(42, 5100))',text:'打印三次路由测试结果。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'db-replication-1',
   q:'MySQL 主从复制过程中，从库拉取主库 binlog 并写入中继日志的是哪个线程？',
   options:['SQL 重放线程','从库 I/O 线程','InnoDB 刷脏页线程','主库慢查询日志线程'],
   why:['SQL 线程负责读取本地中继日志并重新执行，不负责网络拉取。','','刷脏页线程只负责本地内存页写盘。','慢查询线程不参与主从复制。'],
   answer:1,
   explain:'从库 I/O 线程连主库 Dump 线程拉取 binlog 写进 relay log，再由 SQL 线程重放。',
  },
  {
   id:'db-replication-2',
   q:'线上出现从库延迟突然飙升到 40 秒，下面哪个原因可能性最高？',
   options:['主库跑了修改百万行大事务','应用刚开启了数据库连接池','表上加了 NOT NULL 默认值','查询条件中使用了主键等值'],
   why:['','连接池减少建连开销，不会拖慢从库重放。','默认值不引发长时间大量 binlog 重放。','主键查询高效且不产生 binlog 变更事件。'],
   answer:0,
   explain:'大事务会在从库上整体串行/集中重放很长时间，造成后续事务排队积压，应拆分成小批量操作。',
   interview:'q-8eed302c69b3eb2e',
  },
  {
   id:'db-replication-3',
   type:'multi',
   q:'用户刚支付完订单立刻跳详情页却查不到订单（读写分离架构），哪些处理方法有效？（多选）',
   options:['写后短时读走主库','接口直返最新订单','从库异步刷新缓存','关键核对直连主库'],
   why:['','','从库异步复制本身就落后，在从库写缓存一样慢半拍。',''],
   answers:[0,1,3],
   explain:'写后短窗读主库、接口响应直返结果、强一致业务固定走主库，都能根治读己之写不一致。',
  },
  {
   id:'db-replication-4',
   type:'judge',
   q:'半同步复制下，主库只要把事务写进自己的 binlog 就会立刻返回成功给客户端，完全不等从库。',
   answer:false,
   explain:'那是异步复制；半同步复制要求至少有一个从库确认接收并写入 relay log 后才返回客户端成功。',
  },
  {
   id:'db-replication-5',
   type:'fill',
   q:'在从库执行 SHOW REPLICA STATUS 时，用于直观判断当前从库落后主库大约多少秒的字段是 Seconds_Behind_____。',
   accepted:['Source','source','Master','master'],
   explain:'MySQL 8.0.22+ 叫 Seconds_Behind_Source（老版本叫 Seconds_Behind_Master）。',
  },
  {
   id:'db-replication-6',
   q:'在读写分离中，关于事务内的 SELECT 查询应该怎么路由？',
   options:['随机发往任意一台从库','固定在同一个主库上执行','全部发往响应最慢的从库','转成非事务后发给主库'],
   why:['事务写到一半的查询发给从库读不到本事务未提交更改。','','发往最慢从库会放大延迟与不一致。','破坏事务原子性与隔离性。'],
   answer:1,
   explain:'只要开启了写事务，事务内的所有读写都必须路由到同一主库上执行。',
  },
  {
   id:'db-replication-7',
   type:'judge',
   q:'把主库的大批量 DELETE 语句拆成每批 LIMIT 1000 循环删除，能有效缓解从库复制延迟尖刺。',
   answer:true,
   explain:'小事务能快速完成并在主从间穿插执行，避免一条长事务独占复制通道堵死后续正常业务更新。',
  },
  {
   id:'db-replication-8',
   type:'code',
   q:'请编写带从库健康度过滤的读路由函数：从节点列表中选择复制延迟 delayMs <= maxLagMs 且在线的从库做轮询返回；若没有满足条件的健康从库，自动降级返回 "master"。',
   code:`// TODO: 实现带延迟阈值保护的读路由选择函数`,
   reference:`func selectReadReplica(replicas []Replica, maxLag int, idx *int) string {
	var healthy []string
	for _, r := range replicas {
		if r.Alive && r.DelayMs <= maxLag {
			healthy = append(healthy, r.Name)
		}
	}
	if len(healthy) == 0 {
		return "master"
	}
	pick := healthy[*idx%len(healthy)]
	*idx++
	return pick
}`,
   references:{
    go:`func selectReadReplica(replicas []Replica, maxLag int, idx *int) string {
	var healthy []string
	for _, r := range replicas {
		if r.Alive && r.DelayMs <= maxLag {
			healthy = append(healthy, r.Name)
		}
	}
	if len(healthy) == 0 {
		return "master"
	}
	pick := healthy[*idx%len(healthy)]
	*idx++
	return pick
}`,
    java:`String selectReadReplica(List<Replica> replicas, int maxLag, AtomicInteger idx) {
    List<String> healthy = replicas.stream()
        .filter(r -> r.alive() && r.delayMs() <= maxLag)
        .map(Replica::name)
        .toList();
    if (healthy.isEmpty()) {
        return "master";
    }
    return healthy.get(Math.floorMod(idx.getAndIncrement(), healthy.size()));
}`,
    python:`def select_read_replica(replicas: list[dict], max_lag: int, idx_ref: list[int]) -> str:
    healthy = [r["name"] for r in replicas if r["alive"] and r["delay_ms"] <= max_lag]
    if not healthy:
        return "master"
    pick = healthy[idx_ref[0] % len(healthy)]
    idx_ref[0] += 1
    return pick`,
   },
   points:[
    '过滤出 alive 且 delay <= maxLag 的健康从库',
    '健康列表为空时降级返回 master',
    '对健康从库列表做轮询选择并递增索引',
   ],
   explain:'生产级读写分离不仅要分流，还要能自动摘除高延迟从库并在极端情况降级回主库。',
  },
 ],
};

export const dbSharding:AiLevel={
 id:'db-sharding',
 title:'海量数据演进：归档、分库分表与全局 ID',
 summary:'演进阶梯、分片键选择、异构索引查跨片、双写迁移与雪花 ID 实现',
 lessons:[
  {
   title:'别急着分库分表：500 万行不是硬死线',
   body:'分库分表会带来跨库 JOIN 不能用、跨库事务难保证、分页排序极复杂、扩容迁移风险高等巨大成本。\n单表变大时的标准演进顺序：\n一、先优化 SQL、补联合索引、升内存与 SSD；\n二、读写分离 + Redis 缓存挡掉绝大多数读流量；\n三、冷热归档：把一年前的历史完结订单迁到归档库，热表体量瞬间降下来；\n四、垂直拆库拆表（按业务拆库、把大字段拆附表）；\n五、确实单机写/存储遇到天花板，最后才上水平分库分表。',
  },
  {
   title:'分片键怎么选，不带分片键怎么查',
   body:'水平拆分后，选错分片键会灾难级返工。分片键三原则：最常出现在查询条件里、分布均匀防倾斜、值不可变。\n比如订单表按 user_id 哈希取模分片，“我的订单”直接路由到 1 个分片。\n那商家要按 shop_id 查店铺订单怎么办？绝不要每次把 64 个分片全扫一遍合并！主流做法：\n一、异构冗余表：下单发消息同步写一份以 shop_id 分片的商家订单视图表；\n二、后台管理复杂检索：通过 binlog 同步到 Elasticsearch，运营后台直接搜 ES。',
  },
  {
   title:'平滑迁移：双写 + 存量迁移 + 校验切换',
   body:'不能停服三天来迁移分库分表，标准在线迁移四步：\n一、双写：应用层先写旧库，同时异步/同步写一份到新分片库；\n二、迁移存量：脚本把切分点之前的历史数据按批量搬进新库（用 INSERT IGNORE / 幂等覆盖）；\n三、对账校验：持续核对旧库与新库行数与字段摘要，修平差异；\n四、切读与下线：灰度把读流量切到新库，观察稳定后停掉双写，下线旧表。',
  },
  {
   title:'分布式全局 ID：号段模式 vs 雪花算法',
   body:'分库分表后每张分表各自自增会撞号，需要全局唯一 ID：\n一、号段模式：发号服务每次从数据库领一段（比如 10001–11000）放内存里发，发完再领，性能高且递增；\n二、雪花算法（Snowflake）：64 位整型 = 1 位符号 0 + 41 位毫秒时间戳 + 10 位机器号 + 12 位毫秒内序列号。无中心依赖、大致按时间递增（利于 InnoDB B+ 树顺序追加不分裂页），注意检测并拒绝或等待时钟回拨。',
  },
  {
   title:'自己动手写：雪花算法发号器 + 分片路由',
   body:'按你选的语言补全一个线程/结构清晰的简化版雪花 ID 生成器与按 userID 取模的分库分表路由计算器。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 NextID 位拼接逻辑和 RouteShard(userID, dbCount, tblCountPerDB) 路由公式。',
       '在操场运行确认生成 5 个严格递增的唯一 ID 与正确的 (dbIdx, tblIdx) 分片归属。',
      ],
      expect:'ids unique & sorted: true\nuser 1005 -> db=1, tbl=1',
     },
     code:`package main

import "fmt"

type Snowflake struct {
	epoch     int64
	machineID int64
	lastMs    int64
	seq       int64
}

func (s *Snowflake) NextID(nowMs int64) int64 {
	if nowMs == s.lastMs {
		s.seq = (s.seq + 1) & 0xFFF
	} else {
		s.seq = 0
		s.lastMs = nowMs
	}
	// TODO 1：拼出 64 位雪花 ID：((nowMs - s.epoch) << 22) | (s.machineID << 12) | s.seq
	return 0
}

func RouteShard(userID int64, dbCount, tblPerDB int64) (int64, int64) {
	// TODO 2：先算全局分片 slot = userID % (dbCount * tblPerDB)，再算出 dbIdx = slot / tblPerDB, tblIdx = slot % tblPerDB
	return 0, 0
}

func main() {
	sf := &Snowflake{epoch: 1700000000000, machineID: 3}
	a, b := sf.NextID(1700000001000), sf.NextID(1700000001000)
	fmt.Println("strictly increasing:", b > a, "machine:", (a>>12)&0x3FF)
	db, tbl := RouteShard(1005, 4, 4)
	fmt.Printf("user 1005 -> db=%d, tbl=%d\\n", db, tbl)
}`,
     explain:[
      {at:'package main',to:'s.lastMs = nowMs',text:'维护时间戳、机器号与毫秒内递增序号的状态。'},
      {at:'// TODO 1：拼出 64 位雪花 ID',to:'return 0',text:'TODO 1：用位运算拼接时间戳、机器号和序列号。'},
      {at:'func RouteShard(',to:'return 0, 0',text:'TODO 2：根据总分片数先算槽位再映射到具体库号和表号。'},
      {at:'func main() {',to:'fmt.Printf("user 1005 -> db=%d, tbl=%d\\n", db, tbl)',text:'验证同毫秒连续发号递增性及分片路由计算。'},
     ],
     solution:{
      code:`package main

import "fmt"

type Snowflake struct {
	epoch     int64
	machineID int64
	lastMs    int64
	seq       int64
}

func (s *Snowflake) NextID(nowMs int64) int64 {
	if nowMs == s.lastMs {
		s.seq = (s.seq + 1) & 0xFFF
	} else {
		s.seq = 0
		s.lastMs = nowMs
	}
	return ((nowMs - s.epoch) << 22) | (s.machineID << 12) | s.seq
}

func RouteShard(userID int64, dbCount, tblPerDB int64) (int64, int64) {
	slot := userID % (dbCount * tblPerDB)
	return slot / tblPerDB, slot % tblPerDB
}

func main() {
	sf := &Snowflake{epoch: 1700000000000, machineID: 3}
	a, b := sf.NextID(1700000001000), sf.NextID(1700000001000)
	fmt.Println("strictly increasing:", b > a, "machine:", (a>>12)&0x3FF)
	db, tbl := RouteShard(1005, 4, 4)
	fmt.Printf("user 1005 -> db=%d, tbl=%d\\n", db, tbl)
}`,
      explain:[
       {at:'package main',to:'s.lastMs = nowMs',text:'处理同一毫秒内序列号自增与跨毫秒归零。'},
       {at:'return ((nowMs - s.epoch) << 22) | (s.machineID << 12) | s.seq',text:'按 41 位相对时间 + 10 位机器号 + 12 位序列号组装 64 位正整数 ID。'},
       {at:'func RouteShard(',to:'return slot / tblPerDB, slot % tblPerDB',text:'先把分片键落入均匀总槽位，再映射到具体库与表，防止某张分表只收偶数出现倾斜。'},
       {at:'func main() {',to:'fmt.Printf("user 1005 -> db=%d, tbl=%d\\n", db, tbl)',text:'运行验证递增 ID、机器号提取与路由位置。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 nextId 的位运算拼接以及 routeShard 的标准分库分表路由公式。',
       '在操场运行校验输出。',
      ],
      expect:'strictly increasing: true machine: 3\nuser 1005 -> db=3, tbl=1',
     },
     code:`public class Main {
    static class Snowflake {
        final long epoch = 1700000000000L;
        final long machineId;
        long lastMs = -1, seq = 0;

        Snowflake(long machineId) { this.machineId = machineId; }

        long nextId(long nowMs) {
            if (nowMs == lastMs) {
                seq = (seq + 1) & 0xFFF;
            } else {
                seq = 0;
                lastMs = nowMs;
            }
            // TODO 1：返回 ((nowMs - epoch) << 22) | (machineId << 12) | seq
            return 0L;
        }
    }

    static long[] routeShard(long userId, long dbCount, long tblPerDb) {
        // TODO 2：slot = userId % (dbCount * tblPerDb)，返回 {slot / tblPerDb, slot % tblPerDb}
        return new long[]{0, 0};
    }

    public static void main(String[] args) {
        Snowflake sf = new Snowflake(3);
        long a = sf.nextId(1700000001000L), b = sf.nextId(1700000001000L);
        System.out.println("strictly increasing: " + (b > a) + " machine: " + ((a >> 12) & 0x3FF));
        long[] loc = routeShard(1005, 4, 4);
        System.out.println("user 1005 -> db=" + loc[0] + ", tbl=" + loc[1]);
    }
}`,
     explain:[
      {at:'public class Main {',to:'lastMs = nowMs;',text:'定义雪花算法状态并处理同毫秒序号递增。'},
      {at:'// TODO 1：返回',to:'return new long[]{0, 0};',text:'TODO：实现位拼接和均匀库表路由计算。'},
      {at:'public static void main(String[] args) {',to:'System.out.println("user 1005 -> db=" + loc[0] + ", tbl=" + loc[1]);',text:'运行验证发号单调递增以及库表定位。'},
     ],
     solution:{
      code:`public class Main {
    static class Snowflake {
        final long epoch = 1700000000000L;
        final long machineId;
        long lastMs = -1, seq = 0;

        Snowflake(long machineId) { this.machineId = machineId; }

        long nextId(long nowMs) {
            if (nowMs == lastMs) {
                seq = (seq + 1) & 0xFFF;
            } else {
                seq = 0;
                lastMs = nowMs;
            }
            return ((nowMs - epoch) << 22) | (machineId << 12) | seq;
        }
    }

    static long[] routeShard(long userId, long dbCount, long tblPerDb) {
        long slot = userId % (dbCount * tblPerDb);
        return new long[]{slot / tblPerDb, slot % tblPerDb};
    }

    public static void main(String[] args) {
        Snowflake sf = new Snowflake(3);
        long a = sf.nextId(1700000001000L), b = sf.nextId(1700000001000L);
        System.out.println("strictly increasing: " + (b > a) + " machine: " + ((a >> 12) & 0x3FF));
        long[] loc = routeShard(1005, 4, 4);
        System.out.println("user 1005 -> db=" + loc[0] + ", tbl=" + loc[1]);
    }
}`,
      explain:[
       {at:'public class Main {',to:'lastMs = nowMs;',text:'维护机器号、上一次时间与同毫秒序列。'},
       {at:'return ((nowMs - epoch) << 22) | (machineId << 12) | seq;',text:'组装 64 位雪花 ID。'},
       {at:'static long[] routeShard(',to:'return new long[]{slot / tblPerDb, slot % tblPerDb};',text:'用单次取模映射到二维库表，确保所有分表负载均匀。'},
       {at:'public static void main(String[] args) {',to:'System.out.println("user 1005 -> db=" + loc[0] + ", tbl=" + loc[1]);',text:'测试运行输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 next_id 和 route_shard 两个核心逻辑。',
       '在操场运行校验输出。',
      ],
      expect:'strictly increasing: True machine: 3\nuser 1005 -> db=3, tbl=1',
     },
     code:`class Snowflake:
    def __init__(self, machine_id: int, epoch: int = 1700000000000):
        self.epoch = epoch
        self.machine_id = machine_id
        self.last_ms = -1
        self.seq = 0

    def next_id(self, now_ms: int) -> int:
        if now_ms == self.last_ms:
            self.seq = (self.seq + 1) & 0xFFF
        else:
            self.seq = 0
            self.last_ms = now_ms
        # TODO 1：返回 ((now_ms - self.epoch) << 22) | (self.machine_id << 12) | self.seq
        return 0

def route_shard(user_id: int, db_count: int, tbl_per_db: int):
    # TODO 2：slot = user_id % (db_count * tbl_per_db)，返回 (slot // tbl_per_db, slot % tbl_per_db)
    return (0, 0)

sf = Snowflake(3)
a, b = sf.next_id(1700000001000), sf.next_id(1700000001000)
print("strictly increasing:", b > a, "machine:", (a >> 12) & 0x3FF)
db, tbl = route_shard(1005, 4, 4)
print(f"user 1005 -> db={db}, tbl={tbl}")`,
     explain:[
      {at:'class Snowflake:',to:'self.last_ms = now_ms',text:'初始化雪花发号器状态并维护同毫秒序列。'},
      {at:'# TODO 1：返回',to:'return (0, 0)',text:'TODO：实现雪花 ID 位拼接及库表路由公式。'},
      {at:'sf = Snowflake(3)',to:'print(f"user 1005 -> db={db}, tbl={tbl}")',text:'验证生成 ID 单调递增及库表路由结果。'},
     ],
     solution:{
      code:`class Snowflake:
    def __init__(self, machine_id: int, epoch: int = 1700000000000):
        self.epoch = epoch
        self.machine_id = machine_id
        self.last_ms = -1
        self.seq = 0

    def next_id(self, now_ms: int) -> int:
        if now_ms == self.last_ms:
            self.seq = (self.seq + 1) & 0xFFF
        else:
            self.seq = 0
            self.last_ms = now_ms
        return ((now_ms - self.epoch) << 22) | (self.machine_id << 12) | self.seq

def route_shard(user_id: int, db_count: int, tbl_per_db: int):
    slot = user_id % (db_count * tbl_per_db)
    return slot // tbl_per_db, slot % tbl_per_db

sf = Snowflake(3)
a, b = sf.next_id(1700000001000), sf.next_id(1700000001000)
print("strictly increasing:", b > a, "machine:", (a >> 12) & 0x3FF)
db, tbl = route_shard(1005, 4, 4)
print(f"user 1005 -> db={db}, tbl={tbl}")`,
      explain:[
       {at:'class Snowflake:',to:'self.last_ms = now_ms',text:'维护起始时间、机器号与序号状态。'},
       {at:'return ((now_ms - self.epoch) << 22) | (self.machine_id << 12) | self.seq',text:'通过位移拼出 64 位趋势递增的全局唯一 ID。'},
       {at:'def route_shard(',to:'return slot // tbl_per_db, slot % tbl_per_db',text:'单次取模后再整除/取余，均匀映射至多库多表。'},
       {at:'sf = Snowflake(3)',to:'print(f"user 1005 -> db={db}, tbl={tbl}")',text:'执行校验递增性与分片号。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'db-sharding-1',
   q:'分库分表前通常要先做的低成本优化不包括？',
   options:['历史冷数据归档清理','查询索引调优与加缓存','读写分离分担读压力','直接拆成 64 库 64 表'],
   why:['冷热分离成本低且立竿见影。','加索引和加缓存往往能顶住 90% 的早期瓶颈。','读写分离能有效缓解读瓶颈且无需大改业务 SQL。',''],
   answer:3,
   explain:'分库分表复杂度极高，应在索引优化、缓存、读写分离、冷热归档之后确实单机写扛不住时再实施。',
   interview:'q-cd319686c5f3c235',
  },
  {
   id:'db-sharding-2',
   q:'订单表按 user_id 分片后，运营后台要按“订单状态 + 创建时间范围”模糊检索全平台订单，最合适的方案是？',
   options:['每次并发全扫描 64 张分表','把数据同步到 Elasticsearch 检索','把分片键改成订单状态 status','要求运营按 user_id 精确输入查'],
   why:['每次扫 64 张分表排序聚合极慢且会拖垮在线业务库。','','status 只有几个枚举值，会导致数据严重倾斜到少数分片。','不满足后台检索的真实业务需求。'],
   answer:1,
   explain:'在线交易查单按 user_id 走分片，复杂多条件后台检索通过 binlog 异步同步进 ES 解决。',
  },
  {
   id:'db-sharding-3',
   type:'multi',
   q:'使用雪花算法（Snowflake）生成分布式主键相比纯随机 UUID 的优势有哪些？（多选）',
   options:['整体大致按时间递增利于 B+ 树','长度为 64 位整数索引空间小','不依赖中心数据库发号性能高','即使服务器时钟回拨也不用检测'],
   why:['','','','雪花算法强依赖机器时钟，发生 NTP 时钟回拨时可能生成重复 ID，必须检测处理。'],
   answers:[0,1,2],
   explain:'UUID 无序随机写入会导致 InnoDB 聚簇索引频繁页分裂；雪花 ID 趋势递增且紧凑，但需要处理时钟回拨。',
  },
  {
   id:'db-sharding-4',
   type:'judge',
   q:'如果分片数固定为 4 库 × 4 表 = 16 张分表，直接分别用 user_id % 4 选库、再用 user_id % 4 选表也能均匀分散到所有 16 张表。',
   answer:false,
   explain:'同一个数字对 4 取模的结果相同！这样只会落到 db0_t0、db1_t1、db2_t2、db3_t3 四张表，其余 12 张表全空。正确做法是先算 slot = user_id % 16，再用 slot/4 选库、slot%4 选表。',
  },
  {
   id:'db-sharding-5',
   type:'fill',
   q:'在线把单表平滑迁移到分库分表时，为了不丢增量数据且能随时回退，通常先开启应用层 ____（同时写旧表和新分片）。',
   accepted:['双写','double write','dual write'],
   explain:'双写 → 存量历史迁移 → 全量数据对账 → 灰度切读 → 下线双写，是零停机分片迁移的标准流程。',
  },
  {
   id:'db-sharding-6',
   q:'雪花算法生成的 64 位 ID 在运行中突然出现时钟回拨（回退了几百毫秒），最危险的后果是？',
   options:['直接变成负数无法存进数据库','可能生成与之前完全重复的 ID','序列号会自动跳到下一分钟','机器号字段会自己随机变化'],
   why:['符号位固定 0，短时间回拨不会变负数。','','序列号只在同毫秒归零，不会跳到下一分钟。','机器号在初始化时配置，不会自发改变。'],
   answer:1,
   explain:'时间戳回到过去某个曾经到达的毫秒且序号重置，就可能撞出重复主键导致插入报错。',
  },
  {
   id:'db-sharding-7',
   type:'judge',
   q:'分库分表后，原先单库就能直接写的跨表 JOIN 和跨分片分布式事务，依然可以像单库一样零代价运行。',
   answer:false,
   explain:'分库分表后，跨库 JOIN、全局 ORDER BY LIMIT、以及跨库事务都会变得极复杂或高开销，这也是架构上避免过早分库分表的原因。',
  },
  {
   id:'db-sharding-8',
   type:'code',
   q:'请编写一个具备时钟回拨保护的雪花发号函数 nextID(nowMs int64)：若 nowMs < lastMs 则返回错误；若等于 lastMs 则 seq 自增（若 12 位溢出则等待/报错）；若大于 lastMs 则重置 seq。最后拼出 64 位 ID。',
   code:`// TODO: 实现带时钟回拨检查的雪花 ID 生成函数`,
   reference:`func (s *Snowflake) NextID(nowMs int64) (int64, error) {
	if nowMs < s.lastMs {
		return 0, errors.New("clock moved backwards")
	}
	if nowMs == s.lastMs {
		s.seq = (s.seq + 1) & 0xFFF
		if s.seq == 0 {
			return 0, errors.New("sequence overflow in current ms")
		}
	} else {
		s.seq = 0
	}
	s.lastMs = nowMs
	id := ((nowMs - s.epoch) << 22) | (s.machineID << 12) | s.seq
	return id, nil
}`,
   references:{
    go:`func (s *Snowflake) NextID(nowMs int64) (int64, error) {
	if nowMs < s.lastMs {
		return 0, errors.New("clock moved backwards")
	}
	if nowMs == s.lastMs {
		s.seq = (s.seq + 1) & 0xFFF
		if s.seq == 0 {
			return 0, errors.New("sequence overflow in current ms")
		}
	} else {
		s.seq = 0
	}
	s.lastMs = nowMs
	id := ((nowMs - s.epoch) << 22) | (s.machineID << 12) | s.seq
	return id, nil
}`,
    java:`long nextId(long nowMs) {
    if (nowMs < lastMs) {
        throw new IllegalStateException("clock moved backwards");
    }
    if (nowMs == lastMs) {
        seq = (seq + 1) & 0xFFF;
        if (seq == 0) {
            throw new IllegalStateException("sequence overflow");
        }
    } else {
        seq = 0;
    }
    lastMs = nowMs;
    return ((nowMs - epoch) << 22) | (machineId << 12) | seq;
}`,
    python:`def next_id(self, now_ms: int) -> int:
    if now_ms < self.last_ms:
        raise RuntimeError("clock moved backwards")
    if now_ms == self.last_ms:
        self.seq = (self.seq + 1) & 0xFFF
        if self.seq == 0:
            raise RuntimeError("sequence overflow")
    else:
        self.seq = 0
    self.last_ms = now_ms
    return ((now_ms - self.epoch) << 22) | (self.machine_id << 12) | self.seq`,
   },
   points:[
    '检测 nowMs < lastMs 时返回或抛出时钟回拨错误',
    '同一毫秒内 seq 递增并使用 0xFFF 掩码（处理溢出）',
    '进入新毫秒时将 seq 重置为 0 并更新 lastMs',
    '按位左移拼接相对时间戳、机器号与序列号',
   ],
   explain:'生产级雪花发号器核心必须把时钟回拨检测与同毫秒序列溢出控制到位。',
  },
 ],
};
