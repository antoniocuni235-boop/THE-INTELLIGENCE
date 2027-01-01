import fs from 'fs';
import path from 'path';
import { Pool, type PoolClient } from 'pg';
import { DEFAULT_CONFIG } from '../src/shared/riskEngine';
import { createInitialAgents } from '../src/shared/rosterAndLibrary';
import { INITIAL_KNOWLEDGE_BASE } from '../src/shared/initialKnowledge';
import { createStructuredMemoryEntry } from '../src/shared/intelligenceCity';
import type {
  Agent,
  AgentDialogue,
  AuditLog,
  ChatMessage,
  DecisionRecord,
  MarketSnapshot,
  MemoryCategory,
  NewsItem,
  OfficeConfig,
  OwnerActionLog,
  PaperTrade,
  PendingRiskConfirmation,
  StructuredMemoryEntry,
  StudyRecord,
  TradeReviewRecord,
  AgentWorkTask,
} from '../src/shared/types';
import type { BacktestStrategyKey } from '../src/shared/indicators';
import {
  archiveEvents, archiveSummaries, buildExtractiveSummary, getMemoryArchiveStats,
  searchMemoryArchive, structuredMemoryToArchiveEvent,
  type ArchivedEventInput, type MemoryArchiveStats,
} from './memoryArchive';
import type { RagDocument } from '../src/shared/ragEngine';
import { computeAgentMotivation } from '../src/shared/liveRealism';

export const ACTIVE_MEMORY_CAP = 12000;
export const ACTIVE_AGENT_NOTES_CAP = 1000;

export interface PersistentDbState {
  schemaVersion: number;
  createdAt: string;
  lastScanAt: string | null;
  lastScanStatus: 'MAI_ESEGUITO' | 'OK' | 'PARZIALE' | 'ERRORE';
  nextTicketNumber: number;
  config: OfficeConfig;
  agents: Agent[];
  markets: MarketSnapshot[];
  news: NewsItem[];
  studies: StudyRecord[];
  decisions: DecisionRecord[];
  paperTrades: PaperTrade[];
  messages: ChatMessage[];
  agentDialogues: AgentDialogue[];
  auditLogs: AuditLog[];
  ownerActions: OwnerActionLog[];
  signalsCount: number;
  activeMeetingSummary: string | null;
  lastError: string | null;
  activeStrategyKey: BacktestStrategyKey;
  strategySwitchesCount: number;
  lastStudyAutoAt: string | null;
  lastMeetingAutoAt: string | null;
  tradeReviews: TradeReviewRecord[];
  structuredMemories: StructuredMemoryEntry[];
  killSwitchActive: boolean;
  tradingHoldActive: boolean;
  researchModeActive: boolean;
  pendingRiskConfirmation: PendingRiskConfirmation | null;
  mt5HeartbeatAt: string | null;
  memoryArchiveCursorAt: string | null;
  memorySummaries: string[];
  workTasks: AgentWorkTask[];
}

const DEFAULT_DB_DIR = path.resolve(process.cwd(), 'data');

function resolveDbPath(): string {
  const custom = process.env.DB_PATH?.trim();
  if (custom) {
    const resolved = path.resolve(process.cwd(), custom);
    if (resolved.startsWith(process.cwd() + path.sep) || resolved.startsWith('/tmp' + path.sep)) {
      return resolved;
    }
  }
  return path.join(DEFAULT_DB_DIR, 'office-db.json');
}

export const DB_FILE_PATH = resolveDbPath();

export type PersistenceMode = 'postgres' | 'file';

export interface MemoryPersistenceStatus {
  activeMemories: number;
  activeMemoryCap: number;
  archivedEvents: number;
  summaries: number;
  storageBytes: number;
  archiveHealthy: boolean;
  backupArchiveHealthy: boolean;
  lastArchivedAt: string | null;
  lastSummaryAt: string | null;
  deletionPolicy: string;
}

export interface PersistenceStatus {
  mode: PersistenceMode;
  databaseConfigured: boolean;
  healthy: boolean;
  lastSavedAt: string | null;
  lastLoadedAt: string | null;
  pendingSave: boolean;
  backupConfigured: boolean;
  backupHealthy: boolean;
  backupLastSavedAt: string | null;
  backupLastLoadedAt: string | null;
  memory: MemoryPersistenceStatus;
}

const persistenceStatus: PersistenceStatus = {
  mode: 'file',
  databaseConfigured: Boolean(process.env.DATABASE_URL?.trim()),
  healthy: true,
  lastSavedAt: null,
  lastLoadedAt: null,
  pendingSave: false,
  backupConfigured: Boolean(process.env.BACKUP_DATABASE_URL?.trim()),
  backupHealthy: false,
  backupLastSavedAt: null,
  backupLastLoadedAt: null,
  memory: {
    activeMemories: 0, activeMemoryCap: ACTIVE_MEMORY_CAP, archivedEvents: 0,
    summaries: 0, storageBytes: 0, archiveHealthy: false, backupArchiveHealthy: false,
    lastArchivedAt: null, lastSummaryAt: null,
    deletionPolicy: 'Archivio PostgreSQL senza cancellazione automatica finché storage disponibile; cap solo memoria attiva RAM/JSONB.',
  },
};

