import { pointScores, type GradeItem, type GradeResult } from './grade-types';

const GRADE_CACHE_STORAGE_KEY = 'ai-grade-cache:v2';
const STANDARD_CACHE_STORAGE_KEY = 'ai-std-cache:v2';
const CACHE_SCHEMA_VERSION = 'v2';
const GRADE_CACHE_MAX_ENTRIES = 120;
const STANDARD_CACHE_MAX_ENTRIES = 80;
const CACHE_TTL_MS = 7 * 24 * 3600_000;

export type CachedGradeRecord = {
 result: GradeResult;
 model: string;
 think?: string;
 thinkSecs?: number;
 updatedAt: number;
};

export type CachedStandardRecord = {
 text: string;
 model: string;
 think?: string;
 thinkSecs?: number;
 updatedAt: number;
};

const gradeMemory = new Map<string, CachedGradeRecord>();
const standardMemory = new Map<string, CachedStandardRecord>();

function fnvDual64Hex(input: string): string {
 let h1 = 0x811c9dc5;
 let h2 = 0x01000193;
 for (let i = 0; i < input.length; i++) {
  const c = input.charCodeAt(i);
  h1 ^= c;
  h1 = Math.imul(h1, 0x01000193);
  h2 ^= c + (i & 0xff);
  h2 = Math.imul(h2, 0x85ebca6b);
 }
 return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

export async function stableCacheHash(parts: readonly string[]): Promise<string> {
 const joined = parts.join('\x1f');
 try {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
   const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(joined));
   const bytes = new Uint8Array(buf);
   let hex = '';
   for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, '0');
   return hex;
  }
 } catch {}
 return `${joined.length.toString(16)}-${fnvDual64Hex(joined)}`;
}

function itemFingerprintParts(kind: 'grade' | 'std', scope: string, it: GradeItem): string[] {
 const scores = pointScores(it.points, it.max, it.scores);
 return [
  CACHE_SCHEMA_VERSION,
  kind,
  scope,
  it.id.trim(),
  it.kind,
  String(it.max),
  it.q.trim(),
  (it.code ?? '').trim(),
  it.reference.trim(),
  JSON.stringify(it.points),
  JSON.stringify(scores),
  it.answer.trim().replace(/\r\n/g, '\n'),
 ];
}

export function computeGradeItemCacheKey(scope: string, item: GradeItem): Promise<string> {
 return stableCacheHash(itemFingerprintParts('grade', scope, item));
}

export function computeStandardItemCacheKey(scope: string, item: GradeItem): Promise<string> {
 return stableCacheHash(itemFingerprintParts('std', scope, item));
}

function pruneMap<T extends { updatedAt: number }>(
 map: Map<string, T>,
 maxEntries: number,
 now: number,
): Record<string, T> {
 const valid: [string, T][] = [];
 for (const [k, v] of map.entries()) {
  if (v && typeof v === 'object' && typeof v.updatedAt === 'number' && now - v.updatedAt <= CACHE_TTL_MS) {
   valid.push([k, v]);
  }
 }
 valid.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
 const trimmed = valid.slice(0, maxEntries);
 map.clear();
 for (const [k, v] of trimmed) map.set(k, v);
 return Object.fromEntries(trimmed);
}

function loadStore<T extends { updatedAt: number }>(storageKey: string, mem: Map<string, T>, maxEntries: number): void {
 if (typeof window === 'undefined') return;
 try {
  const raw = window.localStorage.getItem(storageKey);
  if (!raw) return;
  const parsed = JSON.parse(raw) as Record<string, T>;
  if (!parsed || typeof parsed !== 'object') return;
  const now = Date.now();
  for (const [k, v] of Object.entries(parsed)) {
   if (v && typeof v === 'object' && typeof v.updatedAt === 'number' && now - v.updatedAt <= CACHE_TTL_MS && !mem.has(k)) {
    mem.set(k, v);
   }
  }
  pruneMap(mem, maxEntries, now);
 } catch {}
}

