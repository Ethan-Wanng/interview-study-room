const CACHE = new Map();
const STATS = { hits: 0, misses: 0 };
function normalizeQuery(q) { return String(q).toLowerCase().replace(/[？?！!。，,\s]+/g, ""); }
function isPersonal(q) { return /ORD-\d+|1[3-9]\d{9}/.test(q); }
async function lookupOrStore(q, computeFn) {
  if (isPersonal(q)) { STATS.misses += 1; return { reply: await computeFn(), hit: false }; }
  const key = normalizeQuery(q);
  if (CACHE.has(key)) { STATS.hits += 1; return { reply: CACHE.get(key), hit: true }; }
  STATS.misses += 1;
  const reply = await computeFn();
  CACHE.set(key, reply);
  return { reply, hit: false };
}
module.exports = { lookupOrStore, getStats: () => ({ ...STATS }) };