export function getPersistenceStatus(): PersistenceStatus {
  persistenceStatus.memory.activeMemories = cachedState?.structuredMemories.length ?? persistenceStatus.memory.activeMemories;
  return { ...persistenceStatus, memory: { ...persistenceStatus.memory }, pendingSave: persistenceStatus.pendingSave || saveTimer !== null || saveInFlight !== null };
}

export function createEmptyState(): PersistentDbState {
  const now = new Date().toISOString();
  return {
    schemaVersion: 2,
    createdAt: now,
    lastScanAt: null,
    lastScanStatus: 'MAI_ESEGUITO',
    nextTicketNumber: 1,
    config: { ...DEFAULT_CONFIG },
    agents: createInitialAgents(),
    markets: [],
    news: [],
    studies: [],
    decisions: [],
    paperTrades: [],
    messages: [],
    agentDialogues: [],
    auditLogs: [
      {
        id: `log_init_${Date.now()}`,
        timestamp: now,
        category: 'SISTEMA',
        agentId: 'memory_keeper',
        agentName: 'Valentina Riva (Pattern Recognition)',
        message:
          'Intelligence City v3.0 inizializzata: 30 AI Trading Agents specializzati, base di conoscenza precaricata e memoria strutturata a 6 strati, soldi reali bloccati.',
      },
    ],
    ownerActions: [],
    signalsCount: 0,
    activeMeetingSummary: null,
    lastError: null,
    activeStrategyKey: 'regime_adaptive_combo',
    strategySwitchesCount: 0,
    lastStudyAutoAt: null,
    lastMeetingAutoAt: null,
    tradeReviews: [],
    structuredMemories: [],
    killSwitchActive: false,
    tradingHoldActive: false,
    researchModeActive: false,
    pendingRiskConfirmation: null,
    mt5HeartbeatAt: null,
    memoryArchiveCursorAt: null,
    memorySummaries: [],
    workTasks: [],
  };
}

let cachedState: PersistentDbState | null = null;

function mergeAgentsWithV2Roster(existing: Agent[]): Agent[] {
  const roster = createInitialAgents();
  const rosterById = new Map(roster.map((a) => [a.id, a]));
  const merged = existing.map((ag) => {
    const fresh = rosterById.get(ag.id);
    if (!fresh) return ag;
    return {
      ...ag,
      label: fresh.label,
      codeNumber: fresh.codeNumber,
      role: fresh.role,
      department: fresh.department,
      specialties: fresh.specialties,
      personality: fresh.personality,
      visual: {
        ...ag.visual,
        presentation: fresh.visual.presentation,
        hairStyle: fresh.visual.hairStyle,
        tie: fresh.visual.tie,
        deskIndex: fresh.visual.deskIndex,
      },
    };
  });
  const existingIds = new Set(merged.map((a) => a.id));
  for (const fresh of roster) {
    if (!existingIds.has(fresh.id)) {
      merged.push(fresh);
    }
  }
  for (const ag of merged) {
    if (!ag.motivation) ag.motivation = computeAgentMotivation({agentId:ag.id, netPnl:ag.measuredPnl, studyCount:ag.studyCount, measuredTrades:ag.measuredTrades, currentZone:ag.currentZone});
  }
  return merged;
}

function seedInitialKnowledge(agents: Agent[], structuredMemories: StructuredMemoryEntry[]): StructuredMemoryEntry[] {
  const existingTexts = new Set(structuredMemories.map((m) => `${m.agentId}::${m.text.slice(0, 48)}`));
  const added: StructuredMemoryEntry[] = [];
  for (const item of INITIAL_KNOWLEDGE_BASE) {
    const key = `${item.agentId}::${item.text.slice(0, 48)}`;
    if (!existingTexts.has(key)) {
      existingTexts.add(key);
      added.push(
        createStructuredMemoryEntry({
          agentId: item.agentId,
          category: item.category,
          source: item.source,
          reliability: 'ALTA',
          context: item.context,
          text: item.text,
        }),
      );
    }
    if (item.agentId !== 'SHARED') {
      const ag = agents.find((a) => a.id === item.agentId);
      if (ag && !ag.memoryNotes.some((n) => n.includes(item.text.slice(0, 36)))) {
        ag.memoryNotes.unshift(`[BASE DI CONOSCENZA] ${item.text}`);
        if (ag.memoryNotes.length > ACTIVE_AGENT_NOTES_CAP) ag.memoryNotes = ag.memoryNotes.slice(0, ACTIVE_AGENT_NOTES_CAP);
      }
    }
  }
  return [...structuredMemories, ...added].slice(0, ACTIVE_MEMORY_CAP);
}

/**
 * Dedupe per chiave conservando la posizione della prima occorrenza.
 * `prefer(candidate, current)` true = la copia successiva è migliore (es. task completato vs in coda, mercato più fresco).
 */
function dedupeBy<T>(items: T[], keyOf: (item: T) => string, prefer?: (candidate: T, current: T) => boolean): T[] {
  const indexByKey = new Map<string, number>();
  const out: T[] = [];
  for (const item of items) {
    const key = keyOf(item);
    const existingIndex = indexByKey.get(key);
    if (existingIndex === undefined) {
      indexByKey.set(key, out.length);
      out.push(item);
    } else if (prefer?.(item, out[existingIndex])) {
      out[existingIndex] = item;
    }
  }
  return out;
}

