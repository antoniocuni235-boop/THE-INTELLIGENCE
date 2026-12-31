import crypto from 'crypto';
import zlib from 'zlib';
import type { Pool } from 'pg';
import { tokenizeForRag, type RagDocument } from '../src/shared/ragEngine.js';
import type { StructuredMemoryEntry } from '../src/shared/types.js';

export interface ArchivedEventInput {
  id: string;
  timestamp: string;
  agentId: string;
  eventType: string;
  category: string;
  source: string;
  text: string;
  payload?: unknown;
  reliability?: string;
  importance?: number;
}

export interface MemoryArchiveStats {
  archivedEvents: number;
  summaries: number;
  storageBytes: number;
  lastArchivedAt: string | null;
  lastSummaryAt: string | null;
}

export interface MemorySummaryInput {
  scope: string; // agentId or GLOBAL
  periodStart: string;
  periodEnd: string;
  text: string;
  sourceCount: number;
  importance: number;
}

const IMPORTANT_TERMS = [
  'proprietario', 'regola', 'mai', 'stop loss', 'veto', 'errore', 'rischio', 'capitale',
  'demo', 'mt5', 'capital', 'memoria', 'ordine', 'decisione', 'backtest', 'oos',
];

export function normalizeMemoryText(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ').replace(/[^\p{L}\p{N} ]/gu, '').trim();
}

export function memoryDedupeHash(agentId: string, eventType: string, text: string): string {
  return crypto.createHash('sha256')
    .update(`${agentId}\n${eventType}\n${normalizeMemoryText(text)}`)
    .digest('hex');
}

export function scoreMemoryImportance(input: Pick<ArchivedEventInput, 'category' | 'text' | 'reliability' | 'eventType'>): number {
  let score = 0.35;
  const category = input.category.toUpperCase();
  if (category === 'ERROR') score += 0.3;
  if (category === 'PROCEDURAL' || category === 'STRATEGY') score += 0.22;
  if (category === 'SHARED') score += 0.15;
  if (input.reliability === 'ALTA') score += 0.12;
  if (input.eventType === 'DECISION' || input.eventType === 'OWNER_MESSAGE') score += 0.2;
  const lower = input.text.toLowerCase();
  score += Math.min(0.25, IMPORTANT_TERMS.filter((t) => lower.includes(t)).length * 0.04);
  if (input.text.length > 240) score += 0.05;
  return Number(Math.min(1, score).toFixed(4));
}

export function compressArchivePayload(payload: unknown): Buffer {
  return zlib.gzipSync(Buffer.from(JSON.stringify(payload), 'utf8'), { level: 9 });
}

export function decompressArchivePayload<T>(payload: Buffer): T {
  return JSON.parse(zlib.gunzipSync(payload).toString('utf8')) as T;
}

