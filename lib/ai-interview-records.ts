// Persistent D1 storage for AI Interview Lab outputs (`jd-research` & `architect`).
// Ensures generated reports, study roadmaps, topic question banks, multi-turn mock interviews,
// and even in-progress background tasks survive page navigation, refreshes, and device switches.

import { studyDb } from '@/db/study';

export type AiInterviewKind = 'jd-research' | 'architect';
export type AiInterviewStatus = 'running' | 'completed' | 'error';

export type AiInterviewRecordRow<T = Record<string, unknown>> = {
 id: string;
 userId: string;
 kind: AiInterviewKind;
 title: string;
 subtitle: string;
 status: AiInterviewStatus;
 interactionId: string;
 payload: T;
 createdAt: number;
 updatedAt: number;
};

type DbRow = {
 id: string;
 user_id: string;
 kind: string;
 title: string;
 subtitle: string;
 status: string;
 interaction_id: string;
 payload: string;
 created_at: number;
 updated_at: number;
};

const MAX_RECORDS_PER_KIND = 30;
const MAX_PAYLOAD_BYTES = 350_000;

function parseRow<T>(r: DbRow): AiInterviewRecordRow<T> | null {
 try {
  return {
   id: r.id,
   userId: r.user_id,
   kind: r.kind === 'architect' ? 'architect' : 'jd-research',
   title: r.title,
   subtitle: r.subtitle || '',
   status: r.status === 'running' || r.status === 'error' ? r.status : 'completed',
   interactionId: r.interaction_id || '',
   payload: JSON.parse(r.payload) as T,
   createdAt: Number(r.created_at) || 0,
   updatedAt: Number(r.updated_at) || 0,
  };
 } catch {
  return null;
 }
}

export type AiInterviewSummaryRow = {
 id: string;
 userId: string;
 kind: AiInterviewKind;
 title: string;
 subtitle: string;
 status: AiInterviewStatus;
 interactionId: string;
 payload: {
  kind?: string;
  pipeline?: string;
  startedAt?: number;
  durationMs?: number;
  model?: string;
  cacheKey?: string;
  stage1CacheKey?: string;
  stage?: number;
  cached?: boolean;
  stage1Cached?: boolean;
  imported?: unknown;
  usage?: unknown;
  error?: string;
  summaryOnly: true;
  roleTitle?: string;
 };
 createdAt: number;
 updatedAt: number;
};

type SummaryDbRow = {
 id: string;
 user_id: string;
 kind: string;
 title: string;
 subtitle: string;
 status: string;
 interaction_id: string;
 created_at: number;
 updated_at: number;
 p_kind: string | null;
 p_pipeline: string | null;
 p_started_at: number | null;
 p_duration_ms: number | null;
 p_model: string | null;
 p_cache_key: string | null;
 p_stage1_cache_key: string | null;
 p_stage: number | null;
 p_cached: number | null;
 p_stage1_cached: number | null;
 p_imported: string | null;
 p_usage: string | null;
 p_error: string | null;
 p_role_title: string | null;
};

export async function listAiInterviewRecordSummaries(
 userId: string,
 kind: AiInterviewKind,
): Promise<AiInterviewSummaryRow[]> {
 try {
  const res = await studyDb()
   .prepare(
    `SELECT
       id, user_id, kind, title, subtitle, status, interaction_id, created_at, updated_at,
       json_extract(payload, '$.kind') AS p_kind,
       json_extract(payload, '$.pipeline') AS p_pipeline,
       json_extract(payload, '$.startedAt') AS p_started_at,
       json_extract(payload, '$.durationMs') AS p_duration_ms,
       json_extract(payload, '$.model') AS p_model,
       json_extract(payload, '$.cacheKey') AS p_cache_key,
       json_extract(payload, '$.stage1CacheKey') AS p_stage1_cache_key,
       json_extract(payload, '$.stage') AS p_stage,
       json_extract(payload, '$.cached') AS p_cached,
       json_extract(payload, '$.stage1Cached') AS p_stage1_cached,
       json_extract(payload, '$.imported') AS p_imported,
       json_extract(payload, '$.usage') AS p_usage,
       json_extract(payload, '$.error') AS p_error,
       json_extract(payload, '$.report.roleTitle') AS p_role_title
     FROM ai_interview_records
     WHERE user_id = ? AND kind = ?
     ORDER BY updated_at DESC
     LIMIT ?`,
   )
   .bind(userId, kind, MAX_RECORDS_PER_KIND)
   .all<SummaryDbRow>();
  const tryJson = (raw: string | null) => {
   if (!raw) return undefined;
   try {
    return JSON.parse(raw) as unknown;
   } catch {
    return undefined;
   }
  };
  return (res.results ?? []).map(r => ({
   id: r.id,
   userId: r.user_id,
   kind: r.kind === 'architect' ? 'architect' : 'jd-research',
   title: r.title,
   subtitle: r.subtitle || '',
   status: r.status === 'running' || r.status === 'error' ? r.status : 'completed',
   interactionId: r.interaction_id || '',
   payload: {
    ...(r.p_kind ? { kind: String(r.p_kind) } : {}),
    ...(r.p_pipeline ? { pipeline: String(r.p_pipeline) } : {}),
    ...(r.p_started_at != null ? { startedAt: Number(r.p_started_at) } : {}),
    ...(r.p_duration_ms != null ? { durationMs: Number(r.p_duration_ms) } : {}),
    ...(r.p_model ? { model: String(r.p_model) } : {}),
    ...(r.p_cache_key ? { cacheKey: String(r.p_cache_key) } : {}),
    ...(r.p_stage1_cache_key ? { stage1CacheKey: String(r.p_stage1_cache_key) } : {}),
    ...(r.p_stage != null ? { stage: Number(r.p_stage) } : {}),
    ...(r.p_cached != null ? { cached: Boolean(r.p_cached) } : {}),
    ...(r.p_stage1_cached != null ? { stage1Cached: Boolean(r.p_stage1_cached) } : {}),
    ...(r.p_imported ? { imported: tryJson(r.p_imported) } : {}),
    ...(r.p_usage ? { usage: tryJson(r.p_usage) } : {}),
    ...(r.p_error ? { error: String(r.p_error) } : {}),
    ...(r.p_role_title ? { roleTitle: String(r.p_role_title) } : {}),
    summaryOnly: true as const,
   },
   createdAt: Number(r.created_at) || 0,
   updatedAt: Number(r.updated_at) || 0,
  }));
 } catch {
  return [];
 }
}