const timeOf = (value: string | null | undefined): number => {
  const parsed = Date.parse(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
};
// Task con stesso id: vince lo stato più avanzato, così un COMPLETATO non risorge IN_CODA da una copia vecchia.
const taskStatusRank = (t: AgentWorkTask): number =>
  t.status === 'COMPLETATO' ? 5 : t.status === 'FALLITO' ? 4 : t.status === 'BLOCCATO_APPROVAZIONE' ? 3 : t.status === 'IN_CORSO' ? 2 : 1;

export function normalizeState(parsed: Partial<PersistentDbState> | null | undefined): PersistentDbState | null {
  if (!parsed || !Array.isArray(parsed.agents) || parsed.agents.length < 24) return null;
  // Dedupe agenti per id prima del merge roster (che riaggiunge eventuali agenti mancanti).
  const mergedAgents = mergeAgentsWithV2Roster(dedupeBy(parsed.agents, (a) => String(a?.id ?? '').trim()));
  const rawLoaded: StructuredMemoryEntry[] = Array.isArray(parsed.structuredMemories)
    ? [...parsed.structuredMemories]
    : [];
  if (rawLoaded.length === 0) {
    for (const ag of mergedAgents) {
      for (const rawNote of ag.memoryNotes.slice(0, 3)) {
        const cleaned = rawNote.replace(/^\[[^\]]+\]\s*/, '').trim();
        if (!cleaned) continue;
        rawLoaded.push(
          createStructuredMemoryEntry({
            agentId: ag.id,
            text: cleaned,
            source: `${ag.codeNumber ? `${ag.codeNumber} ` : ''}${ag.name} (${ag.role})`,
            reliability: 'ALTA',
            context: 'SISTEMA',
          }),
        );
      }
    }
    rawLoaded.splice(120);
  }
  const loadedStructured = seedInitialKnowledge(mergedAgents, rawLoaded);
  const empty = createEmptyState();
  return {
    ...empty,
    ...parsed,
    schemaVersion: 5,
    agents: mergedAgents,
    // Dedupe mercati per simbolo (case-insensitive): a parità di posizione vince snapshot più fresco, poi prezzo presente.
    markets: Array.isArray(parsed.markets)
      ? dedupeBy(
          parsed.markets,
          (m) => String(m?.symbol ?? '').trim().toUpperCase(),
          (candidate, current) =>
            timeOf(candidate?.timestamp) > timeOf(current?.timestamp) ||
            (timeOf(candidate?.timestamp) === timeOf(current?.timestamp) && candidate?.price != null && current?.price == null),
        )
      : [],
    news: Array.isArray(parsed.news) ? parsed.news : [],
    studies: Array.isArray(parsed.studies) ? parsed.studies : [],
    decisions: Array.isArray(parsed.decisions) ? parsed.decisions : [],
    paperTrades: Array.isArray(parsed.paperTrades) ? parsed.paperTrades : [],
    messages: Array.isArray(parsed.messages) ? parsed.messages : [],
    agentDialogues: Array.isArray(parsed.agentDialogues) ? parsed.agentDialogues : [],
    auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : empty.auditLogs,
    ownerActions: Array.isArray(parsed.ownerActions) ? parsed.ownerActions : [],
    tradeReviews: Array.isArray(parsed.tradeReviews) ? parsed.tradeReviews : [],
    structuredMemories: loadedStructured,
    killSwitchActive: Boolean(parsed.killSwitchActive),
    tradingHoldActive: Boolean(parsed.tradingHoldActive),
    researchModeActive: Boolean(parsed.researchModeActive),
    pendingRiskConfirmation: parsed.pendingRiskConfirmation ?? null,
    mt5HeartbeatAt: parsed.mt5HeartbeatAt ?? null,
    memoryArchiveCursorAt: parsed.memoryArchiveCursorAt ?? null,
    memorySummaries: Array.isArray(parsed.memorySummaries) ? parsed.memorySummaries.slice(0, 200) : [],
    // Dedupe task per id prima del cap: duplicati non devono rubare posto a task veri.
    workTasks: Array.isArray(parsed.workTasks)
      ? dedupeBy(
          parsed.workTasks,
          (t) => String(t?.id ?? '').trim(),
          (candidate, current) =>
            taskStatusRank(candidate) > taskStatusRank(current) ||
            (taskStatusRank(candidate) === taskStatusRank(current) &&
              timeOf(candidate?.updatedAt ?? candidate?.createdAt) > timeOf(current?.updatedAt ?? current?.createdAt)),
        ).slice(0, 500)
      : [],
    config: {
      ...DEFAULT_CONFIG,
      ...(parsed.config ?? {}),
      maxRiskPerTradePct: Math.min(2.0, Math.max(0.25, Number(parsed.config?.maxRiskPerTradePct ?? 1.0))),
      paperSimulationRiskPct: Math.min(100, Math.max(0.25, Number(parsed.config?.paperSimulationRiskPct ?? 1.0))),
      realMoneyLocked: true,
    },
  };
}

export function serializeState(state: PersistentDbState): string {
  return JSON.stringify(state);
}