/** Deterministic extractive summary: no invented facts, highest-importance source lines only. */
export function buildExtractiveSummary(events: ArchivedEventInput[], scope: string): MemorySummaryInput | null {
  if (!events.length) return null;
  const ranked = [...events]
    .map((e) => ({ e, importance: e.importance ?? scoreMemoryImportance(e) }))
    .sort((a, b) => b.importance - a.importance || Date.parse(b.e.timestamp) - Date.parse(a.e.timestamp));
  const selected = ranked.slice(0, 12);
  const timestamps = events.map((e) => Date.parse(e.timestamp)).filter(Number.isFinite).sort((a, b) => a - b);
  const categories = new Map<string, number>();
  for (const e of events) categories.set(e.category, (categories.get(e.category) ?? 0) + 1);
  const categoryLine = [...categories.entries()].sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k}:${v}`).join(', ');
  const lines = selected.map(({ e }) => `- [${e.timestamp.slice(0, 10)} ${e.agentId}/${e.category}] ${e.text.replace(/\s+/g, ' ').slice(0, 260)}`);
  return {
    scope,
    periodStart: new Date(timestamps[0] ?? Date.now()).toISOString(),
    periodEnd: new Date(timestamps[timestamps.length - 1] ?? Date.now()).toISOString(),
    text: `Riassunto archivio ${scope}: ${events.length} eventi (${categoryLine}). Punti più importanti:\n${lines.join('\n')}`,
    sourceCount: events.length,
    importance: Number((selected.reduce((a, x) => a + x.importance, 0) / selected.length).toFixed(4)),
  };
}

export function structuredMemoryToArchiveEvent(m: StructuredMemoryEntry): ArchivedEventInput {
  return {
    id: m.id, timestamp: m.timestamp, agentId: m.agentId, eventType: 'MEMORY',
    category: m.category, source: m.source, text: m.text, payload: m, reliability: m.reliability,
  };
}

export async function ensureMemoryArchiveTables(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS centramind_memory_archive (
      dedupe_hash text PRIMARY KEY,
      event_id text NOT NULL,
      event_type text NOT NULL,
      agent_id text NOT NULL,
      category text NOT NULL,
      source text NOT NULL,
      reliability text,
      importance double precision NOT NULL DEFAULT 0.35,
      event_at timestamptz NOT NULL,
      first_seen_at timestamptz NOT NULL DEFAULT now(),
      last_seen_at timestamptz NOT NULL DEFAULT now(),
      seen_count integer NOT NULL DEFAULT 1,
      payload_gzip bytea NOT NULL,
      search_vector tsvector NOT NULL
    );
    CREATE INDEX IF NOT EXISTS centramind_memory_archive_search_idx
      ON centramind_memory_archive USING GIN (search_vector);
    CREATE INDEX IF NOT EXISTS centramind_memory_archive_agent_time_idx
      ON centramind_memory_archive (agent_id, event_at DESC);
    CREATE INDEX IF NOT EXISTS centramind_memory_archive_importance_idx
      ON centramind_memory_archive (importance DESC, event_at DESC);
    CREATE TABLE IF NOT EXISTS centramind_memory_summaries (
      dedupe_hash text PRIMARY KEY,
      scope text NOT NULL,
      period_start timestamptz NOT NULL,
      period_end timestamptz NOT NULL,
      source_count integer NOT NULL,
      importance double precision NOT NULL,
      summary_text text NOT NULL,
      search_vector tsvector NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS centramind_memory_summaries_search_idx
      ON centramind_memory_summaries USING GIN (search_vector);
  `);
}

export async function archiveEvents(pool: Pool, events: ArchivedEventInput[]): Promise<number> {
  if (!events.length) return 0;
  await ensureMemoryArchiveTables(pool);
  let archived = 0;
  // Dedupe inside batch first; DB primary key dedupes across restarts/mirrors.
  const unique = new Map<string, ArchivedEventInput>();
  for (const e of events) {
    if (!e.text?.trim()) continue;
    unique.set(memoryDedupeHash(e.agentId, e.eventType, e.text), e);
  }
  for (const [hash, e] of unique) {
    const importance = e.importance ?? scoreMemoryImportance(e);
    const payload = compressArchivePayload(e.payload ?? e);
    const searchText = `${e.agentId} ${e.eventType} ${e.category} ${e.source} ${e.text}`;
    await pool.query(
      `INSERT INTO centramind_memory_archive
       (dedupe_hash,event_id,event_type,agent_id,category,source,reliability,importance,event_at,payload_gzip,search_vector)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,to_tsvector('simple',$11))
       ON CONFLICT (dedupe_hash) DO UPDATE SET
         last_seen_at=now(), seen_count=centramind_memory_archive.seen_count+1,
         importance=GREATEST(centramind_memory_archive.importance,EXCLUDED.importance)`,
      [hash, e.id, e.eventType, e.agentId, e.category, e.source, e.reliability ?? null,
       importance, e.timestamp, payload, searchText],
    );
    archived++;
  }
  return archived;
}

export async function archiveSummaries(pool: Pool, summaries: MemorySummaryInput[]): Promise<number> {
  if (!summaries.length) return 0;
  await ensureMemoryArchiveTables(pool);
  let count = 0;
  for (const s of summaries) {
    const hash = crypto.createHash('sha256')
      .update(`${s.scope}\n${s.periodStart}\n${s.periodEnd}\n${s.sourceCount}\n${normalizeMemoryText(s.text)}`)
      .digest('hex');
    await pool.query(
      `INSERT INTO centramind_memory_summaries
       (dedupe_hash,scope,period_start,period_end,source_count,importance,summary_text,search_vector)
       VALUES ($1,$2,$3,$4,$5,$6,$7,to_tsvector('simple',$8))
       ON CONFLICT (dedupe_hash) DO NOTHING`,
      [hash, s.scope, s.periodStart, s.periodEnd, s.sourceCount, s.importance, s.text,
       `${s.scope} riassunto memoria ${s.text}`],
    );
    count++;
  }
  return count;
}

