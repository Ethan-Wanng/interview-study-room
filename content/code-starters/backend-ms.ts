import type {StarterMap} from './types';

// 微服务、云原生与系统设计（backend-ms）全部 12 关代码题的作答框架。
export const backendMsStarters:StarterMap={
 'ms-split-8':{
  go:String.raw`func (s *OrderService) CreateOrder(ctx context.Context, sku string, qty int) (string, error) {
	// TODO 1：检查 qty <= 0 返回参数错误
	// TODO 2：调用 s.invClient.Reserve(ctx, sku, qty)，失败则不落单直接返回错误
	// TODO 3：最后调用 s.orderRepo.Insert(ctx, sku, qty)
	return "", nil
}`,
  java:String.raw`String createOrder(String sku, int qty) {
    // TODO 1：校验 qty <= 0 抛异常
    // TODO 2：通过 invClient.reserve(sku, qty) 预占库存（失败不落单）
    // TODO 3：调用 orderRepo.insert(sku, qty) 并返回订单号
    return "";
}`,
  python:String.raw`def create_order(self, sku: str, qty: int) -> str:
    # TODO 1：校验 qty <= 0 抛出异常
    # TODO 2：调用 self.inv_client.reserve(sku, qty) 预占库存
    # TODO 3：调用 self.order_repo.insert(sku, qty) 返回订单号
    return ""`,
 },
 'ms-rpc-grpc-8':{
  go:String.raw`func mapRemoteStatus(code int) error {
	// TODO 1：2xx 返回 nil
	// TODO 2：409 返回 ErrInsufficientStock，>= 500 返回 ErrRemoteTemporary
	return nil
}`,
  java:String.raw`void checkRemoteStatus(int code) {
    // TODO 1：200..299 正常返回
    // TODO 2：409 抛 InsufficientStockException；>= 500 抛 RetryableRemoteException
}`,
  python:String.raw`def check_remote_status(code: int) -> None:
    # TODO 1：200 <= code < 300 正常返回
    # TODO 2：409 抛 InsufficientStockError；>= 500 抛 RetryableRemoteError
    pass`,
 },
 'ms-gateway-8':{
  go:String.raw`func AuthGateway(headers map[string]string, verify func(string) (string, bool)) (int, string) {
	// TODO 1：先删除外部可能伪造的 headers["X-User-Id"]
	// TODO 2：提取 Authorization 中的 Bearer Token 并调用 verify，失败返回 401
	// TODO 3：写入真实 X-User-Id，确保 X-Request-Id 存在，返回 200
	return 200, "ok"
}`,
  java:String.raw`int authGateway(Map<String, String> headers, Function<String, String> verify) {
    // TODO 1：移除客户端自带的 X-User-Id
    // TODO 2：校验 Bearer Token，失败返回 401
    // TODO 3：写入真实 X-User-Id 与缺失的 X-Request-Id 并返回 200
    return 200;
}`,
  python:String.raw`def auth_gateway(headers: dict, verify) -> int:
    # TODO 1：清除外部传入的 X-User-Id
    # TODO 2：解析并校验 Authorization Bearer Token，失败返回 401
    # TODO 3：写入真实 X-User-Id 并补充 X-Request-Id 后返回 200
    return 200`,
 },
 'ms-timeout-retry-8':{
  go:String.raw`func nextBackoffMs(attempt int, baseMs, maxMs int64, randFloat float64) int64 {
	// TODO 1：按 baseMs << (attempt - 1) 翻倍并用 maxMs 封顶
	// TODO 2：加上 [-20%, +20%] 随机抖动并保证结果 >= 0
	return 0
}`,
  java:String.raw`long nextBackoffMs(int attempt, long baseMs, long maxMs, double randFloat) {
    // TODO 1：计算指数等待并封顶 maxMs
    // TODO 2：叠加抖动并确保返回值 >= 0
    return 0L;
}`,
  python:String.raw`def next_backoff_ms(attempt: int, base_ms: int, max_ms: int, rand_float: float) -> int:
    # TODO 1：指数翻倍并由 max_ms 封顶
    # TODO 2：施加随机抖动偏移且确保返回非负整数
    return 0`,
 },
 'ms-ratelimit-8':{
  go:String.raw`func (w *SlidingWindow) Allow(nowMs int64) bool {
	// TODO 1：剔除队头 <= nowMs - 1000 的过期时间戳
	// TODO 2：若当前有效数 >= w.limit 返回 false；否则追加 nowMs 并返回 true
	return false
}`,
  java:String.raw`boolean allow(long nowMs) {
    // TODO 1：弹出队头所有 <= nowMs - 1000 的过期时间戳
    // TODO 2：若 queue.size() >= limit 返回 false；否则入队 nowMs 返回 true
    return false;
}`,
  python:String.raw`def allow(self, now_ms: int) -> bool:
    # TODO 1：清理队头 <= now_ms - 1000 的过期记录
    # TODO 2：未达 limit 时追加 now_ms 并放行返回 True，否则返回 False
    return False`,
 },
 'ms-circuit-breaker-8':{
  go:String.raw`func BulkheadCall(sem chan struct{}, fn func() string, fallback func() string) string {
	// TODO 1：使用 select 非阻塞尝试向 sem 写入一个信号量
	// TODO 2：成功抢占后 defer 释放信号量并执行 fn()；抢不到立刻执行 fallback()
	return ""
}`,
  java:String.raw`String bulkheadCall(Semaphore sem, Supplier<String> fn, Supplier<String> fallback) {
    // TODO 1：非阻塞 sem.tryAcquire()，失败走 fallback.get()
    // TODO 2：在 try/finally 中执行 fn.get() 并释放信号量
    return "";
}`,
  python:String.raw`def bulkhead_call(sem, fn, fallback):
    # TODO 1：非阻塞 sem.acquire(blocking=False)，失败直接调用 fallback()
    # TODO 2：在 try/finally 中调用 fn() 并确保 sem.release()
    return ""`,
 },
 'ms-discovery-8':{
  go:String.raw`func (m *ShutdownManager) BeginDrain() {
	// TODO 1：加锁将 accepting 置为 false
}
func (m *ShutdownManager) TryEnter() bool {
	// TODO 2：若 !accepting 返回 false，否则 inflight++ 返回 true
	return false
}
func (m *ShutdownManager) Done() {
	// TODO 3：inflight 减一
}
func (m *ShutdownManager) CanExit() bool {
	// TODO 4：仅在 !accepting && inflight == 0 时返回 true
	return false
}`,
  java:String.raw`synchronized void beginDrain() { /* TODO 1 */ }
synchronized boolean tryEnter() { /* TODO 2 */ return false; }
synchronized void done() { /* TODO 3 */ }
synchronized boolean canExit() { /* TODO 4 */ return false; }`,
  python:String.raw`def begin_drain(self):
    # TODO 1：停止接收新请求
    pass
def try_enter(self) -> bool:
    # TODO 2：判断能否进入并递增在途数
    return False
def done(self):
    # TODO 3：递减在途请求数
    pass
def can_exit(self) -> bool:
    # TODO 4：仅在拒新且在途归零时返回 True
    return False`,
 },
 'ms-observability-8':{
  go:String.raw`func normalizeRoute(path string) string {
	// TODO 1：按 "/" 分割路径
	// TODO 2：把全数字段替换为 ":id" 再拼接返回
	return path
}`,
  java:String.raw`String normalizeRoute(String path) {
    // TODO 1：按 "/" 切分，对全数字段替换为 ":id" 后用 "/" 拼接返回
    return path;
}`,
  python:String.raw`def normalize_route(path: str) -> str:
    # TODO：将 "/" 切分后的纯数字段统一替换为 ":id" 并拼接
    return path`,
 },
 'ms-consistency-8':{
  go:String.raw`func (s *StockTCC) Cancel(txID string) string {
	// TODO 1：未记录过 txID 时写入 "CANCELLED" 返回 "empty-rollback"
	// TODO 2：已为 "CANCELLED" 返回 "idempotent-skip"
	// TODO 3：当前为 "TRIED" 时退回冻结库存并改写 "CANCELLED" 返回 "cancelled"
	return "ignored"
}`,
  java:String.raw`String cancel(String txId) {
    // TODO 1：未记录时标为 CANCELLED 返回 "empty-rollback"
    // TODO 2：已 CANCELLED 幂等返回 "idempotent-skip"
    // TODO 3：TRIED 状态退回库存并转为 CANCELLED 返回 "cancelled"
    return "ignored";
}`,
  python:String.raw`def cancel(self, tx_id: str) -> str:
    # TODO 1：未见过 tx_id 写 CANCELLED 返回 "empty-rollback"
    # TODO 2：已 CANCELLED 返回 "idempotent-skip"
    # TODO 3：TRIED 状态归还库存并改状态返回 "cancelled"
    return "ignored"`,
 },
 'ms-docker-8':{
  go:String.raw`func validateContainerConfig(listenAddr string, steps []string) bool {
	// TODO 1：拒绝 127.0.0.1 或 localhost 监听地址
	// TODO 2：验证 "deps" 存在于 steps 且索引严格小于 "copy_src"
	return false
}`,
  java:String.raw`boolean validateContainerConfig(String listenAddr, List<String> steps) {
    // TODO 1：监听地址不能绑定 127.0.0.1 或 localhost
    // TODO 2：deps 步骤须存在且位置早于 copy_src
    return false;
}`,
  python:String.raw`def validate_container_config(listen_addr: str, steps: list[str]) -> bool:
    # TODO 1：检查监听地址不可为 127.0.0.1 或 localhost
    # TODO 2：检查 deps 与 copy_src 均存在且 deps 排在前面
    return False`,
 },
 'ms-k8s-8':{
  go:String.raw`func diagnoseExit(exitCode int, reason string) string {
	// TODO 1：exitCode == 0 返回 "healthy"
	// TODO 2：识别 OOMKilled / 137，exitCode == 1 以及其他异常返回对应排障建议
	return ""
}`,
  java:String.raw`String diagnoseExit(int exitCode, String reason) {
    // TODO 1：0 返回 healthy，OOMKilled 或 137 提示内存限额/泄漏
    // TODO 2：exitCode 1 提示查 --previous 日志，其余返回 inspect pod events
    return "";
}`,
  python:String.raw`def diagnose_exit(exit_code: int, reason: str) -> str:
    # TODO：按退出码和 reason 返回对应的排障提示字符串
    return ""`,
 },
 'ms-sysdesign-8':{
  go:String.raw`func trySeckill(stock *int, bought map[int64]bool, userID int64) string {
	// TODO 1：若用户已购买返回 "repeat"
	// TODO 2：若库存 <= 0 返回 "sold-out"
	// TODO 3：扣减库存、登记 bought[userID]=true 并返回 "ok"
	return ""
}`,
  java:String.raw`String trySeckill(int[] stock, Set<Long> bought, long userId) {
    // TODO 1：重复购买返回 "repeat"；库存不足返回 "sold-out"
    // TODO 2：扣减 stock[0]、加入 bought 并返回 "ok"
    return "";
}`,
  python:String.raw`def try_seckill(state: dict, user_id: int) -> str:
    # TODO 1：已购返回 "repeat"；无库存返回 "sold-out"
    # TODO 2：扣减 state["stock"]、加入 state["bought"] 并返回 "ok"
    return ""`,
 },
};