export function deserializeState(raw: string | Partial<PersistentDbState>): PersistentDbState | null {
  try {
    const parsed = typeof raw === 'string' ? (JSON.parse(raw) as Partial<PersistentDbState>) : raw;
    return normalizeState(parsed);
  } catch {
    return null;
  }
}

/** PostgreSQL wins; an existing local file is migrated only when PostgreSQL is empty. */
export function chooseInitialState(
  postgresState: PersistentDbState | null,
  fileState: PersistentDbState | null,
): { state: PersistentDbState; source: 'postgres' | 'file-migration' | 'seed' } {
  if (postgresState) return { state: postgresState, source: 'postgres' };
  if (fileState) return { state: fileState, source: 'file-migration' };
  const state = createEmptyState();
  state.structuredMemories = seedInitialKnowledge(state.agents, state.structuredMemories);
  return { state, source: 'seed' };
}

export interface StateCandidate {
  state: PersistentDbState;
  updatedAt: string | Date | null;
  source: 'postgres' | 'backup' | 'file-migration';
}

function candidateTime(candidate: StateCandidate): number {
  const value = candidate.updatedAt instanceof Date ? candidate.updatedAt.getTime() : Date.parse(candidate.updatedAt ?? '');
  return Number.isFinite(value) ? value : 0;
}

/** Newest valid DB state wins; primary wins ties, backup rescues empty/stale primary. */
export function chooseMostRecentState(
  primary: StateCandidate | null,
  backup: StateCandidate | null,
  file: StateCandidate | null = null,
): { state: PersistentDbState; source: StateCandidate['source'] | 'seed'; updatedAt: string | null } {
  const candidates = [primary, backup, file].filter((c): c is StateCandidate => Boolean(c));
  if (!candidates.length) {
    const chosen = chooseInitialState(null, null);
    return { state: chosen.state, source: 'seed', updatedAt: null };
  }
  const priority = { postgres: 3, backup: 2, 'file-migration': 1 } as const;
  candidates.sort((a, b) => candidateTime(b) - candidateTime(a) || priority[b.source] - priority[a.source]);
  const winner = candidates[0];
  return {
    state: winner.state,
    source: winner.source,
    updatedAt: winner.updatedAt instanceof Date ? winner.updatedAt.toISOString() : winner.updatedAt,
  };
}

export type StateWriter = (state: PersistentDbState) => Promise<void>;

/** Mirror one snapshot to every configured store; one failure does not block the other. */
export async function mirrorStateToStores(
  state: PersistentDbState,
  writers: StateWriter[],
): Promise<PromiseSettledResult<void>[]> {
  return Promise.allSettled(writers.map((write) => write(state)));
}

export function trimState(state: PersistentDbState): PersistentDbState {
  // High finite safety caps: permanent memory without unbounded JSONB growth.
  if (state.auditLogs.length > 5000) state.auditLogs = state.auditLogs.slice(0, 5000);
  if (state.messages.length > 3000) state.messages = state.messages.slice(-3000);
  if (state.agentDialogues.length > 3000) state.agentDialogues = state.agentDialogues.slice(0, 3000);
  if (state.decisions.length > 3000) state.decisions = state.decisions.slice(0, 3000);
  if (state.studies.length > 3000) state.studies = state.studies.slice(0, 3000);
  if (state.ownerActions.length > 3000) state.ownerActions = state.ownerActions.slice(0, 3000);
  if (state.tradeReviews.length > 3000) state.tradeReviews = state.tradeReviews.slice(0, 3000);
  if (state.structuredMemories.length > ACTIVE_MEMORY_CAP) state.structuredMemories = state.structuredMemories.slice(0, ACTIVE_MEMORY_CAP);
  for (const agent of state.agents) {
    if (agent.memoryNotes.length > ACTIVE_AGENT_NOTES_CAP) agent.memoryNotes = agent.memoryNotes.slice(0, ACTIVE_AGENT_NOTES_CAP);
  }
  state.config.realMoneyLocked = true;
  return state;
}

function loadFileState(): PersistentDbState | null {
  try {
    if (!fs.existsSync(DB_FILE_PATH)) return null;
    return deserializeState(fs.readFileSync(DB_FILE_PATH, 'utf-8'));
  } catch (err) {
    console.error('[DB] File locale non leggibile; conservo copia corrotta e uso fallback sicuro.');
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      fs.copyFileSync(DB_FILE_PATH, `${DB_FILE_PATH}.corrupt-${stamp}`);
    } catch {
      // Original file remains untouched if the safety copy cannot be made.
    }
    return null;
  }
}

function saveFileState(state: PersistentDbState): void {
  const dir = path.dirname(DB_FILE_PATH);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${DB_FILE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_FILE_PATH);
  maybeWriteBackup(DB_FILE_PATH);
}

export function loadDb(): PersistentDbState {
  if (cachedState) return cachedState;
  const chosen = chooseInitialState(null, loadFileState());
  cachedState = trimState(chosen.state);
  persistenceStatus.mode = 'file';
  persistenceStatus.lastLoadedAt = new Date().toISOString();
  if (chosen.source === 'seed') saveDb(cachedState);
  return cachedState;
}

let pool: Pool | null = null;
let backupPool: Pool | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let saveInFlight: Promise<void> | null = null;
let saveDirty = false;

