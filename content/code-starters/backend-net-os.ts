import type {StarterMap} from './types';

// 网络、Linux 与操作系统（backend-net-os）8 关代码题作答框架。
export const backendNetOsStarters:StarterMap={
 'no-linux-shell-8':{
  go:String.raw`func ParseListeningPorts(lines []string) []int {
	// TODO：筛选首列为 "LISTEN" 的行，从地址右侧截取端口整数，去重并升序排列
	return nil
}`,
  java:String.raw`List<Integer> parseListeningPorts(List<String> lines) {
    // TODO：筛选首列为 "LISTEN" 的行，解析地址最后 ":" 后端口号，去重升序返回
    return new ArrayList<>();
}`,
  python:String.raw`def parse_listening_ports(lines: list[str]) -> list[int]:
    # TODO：筛选 "LISTEN" 行，截取最后一个 ":" 后的整数端口去重排序返回
    return []`,
 },
 'no-tcp-udp-8':{
  go:String.raw`func EncodeFrame(payload string) string {
	// TODO：返回 "4位零填充长度 + payload"（如 len=2 -> "0002go"）
	return ""
}`,
  java:String.raw`String encodeFrame(String payload) {
    // TODO：使用 String.format("%04d%s", ...) 编码定长长度前缀帧
    return "";
}`,
  python:String.raw`def encode_frame(payload: str) -> str:
    # TODO：格式化为 4 位零填充十进制长度前缀 + 原始正文
    return ""`,
 },
 'no-http-tls-8':{
  go:String.raw`func ReturnToPool(idle []int, maxIdle int, conn int, err error, bodyDrained bool) ([]int, bool) {
	// TODO：仅当 err==nil && bodyDrained && len(idle)<maxIdle 时追加进 idle 并返回 true
	return idle, false
}`,
  java:String.raw`boolean returnToPool(List<Integer> idle, int maxIdle, int conn, boolean hasErr, boolean bodyDrained) {
    // TODO：有错或未排空 Body 或超出 maxIdle 返回 false，否则加入 idle 返回 true
    return false;
}`,
  python:String.raw`def return_to_pool(idle: list[int], max_idle: int, conn: int, has_err: bool, body_drained: bool) -> bool:
    # TODO：校验连接健康且池未满，决定是否归还连接池复用
    return False`,
 },
 'no-proc-thread-8':{
  go:String.raw`func TransferOrder(fromID, toID int) (int, int) {
	// TODO：按全局升序先后返回应加锁的两个账户 ID，避免双向互锁死锁
	return 0, 0
}`,
  java:String.raw`int[] transferOrder(int fromId, int toId) {
    // TODO：返回按小到大排列的 {firstLockId, secondLockId}
    return new int[]{0, 0};
}`,
  python:String.raw`def transfer_order(from_id: int, to_id: int) -> tuple[int, int]:
    # TODO：返回 (min, max) 加锁顺序消除环形死锁
    return (0, 0)`,
 },
 'no-memory-vm-8':{
  go:String.raw`func StreamChunks(totalBytes, chunkLimit int) []int {
	// TODO：将 totalBytes 按 chunkLimit 分块切片返回，控制单批驻留内存上限
	return nil
}`,
  java:String.raw`List<Integer> streamChunks(int totalBytes, int chunkLimit) {
    // TODO：循环扣减 totalBytes，每块取 Math.min(rem, chunkLimit)
    return new ArrayList<>();
}`,
  python:String.raw`def stream_chunks(total_bytes: int, chunk_limit: int) -> list[int]:
    # TODO：按 chunk_limit 生成有界流式传输分块尺寸列表
    return []`,
 },
 'no-io-epoll-8':{
  go:String.raw`func ShouldRead(mask int) bool {
	// TODO：READ_MASK=1, ERR_MASK=4，掩码命中任一位时返回 true
	return false
}`,
  java:String.raw`boolean shouldRead(int mask) {
    // TODO：用位与检测是否命中可读(1)或异常关闭(4)标志
    return false;
}`,
  python:String.raw`def should_read(mask: int) -> bool:
    # TODO：检测事件掩码是否触发读或异常回调
    return False`,
 },
 'no-zero-copy-8':{
  go:String.raw`func CanUseSendfile(size int, needCompress, needEncrypt bool) bool {
	// TODO：不需应用层改写/加密且 size >= 4096 时才返回 true
	return false
}`,
  java:String.raw`boolean canUseSendfile(int size, boolean needCompress, boolean needEncrypt) {
    // TODO：需压缩或需应用层加密或过小文件(<4096)返回 false
    return false;
}`,
  python:String.raw`def can_use_sendfile(size: int, need_compress: bool, need_encrypt: bool) -> bool:
    # TODO：判断是否满足 sendfile 零拷贝启用条件
    return False`,
 },
 'no-troubleshoot-8':{
  go:String.raw`func SlowTraceIDs(traces []struct{ ID string; Ms int }, threshold int) []string {
	// TODO：过滤出 Ms >= threshold 的记录并按耗时降序输出 ID 列表
	return nil
}`,
  java:String.raw`List<String> slowTraceIds(List<Map.Entry<String, Integer>> traces, int threshold) {
    // TODO：过滤 value >= threshold 并降序提取 TraceID
    return new ArrayList<>();
}`,
  python:String.raw`def slow_trace_ids(traces: list[tuple[str, int]], threshold: int) -> list[str]:
    # TODO：过滤超阈值记录并按耗时降序返还 TraceID 列表
    return []`,
 },
};