export async function listAiInterviewRecords<T = Record<string, unknown>>(
 userId: string,
 kind: AiInterviewKind,
): Promise<AiInterviewRecordRow<T>[]> {
 try {
  const res = await studyDb()
   .prepare(
    `SELECT id, user_id, kind, title, subtitle, status, interaction_id, payload, created_at, updated_at
     FROM ai_interview_records
     WHERE user_id = ? AND kind = ?
     ORDER BY updated_at DESC
     LIMIT ?`,
   )
   .bind(userId, kind, MAX_RECORDS_PER_KIND)
   .all<DbRow>();
  return res.results.map(r => parseRow<T>(r)).filter((x): x is AiInterviewRecordRow<T> => x !== null);
 } catch {
  return [];
 }
}

export async function getAiInterviewRecord<T = Record<string, unknown>>(
 userId: string,
 id: string,
): Promise<AiInterviewRecordRow<T> | null> {
 try {
  const row = await studyDb()
   .prepare(
    `SELECT id, user_id, kind, title, subtitle, status, interaction_id, payload, created_at, updated_at
     FROM ai_interview_records
     WHERE id = ? AND user_id = ?`,
   )
   .bind(id, userId)
   .first<DbRow>();
  return row ? parseRow<T>(row) : null;
 } catch {
  return null;
 }
}

export async function saveAiInterviewRecord(rec: {
 id: string;
 userId: string;
 kind: AiInterviewKind;
 title: string;
 subtitle?: string;
 status: AiInterviewStatus;
 interactionId?: string;
 payload: unknown;
 createdAt?: number;
}): Promise<boolean> {
 const json = JSON.stringify(rec.payload);
 if (json.length > MAX_PAYLOAD_BYTES) return false;
 const now = Date.now();
 const created = rec.createdAt || now;
 const title = (rec.title || '未命名记录').trim().slice(0, 120);
 const subtitle = (rec.subtitle || '').trim().slice(0, 80);
 const interactionId = (rec.interactionId || '').trim().slice(0, 180);

 try {
  const db = studyDb();
  await db
   .prepare(
    `INSERT INTO ai_interview_records(id, user_id, kind, title, subtitle, status, interaction_id, payload, created_at, updated_at)
     VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       title = excluded.title,
       subtitle = excluded.subtitle,
       status = excluded.status,
       interaction_id = CASE WHEN excluded.interaction_id <> '' THEN excluded.interaction_id ELSE ai_interview_records.interaction_id END,
       payload = excluded.payload,
       updated_at = excluded.updated_at
     WHERE ai_interview_records.user_id = excluded.user_id`,
   )
   .bind(rec.id, rec.userId, rec.kind, title, subtitle, rec.status, interactionId, json, created, now)
   .run();

  // Cap stored records per user+kind cleanly
  await db
   .prepare(
    `DELETE FROM ai_interview_records
     WHERE user_id = ? AND kind = ? AND id NOT IN (
       SELECT id FROM ai_interview_records
       WHERE user_id = ? AND kind = ?
       ORDER BY updated_at DESC
       LIMIT ?
     )`,
   )
   .bind(rec.userId, rec.kind, rec.userId, rec.kind, MAX_RECORDS_PER_KIND)
   .run()
   .catch(() => {});

  return true;
 } catch {
  return false;
 }
}

export async function deleteAiInterviewRecord(userId: string, id: string): Promise<void> {
 try {
  await studyDb()
   .prepare('DELETE FROM ai_interview_records WHERE id = ? AND user_id = ?')
   .bind(id, userId)
   .run();
 } catch {}
}