function databaseStateId(): string {
  const raw = process.env.DATABASE_STATE_ID?.trim() || 'main';
  return /^[a-zA-Z0-9_-]{1,64}$/.test(raw) ? raw : 'main';
}

function createPool(connectionString: string, sslEnv: string | undefined, label: 'primario' | 'backup'): Pool {
  const sslSetting = sslEnv?.trim().toLowerCase();
  const created = new Pool({
    connectionString,
    max: 3,
    connectionTimeoutMillis: 4_000,
    query_timeout: 6_000,
    idleTimeoutMillis: 30_000,
    ...(sslSetting === 'true' || sslSetting === 'require'
      ? { ssl: { rejectUnauthorized: false } }
      : sslSetting === 'false'
        ? { ssl: false }
        : {}),
  });
  created.on('error', () => {
    if (label === 'backup') persistenceStatus.backupHealthy = false;
    else persistenceStatus.healthy = false;
    console.error(`[DB] Errore pool PostgreSQL ${label}; altra copia/fallback resta attivo.`);
  });
  return created;
}

async function ensureStateTable(target: Pool): Promise<void> {
  await target.query(`
    CREATE TABLE IF NOT EXISTS centramind_state (
      id text PRIMARY KEY,
      state jsonb NOT NULL,
      schema_version integer NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `);
}

async function readPostgresCandidate(
  target: Pool,
  source: 'postgres' | 'backup',
): Promise<StateCandidate | null> {
  await ensureStateTable(target);
  const result = await target.query<{ state: Partial<PersistentDbState>; updated_at: Date | string }>(
    'SELECT state, updated_at FROM centramind_state WHERE id = $1',
    [databaseStateId()],
  );
  if (!result.rows[0]) return null;
  const state = normalizeState(result.rows[0].state);
  return state ? { state, updatedAt: result.rows[0].updated_at, source } : null;
}

