import type {StarterMap} from './types';

// Redis 与缓存工程（backend-redis）8 关代码题作答框架。
export const backendRedisStarters:StarterMap={
 'rd-setup-types-8':{
  go:String.raw`func IncrWithLimit(cnt map[string]int, exp map[string]int64, key string, limit int, now, ttl int64) bool {
	// TODO 1：窗口若已过期先清理重置
	// TODO 2：达到 limit 拦截返回 false；否则递增，首次置 1 时记录 exp = now + ttl
	return false
}`,
  java:String.raw`boolean incrWithLimit(Map<String, Integer> cnt, Map<String, Long> exp, String key, int limit, long now, long ttl) {
    // TODO 1：超期则清除旧计数与过期时间戳
    // TODO 2：达到 limit 返回 false；否则递增并在首次创建时写入 now + ttl
    return false;
}`,
  python:String.raw`def incr_with_limit(cnt: dict[str, int], exp: dict[str, int], key: str, limit: int, now: int, ttl: int) -> bool:
    # TODO 1：超期先清理旧窗口
    # TODO 2：拦截超上限，否则递增并仅在首次置过期
    return False`,
 },
 'rd-cache-aside-8':{
  go:String.raw`func ReadAside(cache map[int]string, id int, fetch func(int) (string, bool, error)) (string, error) {
	// TODO 1：命中 cache 直接返回
	// TODO 2：调 fetch 回源，报错透传，found==true 才写入 cache
	return "", nil
}`,
  java:String.raw`String readAside(Map<Integer, String> cache, int id, java.util.function.IntFunction<String> fetch) {
    // TODO：先查 cache，未命中回源；仅非 null 结果回填缓存
    return null;
}`,
  python:String.raw`def read_aside(cache: dict[int, str], uid: int, fetch) -> str | None:
    # TODO：查缓存并在未命中时回源与安全回填
    return None`,
 },
 'rd-cache-hazards-8':{
  go:String.raw`func JitterTTL(baseTTL, maxJitter, randInt int) int {
	// TODO：baseTTL 至少为 1，并安全叠加 0..maxJitter 范围内的非负偏移
	return 0
}`,
  java:String.raw`int jitterTTL(int baseTTL, int maxJitter, int randInt) {
    // TODO：确保基础 TTL >= 1，叠加 0..maxJitter 非负偏移
    return 0;
}`,
  python:String.raw`def jitter_ttl(base_ttl: int, max_jitter: int, rand_int: int) -> int:
    # TODO：计算带随机偏移的安全 TTL
    return 0`,
 },
 'rd-leaderboard-geo-8':{
  go:String.raw`func StreakDays(bits uint32) int {
	// TODO：从最低位（今天）向高位逐天统计连续为 1 的天数
	return 0
}`,
  java:String.raw`int streakDays(int bits) {
    // TODO：检查最低位是否为 1 并无符号右移统计连续天数
    return 0;
}`,
  python:String.raw`def streak_days(bits: int) -> int:
    # TODO：用位与和右移计算连续签到天数
    return 0`,
 },
 'rd-lock-lua-8':{
  go:String.raw`func WriteWithToken(state *int64, seenToken *int64, val int64, token int64) bool {
	// TODO：若 token < *seenToken 拒绝返回 false，否则更新水位与数据返回 true
	return false
}`,
  java:String.raw`boolean writeWithToken(long[] stateAndSeen, long val, long token) {
    // TODO：stateAndSeen[0]=state, stateAndSeen[1]=seenToken；拦截旧 token 写入
    return false;
}`,
  python:String.raw`def write_with_token(box: dict, val: int, token: int) -> bool:
    # TODO：检查 box["seen_token"] <= token 后才更新 val 并推进 seen_token
    return False`,
 },
 'rd-persist-evict-8':{
  go:String.raw`func PurgeBatch(keys []string, exp map[string]int64, now int64, batchSize int) int {
	// TODO：至多抽查前 batchSize 个键，清理 t > 0 && now >= t 并返回清理总数
	return 0
}`,
  java:String.raw`int purgeBatch(List<String> keys, Map<String, Long> exp, long now, int batchSize) {
    // TODO：抽检前 batchSize 个键并清理其中已到期的键
    return 0;
}`,
  python:String.raw`def purge_batch(keys: list[str], exp: dict[str, int], now: int, batch_size: int) -> int:
    # TODO：至多扫描 batch_size 个键清理过期项
    return 0`,
 },
 'rd-cluster-ha-8':{
  go:String.raw`func ExtractHashTag(key string) string {
	// TODO：存在合法成对 "{...}" 且内部非空则返回花括号内标签，否则原样返回 key
	return key
}`,
  java:String.raw`String extractHashPart(String key) {
    // TODO：查找首个 '{' 与后面首个 '}' 之间的非空标签
    return key;
}`,
  python:String.raw`def extract_hash_tag(key: str) -> str:
    # TODO：按官方规则提取 {tag}
    return key`,
 },
 'rd-hotkey-bigkey-8':{
  go:String.raw`func HotReplicaKey(key string, reqSeq int, replicas int) string {
	// TODO：replicas <= 1 返回原 key；否则返回 "key#idx" 分散流量
	return key
}`,
  java:String.raw`String hotReplicaKey(String key, int reqSeq, int replicas) {
    // TODO：将热 key 按副本数后缀打散
    return key;
}`,
  python:String.raw`def hot_replica_key(key: str, req_seq: int, replicas: int) -> str:
    # TODO：按副本数生成分散后缀 key
    return key`,
 },
};
