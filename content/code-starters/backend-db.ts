import type {StarterMap} from './types';

// MySQL 与关系型数据库（backend-db）全部 12 关代码题的作答框架。
export const backendDbStarters:StarterMap={
 'db-setup-8':{
  sql:String.raw`-- TODO: 补全 orders 建表语句
CREATE TABLE orders (
    id          BIGINT PRIMARY KEY AUTO_INCREMENT,
    -- TODO 1：order_no 非空唯一（最多 32 字符），user_id 非空 BIGINT
    -- TODO 2：amount_cent 非空 BIGINT 默认 0，created_at 非空 DATETIME
    ...
);`,
 },
 'db-crud-8':{
  sql:String.raw`-- 表结构：orders(id, user_id, amount, status, created_at)
-- TODO: 查询 user_id = 100 且 status = 'paid' 的第 2 页数据（每页 20 条）
SELECT ...
FROM orders
WHERE ...
ORDER BY ...
LIMIT ...;`,
 },
 'db-modeling-8':{
  sql:String.raw`-- TODO: 创建收藏表 favorites，包含自增主键、非空 user_id/product_id/created_at 与防重联合唯一索引
CREATE TABLE favorites (
    ...
);`,
 },
 'db-query-8':{
  sql:String.raw`-- 表结构：orders(id, user_id, amount, status)
-- TODO: 用窗口函数查出每个用户已支付（status='paid'）金额最高的前 2 笔订单
SELECT user_id, id, amount
FROM (
    SELECT user_id, id, amount,
           -- TODO 1：使用 ROW_NUMBER() 按 user_id 分区、按 amount 降序和 id 升序编号
           ... AS rn
    FROM orders
    WHERE ...
) t
-- TODO 2：外层取前 2 条
WHERE ...;`,
 },
 'db-app-access-8':{
  go:String.raw`func FindUsersByIDs(db *sql.DB, ids []int64) (map[int64]string, error) {
	res := make(map[int64]string)
	// TODO 1：ids 为空时直接返回空 map，避免生成 IN () 语法错误
	// TODO 2：构造 "?" 占位符切片与参数列表 args
	// TODO 3：执行参数化查询，defer 关闭 rows 并检查 rows.Err()
	return res, nil
}`,
  java:String.raw`Map<Long, String> findUsersByIds(JdbcTemplate jdbc, List<Long> ids) {
    Map<Long, String> res = new HashMap<>();
    // TODO 1：ids 为空时直接返回 res
    // TODO 2：动态拼接 "?" 占位符并用参数绑定查询写入 res
    return res;
}`,
  python:String.raw`def find_users_by_ids(conn, ids: list[int]) -> dict[int, str]:
    # TODO 1：ids 为空时直接返回 {}
    # TODO 2：生成 "?" 占位符并用参数化查询读取写入字典，确保关闭游标
    return {}`,
 },
 'db-tx-code-8':{
  go:String.raw`func deductStock(ctx context.Context, db *sql.DB, orderID, skuID int64, qty int) error {
	// TODO 1：开启事务并使用 defer tx.Rollback()
	// TODO 2：执行带 AND stock >= ? 条件的 UPDATE，检查 RowsAffected() == 1
	// TODO 3：写入 stock_logs 流水并 Commit
	return nil
}`,
  java:String.raw`void deductStock(TransactionTemplate tpl, JdbcTemplate jdbc, long orderId, long skuId, int qty) {
    tpl.executeWithoutResult(status -> {
        // TODO 1：执行带 AND stock >= ? 的 UPDATE，若更新行数 != 1 则抛异常回滚
        // TODO 2：向 stock_logs 插入扣减流水记录
    });
}`,
  python:String.raw`def deduct_stock(conn, order_id: int, sku_id: int, qty: int) -> None:
    with conn:
        # TODO 1：执行带 AND stock >= ? 的 UPDATE，检查 rowcount == 1 否则抛异常回滚
        # TODO 2：向 stock_logs 插入扣减流水记录
        pass`,
 },
 'db-index-8':{
  sql:String.raw`-- 表结构：orders(id, tenant_id, status, created_at, amount)
-- TODO 1：按“等值列在前，范围/排序列在后”创建联合索引
CREATE INDEX ... ON orders (...);

-- TODO 2：改写 YEAR(created_at) = 2026 为走索引的范围查询（tenant_id = 10 AND status = 'paid'）
SELECT id, amount
FROM orders
WHERE ...;`,
 },
 'db-explain-8':{
  sql:String.raw`-- 原 SQL：SELECT id, user_id, amount, status FROM orders WHERE status = 'paid' ORDER BY id LIMIT 1000000, 20;
-- 已有索引：idx_status_id(status, id)
-- TODO: 用延迟关联（子查询先按覆盖索引只取 20 个 id，再 JOIN 原表）改写
SELECT o.id, o.user_id, o.amount, o.status
FROM orders o
JOIN (
    ...
) t ON ...
ORDER BY o.id;`,
 },
 'db-mvcc-lock-8':{
  go:String.raw`func TransferSafe(ctx context.Context, db *sql.DB, fromID, toID int64, amt int64) error {
	// TODO 1：确定从小到大一致的加锁顺序 (first, second)
	// TODO 2：最多尝试 3 次执行 execOrderedTx；仅在 Errors.Is(err, ErrDeadlock) 时继续重试
	return nil
}`,
  java:String.raw`void transferSafe(long fromId, long toId, long amt) {
    // TODO 1：确定一致加锁顺序 first <= second
    // TODO 2：最多重试 3 次调用 execOrderedTx，捕获死锁异常时继续重试
}`,
  python:String.raw`def transfer_safe(from_id: int, to_id: int, amt: int):
    # TODO 1：确定一致加锁顺序 first <= second
    # TODO 2：最多重试 3 次执行 exec_ordered_tx，仅在 DeadlockError 时继续重试
    pass`,
 },
 'db-wal-logs-8':{
  go:String.raw`func resolvePreparedTx(redoState string, txID int64, committedBinlog map[int64]bool) string {
	// TODO 1：redoState == "commit" 直接返回 "COMMIT"
	// TODO 2：redoState == "prepare" 时依据 committedBinlog[txID] 返回 "COMMIT" 或 "ROLLBACK"
	return "ROLLBACK"
}`,
  java:String.raw`String resolvePreparedTx(String redoState, long txId, Set<Long> committedBinlog) {
    // TODO 1：redoState 为 commit 直接返回 COMMIT
    // TODO 2：prepare 状态检查 committedBinlog 是否包含 txId，决定 COMMIT 或 ROLLBACK
    return "ROLLBACK";
}`,
  python:String.raw`def resolve_prepared_tx(redo_state: str, tx_id: int, committed_binlog: set[int]) -> str:
    # TODO 1：redo_state 为 commit 直接返回 COMMIT
    # TODO 2：prepare 时根据 tx_id 是否在 committed_binlog 中决定 COMMIT 或 ROLLBACK
    return "ROLLBACK"`,
 },
 'db-replication-8':{
  go:String.raw`func selectReadReplica(replicas []Replica, maxLag int, idx *int) string {
	// TODO 1：筛选出 Alive && DelayMs <= maxLag 的健康从库
	// TODO 2：无健康从库时降级返回 "master"，否则轮询返回其中一个并递增 *idx
	return "master"
}`,
  java:String.raw`String selectReadReplica(List<Replica> replicas, int maxLag, AtomicInteger idx) {
    // TODO 1：过滤出 alive 且 delayMs <= maxLag 的从库
    // TODO 2：为空时降级返回 "master"，否则轮询返回一个从库名
    return "master";
}`,
  python:String.raw`def select_read_replica(replicas: list[dict], max_lag: int, idx_ref: list[int]) -> str:
    # TODO 1：过滤出 alive 且 delay_ms <= max_lag 的健康从库
    # TODO 2：无可用从库降级返回 "master"，否则轮询选择并自增 idx_ref[0]
    return "master"`,
 },
 'db-sharding-8':{
  go:String.raw`func (s *Snowflake) NextID(nowMs int64) (int64, error) {
	// TODO 1：检测 nowMs < s.lastMs 返回时钟回拨错误
	// TODO 2：同毫秒内 seq 自增并用 0xFFF 掩码（为 0 时返回序列溢出错误），跨毫秒重置 seq=0
	// TODO 3：更新 s.lastMs 并位运算拼出 64 位 ID 返回
	return 0, nil
}`,
  java:String.raw`long nextId(long nowMs) {
    // TODO 1：nowMs < lastMs 抛出时钟回拨异常
    // TODO 2：同毫秒递增 seq 并做溢出检查；新毫秒重置 seq = 0
    // TODO 3：更新 lastMs 并返回拼装后的 64 位雪花 ID
    return 0L;
}`,
  python:String.raw`def next_id(self, now_ms: int) -> int:
    # TODO 1：now_ms < self.last_ms 抛出时钟回拨异常
    # TODO 2：同毫秒递增 seq 并检查溢出；新毫秒重置 seq = 0
    # TODO 3：更新 self.last_ms 并位运算返回 64 位雪花 ID
    return 0`,
 },
};
