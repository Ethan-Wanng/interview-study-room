const METRICS = { total_requests: 0, transfer_human_count: 0 };
function recordRequest(transferred) {
  METRICS.total_requests += 1;
  if (transferred) METRICS.transfer_human_count += 1;
}
module.exports = { recordRequest, snapshot: () => ({ status: "healthy", ...METRICS }) };