async function savePostgresStateToPool(
  target: Pool,
  state: PersistentDbState,
  label: 'primario' | 'backup',
): Promise<void> {
  const client: PoolClient = await target.connect();
  try {
    await client.query('BEGIN');
    await ensureStateTable(client as unknown as Pool);
    await client.query(
      `INSERT INTO centramind_state (id, state, schema_version, updated_at)
       VALUES ($1, $2::jsonb, $3, now())
       ON CONFLICT (id) DO UPDATE
       SET state = EXCLUDED.state,
           schema_version = EXCLUDED.schema_version,
           updated_at = now()`,
      [databaseStateId(), serializeState(state), state.schemaVersion],
    );
    await client.query('COMMIT');
    const now = new Date().toISOString();
    if (label === 'backup') {
      persistenceStatus.backupHealthy = true;
      persistenceStatus.backupLastSavedAt = now;
    } else {
      persistenceStatus.healthy = true;
      persistenceStatus.lastSavedAt = now;
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    if (label === 'backup') persistenceStatus.backupHealthy = false;
    else persistenceStatus.healthy = false;
    throw err;
  } finally {
    client.release();
  }
}


const pendingArchiveEvents: ArchivedEventInput[] = [];
let archiveMaintenanceInFlight: Promise<void> | null = null;

export function collectArchivableEvents(state: PersistentDbState, sinceIso: string | null): ArchivedEventInput[] {
  const since = sinceIso ? Date.parse(sinceIso) : Number.NEGATIVE_INFINITY;
  const keep = (timestamp: string) => !Number.isFinite(since) || Date.parse(timestamp) >= since;
  const events: ArchivedEventInput[] = [];
  for (const m of state.structuredMemories) if (keep(m.timestamp)) events.push(structuredMemoryToArchiveEvent(m));
  for (const l of state.auditLogs) if (keep(l.timestamp)) events.push({
    id: l.id, timestamp: l.timestamp, agentId: l.agentId ?? 'SHARED', eventType: 'AUDIT',
    category: l.category, source: l.agentName, text: l.message, payload: l,
  });
  for (const m of state.messages) if (keep(m.timestamp)) events.push({
    id: m.id, timestamp: m.timestamp, agentId: m.targetAgentId, eventType: m.senderType === 'PROPRIETARIO' ? 'OWNER_MESSAGE' : 'CHAT_MESSAGE',
    category: 'SHARED', source: m.senderName, text: m.text, payload: m, reliability: 'ALTA',
  });
  for (const d of state.agentDialogues) if (keep(d.timestamp)) events.push({
    id: d.id, timestamp: d.timestamp, agentId: d.fromAgentId, eventType: 'DIALOGUE',
    category: 'SHARED', source: `${d.fromAgentName} → ${d.toAgentName}`,
    text: `${d.topic}: ${d.message} | ${d.reply} | ${d.memorySaved}`, payload: d,
  });
  for (const d of state.decisions) if (keep(d.timestamp)) events.push({
    id: d.id, timestamp: d.timestamp, agentId: d.proposedBy, eventType: 'DECISION',
    category: d.action === 'VETO_BLOCCATO' ? 'ERROR' : 'STRATEGY', source: d.proposedBy,
    text: `${d.symbol} ${d.direction} ${d.action}: ${d.reason}`, payload: d, reliability: 'ALTA',
  });
  for (const st of state.studies) if (keep(st.timestamp)) events.push({
    id: st.id, timestamp: st.timestamp, agentId: st.agentId, eventType: 'STUDY',
    category: 'SEMANTIC', source: st.authorOrSource ?? st.agentName,
    text: `${st.title}: ${st.conceptLearned} ${st.hypothesis} Esito ${st.outcome}`, payload: st,
  });
  for (const r of state.tradeReviews) if (keep(r.timestamp)) events.push({
    id: r.id, timestamp: r.timestamp, agentId: 'SHARED', eventType: 'TRADE_REVIEW',
    category: r.outcome === 'LOSS' ? 'ERROR' : 'STRATEGY', source: r.strategyName,
    text: `${r.symbol} ${r.outcome} PnL ${r.pnlEur}: ${r.diagnosis} ${r.lesson}`, payload: r,
  });
  return events;
}

function buildMemorySummaries(events: ArchivedEventInput[]) {
  const summaries = [];
  const global = buildExtractiveSummary(events, 'GLOBAL');
  if (global) summaries.push(global);
  const byAgent = new Map<string, ArchivedEventInput[]>();
  for (const e of events) {
    const list = byAgent.get(e.agentId) ?? [];
    list.push(e); byAgent.set(e.agentId, list);
  }
  for (const [agentId, list] of byAgent) {
    if (list.length < 5) continue;
    const summary = buildExtractiveSummary(list, agentId);
    if (summary) summaries.push(summary);
  }
  return summaries;
}

async function runMemoryArchiveMaintenance(forceBackfill = false): Promise<void> {
  if ((!pool && !backupPool) || !cachedState) return;
  if (archiveMaintenanceInFlight) return archiveMaintenanceInFlight;
  archiveMaintenanceInFlight = (async () => {
    const state = cachedState!;
    const collected = collectArchivableEvents(state, forceBackfill ? null : state.memoryArchiveCursorAt);
    const events = [...pendingArchiveEvents.splice(0), ...collected];
    const targets: { pool: Pool; label: 'primary' | 'backup' }[] = [];
    if (pool) targets.push({ pool, label: 'primary' });
    if (backupPool) targets.push({ pool: backupPool, label: 'backup' });

    const summaries = events.length >= 5 ? buildMemorySummaries(events) : [];
    const results = await Promise.allSettled(targets.map(async (target) => {
      await archiveEvents(target.pool, events);
      if (summaries.length) await archiveSummaries(target.pool, summaries);
      return getMemoryArchiveStats(target.pool);
    }));

    let primaryStats: MemoryArchiveStats | null = null;
    let backupStats: MemoryArchiveStats | null = null;
    results.forEach((result, i) => {
      const ok = result.status === 'fulfilled';
      if (targets[i].label === 'primary') {
        persistenceStatus.memory.archiveHealthy = ok;
        if (ok) primaryStats = result.value;
      } else {
        persistenceStatus.memory.backupArchiveHealthy = ok;
        if (ok) backupStats = result.value;
      }
    });
    const stats = (backupStats ?? primaryStats) as MemoryArchiveStats | null;
    if (stats) {
      persistenceStatus.memory.archivedEvents = stats.archivedEvents;
      persistenceStatus.memory.summaries = stats.summaries;
      persistenceStatus.memory.storageBytes = stats.storageBytes;
      persistenceStatus.memory.lastArchivedAt = stats.lastArchivedAt;
      persistenceStatus.memory.lastSummaryAt = stats.lastSummaryAt;
    }
    persistenceStatus.memory.activeMemories = state.structuredMemories.length;

    const failures = results.filter((r) => r.status === 'rejected').length;
    if (failures === results.length) {
      pendingArchiveEvents.unshift(...events.slice(0, 5000));
      throw new Error('Archivio memoria PostgreSQL non raggiungibile');
    }
    if (failures > 0) {
      // Keep cursor: next save retries missing mirror; dedupe prevents duplicates.
      console.error('[DB] Archivio memoria mirror incompleto; ritento al prossimo save senza duplicati.');
      return;
    }
    if (events.length) {
      const maxTs = Math.max(...events.map((e) => Date.parse(e.timestamp)).filter(Number.isFinite));
      if (Number.isFinite(maxTs)) state.memoryArchiveCursorAt = new Date(maxTs).toISOString();
    }
    for (const summary of summaries) {
      const signature = `${summary.scope}:${summary.periodEnd}:${summary.sourceCount}`;
      if (!state.memorySummaries.some((x) => x.startsWith(`[${signature}]`))) {
        state.memorySummaries.unshift(`[${signature}] ${summary.text}`);
      }
    }
    state.memorySummaries = state.memorySummaries.slice(0, 200);
  })().finally(() => { archiveMaintenanceInFlight = null; });
  return archiveMaintenanceInFlight;
}

export async function searchArchivedMemory(query: string, agentId?: string): Promise<RagDocument[]> {
  const targets = [backupPool, pool].filter((x): x is Pool => Boolean(x));
  const merged = new Map<string, RagDocument>();
  for (const target of targets) {
    try {
      for (const doc of await searchMemoryArchive(target, query, { agentId, limit: 8 })) {
        if (!merged.has(doc.id)) merged.set(doc.id, doc);
      }
      if (merged.size) break; // Neon backup is permanent archive; primary is fallback.
    } catch {
      console.error('[DB] Ricerca archivio memoria fallita su una copia; provo altra copia/memoria attiva.');
    }
  }
  return [...merged.values()].slice(0, 10);
}

function configuredWriters(): StateWriter[] {
  const writers: StateWriter[] = [];
  if (pool) writers.push((state) => savePostgresStateToPool(pool!, state, 'primario'));
  if (backupPool) writers.push((state) => savePostgresStateToPool(backupPool!, state, 'backup'));
  return writers;
}

function schedulePostgresSave(): void {
  if (!pool && !backupPool) return;
  saveDirty = true;
  persistenceStatus.pendingSave = true;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void flushPersistence().catch(() => {
      console.error('[DB] Mirror PostgreSQL incompleto; copia riuscita/file locale conservati, ritento al prossimo save.');
    });
  }, 300);
  saveTimer.unref?.();
}

