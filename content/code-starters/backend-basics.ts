import type {StarterMap} from './types';

// 后端基础与 Web 工程（backend-basics）8 关代码题作答框架。
export const backendBasicsStarters:StarterMap={
 'bb-http-api-8':{
  go:String.raw`func CalcOffset(page, pageSize int) (int, bool) {
	// TODO 1：校验 page >= 1 且 1 <= pageSize <= 100，非法返回 0, false
	// TODO 2：返回 (page-1)*pageSize, true
	return 0, false
}`,
  java:String.raw`int calcOffset(int page, int pageSize) {
    // TODO 1：非法参数抛出 IllegalArgumentException
    // TODO 2：返回 (page - 1) * pageSize
    return 0;
}`,
  python:String.raw`def calc_offset(page: int, page_size: int) -> int:
    # TODO 1：校验 page >= 1 且 1 <= page_size <= 100，非法抛 ValueError
    # TODO 2：返回 (page - 1) * page_size
    return 0`,
 },
 'bb-auth-session-8':{
  go:String.raw`func CanAccessOrder(userID, role, ownerID string) bool {
	// TODO 1：拒绝空 userID
	// TODO 2：仅允许本人或 admin 访问
	return false
}`,
  java:String.raw`boolean canAccessOrder(String userId, String role, String ownerId) {
    // TODO 1：检查 userId 非空
    // TODO 2：校验 userId.equals(ownerId) 或 "admin".equals(role)
    return false;
}`,
  python:String.raw`def can_access_order(user_id: str, role: str, owner_id: str) -> bool:
    # TODO 1：检查 user_id 非空
    # TODO 2：返回是否属于本人或管理员
    return False`,
 },
 'bb-cli-git-8':{
  go:String.raw`func MergeConfig(defaults, override map[string]string) map[string]string {
	out := make(map[string]string, len(defaults))
	// TODO 1：复制 defaults 到 out
	// TODO 2：遍历 override，非空值覆盖写入 out
	return out
}`,
  java:String.raw`Map<String, String> mergeConfig(Map<String, String> defaults, Map<String, String> override) {
    Map<String, String> out = new HashMap<>(defaults);
    // TODO：遍历 override 用非空值覆盖 out
    return out;
}`,
  python:String.raw`def merge_config(defaults: dict[str, str], override: dict[str, str]) -> dict[str, str]:
    out = dict(defaults)
    # TODO：用 override 中的非空值覆盖 out
    return out`,
 },
 'bb-ds-map-8':{
  go:String.raw`func TopWord(words []string) (string, int) {
	cnt := make(map[string]int)
	// TODO：统计频次并返回出现最多（并列取字典序最小）的字符串和次数
	_ = cnt
	return "", 0
}`,
  java:String.raw`String topWord(List<String> words) {
    Map<String, Integer> cnt = new HashMap<>();
    // TODO：统计词频，找出次数最多（并列取字典序小）返回 "word:count"
    return "";
}`,
  python:String.raw`def top_word(words: list[str]) -> tuple[str, int]:
    cnt = {}
    # TODO：统计每个单词次数并选出最高频且并列时字典序最小的键
    return "", 0`,
 },
 'bb-algo-pattern-8':{
  go:String.raw`func LowerBound(nums []int, target int) int {
	lo, hi := 0, len(nums)
	// TODO：写左闭右开二分循环返回第一个 nums[i] >= target 的下标
	_ = hi
	return lo
}`,
  java:String.raw`int lowerBound(int[] nums, int target) {
    int lo = 0, hi = nums.length;
    // TODO：二分缩小区间定位第一个 >= target 的位置
    return lo;
}`,
  python:String.raw`def lower_bound(nums: list[int], target: int) -> int:
    lo, hi = 0, len(nums)
    # TODO：用 lo < hi 循环定位下界位置
    return lo`,
 },
 'bb-clean-arch-8':{
  go:String.raw`func ErrorToStatus(err, errUnauth, errNotFound error) int {
	// TODO：nil->200；errors.Is 匹配 errUnauth->401、errNotFound->404；兜底 500
	return 500
}`,
  java:String.raw`int errorToStatus(Throwable err) {
    // TODO：沿 cause 链判断 SecurityException->401、NoSuchElementException->404，其余 500
    return 500;
}`,
  python:String.raw`def error_to_status(err: Exception | None) -> int:
    # TODO：None->200, PermissionError->401, LookupError->404, 其他 500
    return 500`,
 },
 'bb-security-8':{
  go:String.raw`func IsBlockedIPv4(ip string) bool {
	// TODO：解析四段 IP，拦截 0.*、10.*、127.*、172.16~31.*、192.168.*、169.254.*
	return false
}`,
  java:String.raw`boolean isBlockedIPv4(String ip) {
    // TODO：拆分 4 段并检查回环/私网/云元数据网段
    return false;
}`,
  python:String.raw`def is_blocked_ipv4(ip: str) -> bool:
    # TODO：解析四段 IP 并拦截私网、回环和 169.254.* 网段
    return False`,
 },
 'bb-testing-ci-8':{
  go:String.raw`func ShouldRollback(errRate, maxErrRate float64, p99Ms, maxP99Ms int) bool {
	// TODO：任一指标超出允许上限返回 true
	return false
}`,
  java:String.raw`boolean shouldRollback(double errRate, double maxErrRate, int p99Ms, int maxP99Ms) {
    // TODO：错误率或 P99 超限时返回 true
    return false;
}`,
  python:String.raw`def should_rollback(err_rate: float, max_err_rate: float, p99_ms: int, max_p99_ms: int) -> bool:
    # TODO：判断是否触发灰度回滚条件
    return False`,
 },
};
