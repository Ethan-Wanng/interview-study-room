import type {StarterMap} from './types';

// 消息队列与搜索引擎（backend-mq-es）8 关代码题作答框架。
export const backendMqEsStarters:StarterMap={
 'mq-async-decouple-8':{
  go:String.raw`func BacklogETA(lag, rateIn, rateOut int) int {
	// TODO：lag <= 0 返回 0；净消费速率 rateOut - rateIn <= 0 返回 -1；否则向上取整
	return 0
}`,
  java:String.raw`int backlogEta(int lag, int rateIn, int rateOut) {
    // TODO：计算追平积压需要的整数秒数，无法追平返回 -1
    return 0;
}`,
  python:String.raw`def backlog_eta(lag: int, rate_in: int, rate_out: int) -> int:
    # TODO：返回追平耗时（秒），无法追平返回 -1
    return 0`,
 },
 'mq-reliability-8':{
  go:String.raw`func IdempotentApply(seen map[string]bool, eventID string, apply func() error) (bool, error) {
	// TODO：已存在跳过返回 false, nil；执行失败返回 error 且绝不标为已消费；成功记入 seen 返回 true
	return false, nil
}`,
  java:String.raw`boolean idempotentApply(Set<String> seen, String eventId, java.util.function.BooleanSupplier apply) {
    // TODO：幂等判重，仅业务执行成功才加入 seen
    return false;
}`,
  python:String.raw`def idempotent_apply(seen: set[str], event_id: str, apply) -> bool:
    # TODO：已处理返回 False；调用 apply() 成功才记入 seen 返回 True
    return False`,
 },
 'mq-order-delay-8':{
  go:String.raw`func VerifyKeyAffinity(events []struct{ Key string; Part, Seq int }) bool {
	// TODO：检查同一 Key 是否始终投在同一分区且 Seq 严格递增
	return true
}`,
  java:String.raw`boolean verifyKeyAffinity(List<String[]> events) {
    // TODO：events 每项为 {key, part, seq}，校核同 Key 分区与顺序不变性
    return true;
}`,
  python:String.raw`def verify_key_affinity(events: list[tuple[str, int, int]]) -> bool:
    # TODO：验证同 Key 是否都在同一分区且序列号严格递增
    return True`,
 },
 'mq-kafka-arch-8':{
  go:String.raw`func EffectiveConcurrency(numPartitions, numConsumers int) (active, idle int) {
	// TODO：计算受 Kafka 分区数封顶后的有效消费实例数与闲置数
	return 0, 0
}`,
  java:String.raw`int[] effectiveConcurrency(int numPartitions, int numConsumers) {
    // TODO：返回 {activeConsumers, idleConsumers}
    return new int[]{0, 0};
}`,
  python:String.raw`def effective_concurrency(num_parts: int, num_consumers: int) -> tuple[int, int]:
    # TODO：返回 (active, idle) 消费者分配计数
    return (0, 0)`,
 },
 'mq-kafka-perf-8':{
  go:String.raw`func IsHotPageCacheRead(latestOffset, readOffset, cacheWindow int64) bool {
	// TODO：判断 readOffset 是否处于页缓存热窗口内
	return false
}`,
  java:String.raw`boolean isHotPageCacheRead(long latestOffset, long readOffset, long cacheWindow) {
    // TODO：校验消费滞后是否在页缓存安全阈值内
    return false;
}`,
  python:String.raw`def is_hot_page_cache_read(latest_offset: int, read_offset: int, cache_window: int) -> bool:
    # TODO：判断消费进度是否紧跟最新尾位置未掉出 Page Cache
    return False`,
 },
 'mq-es-inverted-8':{
  go:String.raw`func NormalizeTerms(q string) []string {
	// TODO：按非字母数字分词并转小写，剔除长度 < 2 与停用词 (a,an,the,in,of) 后按顺序去重返回
	return nil
}`,
  java:String.raw`List<String> normalizeTerms(String q) {
    // TODO：标准化切分关键词，剔除停用词与过短噪声词并去重
    return new ArrayList<>();
}`,
  python:String.raw`def normalize_terms(q: str) -> list[str]:
    # TODO：正则拆词、小写过滤长度<2及停用词去重返还
    return []`,
 },
 'mq-es-query-score-8':{
  go:String.raw`func SimpleBM25Term(tf, idf, dl, avgdl float64) float64 {
	// TODO：使用 k1=1.2, b=0.75 计算 BM25 单项得分
	return 0
}`,
  java:String.raw`double simpleBm25Term(double tf, double idf, double dl, double avgdl) {
    // TODO：按 BM25 公式返回得分（k1=1.2, b=0.75）
    return 0;
}`,
  python:String.raw`def simple_bm25_term(tf: float, idf: float, dl: float, avgdl: float) -> float:
    # TODO：计算带词频饱和与长度归一化项的 BM25 分值
    return 0.0`,
 },
 'mq-sync-cdc-8':{
  go:String.raw`func DiffStaleIDs(dbSnap, esSnap map[int]int64) []int {
	// TODO：找出在 ES 中缺失或版本低于 DB 的全部文档 ID，升序返回
	return nil
}`,
  java:String.raw`List<Integer> diffStaleIds(Map<Integer, Long> dbSnap, Map<Integer, Long> esSnap) {
    // TODO：找出 ES 中缺失或 ver < DB 版本的 ID 升序列表
    return new ArrayList<>();
}`,
  python:String.raw`def diff_stale_ids(db_snap: dict[int, int], es_snap: dict[int, int]) -> list[int]:
    # TODO：返回需要同步重放追平的文档 ID 升序列表
    return []`,
 },
};