export async function flushPersistence(): Promise<void> {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if ((!pool && !backupPool) || !cachedState) {
    persistenceStatus.pendingSave = false;
    return;
  }
  if (saveInFlight) {
    await saveInFlight;
    if (saveDirty) return flushPersistence();
    return;
  }
  if (!saveDirty) {
    persistenceStatus.pendingSave = false;
    return;
  }
  saveDirty = false;
  await runMemoryArchiveMaintenance().catch(() => console.error('[DB] Manutenzione archivio memoria incompleta; stato attivo resta salvato/mirrorato.'));
  const snapshot = deserializeState(serializeState(cachedState)) ?? cachedState;
  saveInFlight = (async () => {
    const results = await mirrorStateToStores(snapshot, configuredWriters());
    const failures = results.filter((r) => r.status === 'rejected');
    if (failures.length) {
      saveDirty = true;
      throw new Error(`Mirror PostgreSQL incompleto: ${failures.length}/${results.length} destinazioni fallite`);
    }
  })().finally(() => {
    saveInFlight = null;
    persistenceStatus.pendingSave = saveDirty;
  });
  await saveInFlight;
  if (saveDirty) await flushPersistence();
}

export async function initPersistence(): Promise<PersistentDbState> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const backupDatabaseUrl = process.env.BACKUP_DATABASE_URL?.trim();
  persistenceStatus.databaseConfigured = Boolean(databaseUrl);
  persistenceStatus.backupConfigured = Boolean(backupDatabaseUrl);
  persistenceStatus.backupHealthy = false;

  if (!databaseUrl && !backupDatabaseUrl) {
    persistenceStatus.mode = 'file';
    persistenceStatus.healthy = true;
    return loadDb();
  }

  if (databaseUrl) pool = createPool(databaseUrl, process.env.DATABASE_SSL, 'primario');
  if (backupDatabaseUrl) {
    backupPool = createPool(
      backupDatabaseUrl,
      process.env.BACKUP_DATABASE_SSL ?? process.env.DATABASE_SSL,
      'backup',
    );
  }

  let primaryCandidate: StateCandidate | null = null;
  let backupCandidate: StateCandidate | null = null;
  let primaryReadOk = false;
  let backupReadOk = false;

  const withTimeout = <T,>(job: Promise<T>, ms: number): Promise<T> =>
    Promise.race([job, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout DB')), ms))]);
  const [primaryRes, backupRes] = await Promise.allSettled([
    pool ? withTimeout(readPostgresCandidate(pool, 'postgres'), 5_000) : Promise.reject(new Error('no primary')),
    backupPool ? withTimeout(readPostgresCandidate(backupPool, 'backup'), 5_000) : Promise.reject(new Error('no backup')),
  ]);
  if (pool) {
    if (primaryRes.status === 'fulfilled') { primaryCandidate = primaryRes.value; primaryReadOk = true; persistenceStatus.healthy = true; }
    else { persistenceStatus.healthy = false; console.error('[DB] PostgreSQL primario lento/non raggiungibile; uso backup/file senza bloccare avvio.'); }
  }
  if (backupPool) {
    if (backupRes.status === 'fulfilled') {
      backupCandidate = backupRes.value; backupReadOk = true; persistenceStatus.backupHealthy = true;
      if (backupCandidate) persistenceStatus.backupLastLoadedAt = new Date().toISOString();
    } else { persistenceStatus.backupHealthy = false; console.error('[DB] PostgreSQL backup lento/non raggiungibile; primario/file restano attivi.'); }
  }

  const fileState = !primaryCandidate && !backupCandidate ? loadFileState() : null;
  let fileCandidate: StateCandidate | null = null;
  if (fileState) {
    let updatedAt: string | null = null;
    try { updatedAt = fs.statSync(DB_FILE_PATH).mtime.toISOString(); } catch { /* seed/file senza mtime */ }
    fileCandidate = { state: fileState, updatedAt, source: 'file-migration' };
  }

  const chosen = chooseMostRecentState(primaryCandidate, backupCandidate, fileCandidate);
  cachedState = trimState(chosen.state);
  const anyDbReadOk = primaryReadOk || backupReadOk;
  persistenceStatus.mode = anyDbReadOk ? 'postgres' : 'file';
  persistenceStatus.lastLoadedAt = new Date().toISOString();
  if (chosen.source === 'postgres') persistenceStatus.lastSavedAt = chosen.updatedAt;
  if (chosen.source === 'backup') persistenceStatus.backupLastSavedAt = chosen.updatedAt;

  void runMemoryArchiveMaintenance(true).catch(() => console.error('[DB] Backfill archivio memoria incompleto; memoria attiva caricata, ritento ai prossimi save.'));
  // Reconcile/mirror at startup: backup rescues empty/stale primary; primary fills empty/stale backup.
  const needsMirror =
    chosen.source !== 'postgres' ||
    Boolean(backupPool && (!backupCandidate || candidateTime(backupCandidate) < candidateTime(primaryCandidate!))) ||
    Boolean(pool && !primaryCandidate);
  if (needsMirror && (pool || backupPool)) {
    saveDirty = true;
    void flushPersistence().catch(() => {
      console.error('[DB] Mirror iniziale incompleto; stato caricato conservato, health segnala destinazione fallita.');
    });
  }
  console.log(`[DB] Memoria caricata da ${chosen.source}; mirror backup ${backupPool ? 'configurato' : 'non configurato'}.`);
  try {
    saveFileState(cachedState);
  } catch {
    console.warn('[DB] Mirror file locale non scrivibile; PostgreSQL resta primario.');
  }
  return cachedState;
}

export async function closePersistence(): Promise<void> {
  await flushPersistence().catch(() => undefined);
  if (pool) await pool.end().catch(() => undefined);
  if (backupPool) await backupPool.end().catch(() => undefined);
  pool = null;
  backupPool = null;
}

export function saveDb(state: PersistentDbState): void {
  cachedState = trimState(state);
  try {
    saveFileState(cachedState);
    if (persistenceStatus.mode === 'file') {
      persistenceStatus.lastSavedAt = new Date().toISOString();
      // If PostgreSQL was configured but unavailable, file fallback is degraded, not fully healthy.
      persistenceStatus.healthy = !persistenceStatus.databaseConfigured;
    }
  } catch {
    if (persistenceStatus.mode === 'file') persistenceStatus.healthy = false;
    console.error('[DB] Scrittura file locale fallita.');
  }
  schedulePostgresSave();
}

let lastBackupAtMs = 0;
const BACKUP_INTERVAL_MS = 10 * 60 * 1000;
const MAX_BACKUPS = 5;

function maybeWriteBackup(dbFilePath: string): void {
  const now = Date.now();
  if (lastBackupAtMs > 0 && now - lastBackupAtMs < BACKUP_INTERVAL_MS) return;
  try {
    const backupDir = path.join(path.dirname(dbFilePath), 'backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    const stamp = new Date(now).toISOString().replace(/[:.]/g, '-');
    const dest = path.join(backupDir, `office-db-${stamp}.json`);
    fs.copyFileSync(dbFilePath, dest);
    lastBackupAtMs = now;

    const files = fs
      .readdirSync(backupDir)
      .filter((f) => f.startsWith('office-db-') && f.endsWith('.json'))
      .sort()
      .reverse();
    for (const oldFile of files.slice(MAX_BACKUPS)) {
      fs.unlinkSync(path.join(backupDir, oldFile));
    }
  } catch (err) {
    console.warn('[DB Backup] Backup automatico saltato:', err instanceof Error ? err.message : err);
  }
}

export function appendAuditLog(
  state: PersistentDbState,
  entry: Omit<AuditLog, 'id' | 'timestamp'> & { timestamp?: string },
): void {
  state.auditLogs.unshift({
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: entry.timestamp ?? new Date().toISOString(),
    ...entry,
  });
}

export function appendAgentMemory(
  state: PersistentDbState,
  agentId: string,
  note: string,
  opts?: {
    category?: MemoryCategory;
    source?: string;
    reliability?: StructuredMemoryEntry['reliability'];
    context?: StructuredMemoryEntry['context'];
  },
): void {
  const agent = state.agents.find((a) => a.id === agentId);
  if (!agent) return;
  const cleanNote = note.trim();
  if (!cleanNote) return;
  if (agent.memoryNotes[0] && agent.memoryNotes[0].includes(cleanNote)) return;
  const nowIso = new Date().toISOString();
  const stamp = nowIso.slice(0, 16).replace('T', ' ');
  agent.memoryNotes.unshift(`[${stamp} UTC] ${cleanNote}`);
  if (agent.memoryNotes.length > ACTIVE_AGENT_NOTES_CAP) {
    agent.memoryNotes = agent.memoryNotes.slice(0, ACTIVE_AGENT_NOTES_CAP);
  }
  agent.updatedAt = nowIso;

  const entry = createStructuredMemoryEntry({
    agentId: agent.id,
    text: cleanNote,
    category: opts?.category,
    source: opts?.source ?? `${agent.codeNumber ? `${agent.codeNumber} ` : ''}${agent.name} (${agent.role})`,
    reliability: opts?.reliability ?? 'ALTA',
    context: opts?.context ?? 'SISTEMA',
    timestamp: nowIso,
  });
  state.structuredMemories.unshift(entry);
  pendingArchiveEvents.push(structuredMemoryToArchiveEvent(entry));
  if (state.structuredMemories.length > ACTIVE_MEMORY_CAP) {
    // Oldest leaves active JSONB only after archive maintenance; archive table has no auto-delete.
    state.structuredMemories = state.structuredMemories.slice(0, ACTIVE_MEMORY_CAP);
  }
}