function persistStore<T extends { updatedAt: number }>(storageKey: string, mem: Map<string, T>, maxEntries: number): void {
 if (typeof window === 'undefined') return;
 const now = Date.now();
 const obj = pruneMap(mem, maxEntries, now);
 try {
  window.localStorage.setItem(storageKey, JSON.stringify(obj));
 } catch {
  // Evict older half when storage quota is tight
  const entries = Object.entries(obj).sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  const half = entries.slice(0, Math.max(1, Math.floor(entries.length / 2)));
  mem.clear();
  for (const [k, v] of half) mem.set(k, v);
  try {
   window.localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(half)));
  } catch {}
 }
}

function normalizeHitResultForItem(item: GradeItem, cached: GradeResult): GradeResult {
 const expectedScores = pointScores(item.points, item.max, item.scores);
 const hits = item.points.map((point, i) => {
  const prev = cached.hits[i];
  const got = Math.max(0, Math.min(expectedScores[i], Number(prev?.got) || 0));
  return {
   point,
   got,
   max: expectedScores[i],
   comment: prev?.comment ?? '',
  };
 });
 return {
  ...cached,
  id: item.id,
  max: item.max,
  hits,
  score: Math.min(item.max, hits.reduce((s, h) => s + h.got, 0)),
 };
}

export async function readCachedGradeItems(
 scope: string,
 items: GradeItem[],
): Promise<{ keys: string[]; hits: (CachedGradeRecord | null)[] }> {
 loadStore(GRADE_CACHE_STORAGE_KEY, gradeMemory, GRADE_CACHE_MAX_ENTRIES);
 const now = Date.now();
 const keys = await Promise.all(items.map(it => computeGradeItemCacheKey(scope, it)));
 const hits = keys.map((k, idx) => {
  const rec = gradeMemory.get(k);
  if (!rec || now - rec.updatedAt > CACHE_TTL_MS) return null;
  if (!rec.result || rec.result.hits?.length !== items[idx].points.length) return null;
  const fresh: CachedGradeRecord = {
   ...rec,
   result: normalizeHitResultForItem(items[idx], rec.result),
   updatedAt: now,
  };
  gradeMemory.set(k, fresh);
  return fresh;
 });
 return { keys, hits };
}

export async function writeCachedGradeItems(
 scope: string,
 entries: { item: GradeItem; result: GradeResult; model: string; think?: string; thinkSecs?: number }[],
): Promise<void> {
 if (!entries.length) return;
 loadStore(GRADE_CACHE_STORAGE_KEY, gradeMemory, GRADE_CACHE_MAX_ENTRIES);
 const now = Date.now();
 const keys = await Promise.all(entries.map(e => computeGradeItemCacheKey(scope, e.item)));
 entries.forEach((e, i) => {
  gradeMemory.set(keys[i], {
   result: { ...e.result, id: e.item.id, max: e.item.max },
   model: e.model,
   ...(e.think ? { think: e.think } : {}),
   ...(typeof e.thinkSecs === 'number' ? { thinkSecs: e.thinkSecs } : {}),
   updatedAt: now,
  });
 });
 persistStore(GRADE_CACHE_STORAGE_KEY, gradeMemory, GRADE_CACHE_MAX_ENTRIES);
}

export async function readCachedStandardItem(scope: string, item: GradeItem): Promise<{ key: string; record: CachedStandardRecord | null }> {
 loadStore(STANDARD_CACHE_STORAGE_KEY, standardMemory, STANDARD_CACHE_MAX_ENTRIES);
 const now = Date.now();
 const key = await computeStandardItemCacheKey(scope, item);
 const rec = standardMemory.get(key);
 if (!rec || now - rec.updatedAt > CACHE_TTL_MS || !rec.text.trim()) {
  return { key, record: null };
 }
 const fresh: CachedStandardRecord = { ...rec, updatedAt: now };
 standardMemory.set(key, fresh);
 return { key, record: fresh };
}

export async function writeCachedStandardItem(
 scope: string,
 item: GradeItem,
 record: Omit<CachedStandardRecord, 'updatedAt'>,
): Promise<void> {
 if (!record.text.trim()) return;
 loadStore(STANDARD_CACHE_STORAGE_KEY, standardMemory, STANDARD_CACHE_MAX_ENTRIES);
 const key = await computeStandardItemCacheKey(scope, item);
 standardMemory.set(key, {
  ...record,
  updatedAt: Date.now(),
 });
 persistStore(STANDARD_CACHE_STORAGE_KEY, standardMemory, STANDARD_CACHE_MAX_ENTRIES);
}