export async function getMemoryArchiveStats(pool: Pool): Promise<MemoryArchiveStats> {
  await ensureMemoryArchiveTables(pool);
  const result = await pool.query<{
    archived_events: string; summaries: string; storage_bytes: string;
    last_archived_at: Date | string | null; last_summary_at: Date | string | null;
  }>(`
    SELECT
      (SELECT count(*) FROM centramind_memory_archive)::text AS archived_events,
      (SELECT count(*) FROM centramind_memory_summaries)::text AS summaries,
      (pg_total_relation_size('centramind_memory_archive') +
       pg_total_relation_size('centramind_memory_summaries'))::text AS storage_bytes,
      (SELECT max(last_seen_at) FROM centramind_memory_archive) AS last_archived_at,
      (SELECT max(created_at) FROM centramind_memory_summaries) AS last_summary_at
  `);
  const row = result.rows[0];
  const iso = (v: Date | string | null) => v ? new Date(v).toISOString() : null;
  return {
    archivedEvents: Number(row?.archived_events ?? 0),
    summaries: Number(row?.summaries ?? 0),
    storageBytes: Number(row?.storage_bytes ?? 0),
    lastArchivedAt: iso(row?.last_archived_at ?? null),
    lastSummaryAt: iso(row?.last_summary_at ?? null),
  };
}

/** PostgreSQL FTS prefilter + importance/recency; payload decompressed only for top hits. */
export async function searchMemoryArchive(
  pool: Pool,
  query: string,
  options?: { agentId?: string; limit?: number },
): Promise<RagDocument[]> {
  const terms = [...new Set(tokenizeForRag(query))].slice(0, 12);
  if (!terms.length) return [];
  await ensureMemoryArchiveTables(pool);
  const limit = Math.min(20, Math.max(1, options?.limit ?? 8));
  const tsQuery = terms.join(' | ');
  const result = await pool.query<{
    event_id: string; event_type: string; agent_id: string; category: string;
    source: string; event_at: Date | string; payload_gzip: Buffer; rank: number;
  }>(
    `SELECT event_id,event_type,agent_id,category,source,event_at,payload_gzip,
            (ts_rank_cd(search_vector,to_tsquery('simple',$1)) * 2 + importance +
             CASE WHEN agent_id=$2 THEN 0.35 WHEN agent_id='SHARED' THEN 0.15 ELSE 0 END) AS rank
       FROM centramind_memory_archive
      WHERE search_vector @@ to_tsquery('simple',$1)
      ORDER BY rank DESC, event_at DESC
      LIMIT $3`,
    [tsQuery, options?.agentId ?? '', limit],
  );
  const docs: RagDocument[] = [];
  for (const row of result.rows) {
    try {
      const payload = decompressArchivePayload<Record<string, unknown>>(row.payload_gzip);
      const text = typeof payload.text === 'string' ? payload.text
        : typeof payload.message === 'string' ? payload.message
        : JSON.stringify(payload).slice(0, 800);
      docs.push({
        id: `archive:${row.event_id}`,
        sourceType: 'MEMORY',
        category: `ARCHIVIO/${row.category}`,
        agentId: row.agent_id,
        title: `${row.event_type} · ${row.source}`,
        content: text,
        timestamp: new Date(row.event_at).toISOString(),
      });
    } catch { /* corrupted archive row skipped, active memory remains */ }
  }
  const summaries = await pool.query<{
    scope: string; period_end: Date | string; summary_text: string;
  }>(
    `SELECT scope,period_end,summary_text FROM centramind_memory_summaries
      WHERE search_vector @@ to_tsquery('simple',$1)
      ORDER BY ts_rank_cd(search_vector,to_tsquery('simple',$1)) DESC, period_end DESC LIMIT 3`,
    [tsQuery],
  ).catch(() => ({ rows: [] as { scope: string; period_end: Date | string; summary_text: string }[] }));
  for (const s of summaries.rows) {
    docs.push({
      id: `summary:${s.scope}:${new Date(s.period_end).toISOString()}`,
      sourceType: 'MEMORY', category: 'RIASSUNTO_ARCHIVIO', agentId: s.scope,
      title: `Riassunto memoria ${s.scope}`, content: s.summary_text,
      timestamp: new Date(s.period_end).toISOString(),
    });
  }
  return docs;
}
