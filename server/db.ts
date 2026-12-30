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
} from '../src/shared/types';
import type { BacktestStrategyKey } from '../src/shared/indicators';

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
};

export function getPersistenceStatus(): PersistenceStatus {
  return { ...persistenceStatus, pendingSave: persistenceStatus.pendingSave || saveTimer !== null || saveInFlight !== null };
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
          'Intelligence City v3.0 inizializzata: 30 agenti AI/NPC specializzati, base di conoscenza precaricata e memoria strutturata a 6 strati, soldi reali bloccati.',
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
      codeNumber: fresh.codeNumber,
      role: fresh.role,
      department: fresh.department,
      specialties: fresh.specialties,
      personality: fresh.personality,
      visual: {
        ...ag.visual,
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
        if (ag.memoryNotes.length > 60) ag.memoryNotes = ag.memoryNotes.slice(0, 300);
      }
    }
  }
  return [...structuredMemories, ...added].slice(0, 5000);
}

export function normalizeState(parsed: Partial<PersistentDbState> | null | undefined): PersistentDbState | null {
  if (!parsed || !Array.isArray(parsed.agents) || parsed.agents.length < 24) return null;
  const mergedAgents = mergeAgentsWithV2Roster(parsed.agents);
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
    schemaVersion: 4,
    agents: mergedAgents,
    markets: Array.isArray(parsed.markets) ? parsed.markets : [],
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
  if (state.auditLogs.length > 2000) state.auditLogs = state.auditLogs.slice(0, 2000);
  if (state.messages.length > 1000) state.messages = state.messages.slice(-1000);
  if (state.agentDialogues.length > 1000) state.agentDialogues = state.agentDialogues.slice(0, 1000);
  if (state.decisions.length > 1000) state.decisions = state.decisions.slice(0, 1000);
  if (state.studies.length > 1000) state.studies = state.studies.slice(0, 1000);
  if (state.ownerActions.length > 1000) state.ownerActions = state.ownerActions.slice(0, 1000);
  if (state.tradeReviews.length > 1000) state.tradeReviews = state.tradeReviews.slice(0, 1000);
  if (state.structuredMemories.length > 5000) state.structuredMemories = state.structuredMemories.slice(0, 5000);
  for (const agent of state.agents) {
    if (agent.memoryNotes.length > 300) agent.memoryNotes = agent.memoryNotes.slice(0, 300);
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
    connectionTimeoutMillis: 10_000,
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

  if (pool) {
    try {
      primaryCandidate = await readPostgresCandidate(pool, 'postgres');
      primaryReadOk = true;
      persistenceStatus.healthy = true;
    } catch {
      persistenceStatus.healthy = false;
      console.error('[DB] PostgreSQL primario non raggiungibile/non valido; provo backup permanente.');
    }
  }
  if (backupPool) {
    try {
      backupCandidate = await readPostgresCandidate(backupPool, 'backup');
      backupReadOk = true;
      persistenceStatus.backupHealthy = true;
      if (backupCandidate) persistenceStatus.backupLastLoadedAt = new Date().toISOString();
    } catch {
      persistenceStatus.backupHealthy = false;
      console.error('[DB] PostgreSQL backup non raggiungibile/non valido; primario/file restano attivi.');
    }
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

  // Reconcile/mirror at startup: backup rescues empty/stale primary; primary fills empty/stale backup.
  const needsMirror =
    chosen.source !== 'postgres' ||
    Boolean(backupPool && (!backupCandidate || candidateTime(backupCandidate) < candidateTime(primaryCandidate!))) ||
    Boolean(pool && !primaryCandidate);
  if (needsMirror && (pool || backupPool)) {
    saveDirty = true;
    await flushPersistence().catch(() => {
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
  if (agent.memoryNotes.length > 60) {
    agent.memoryNotes = agent.memoryNotes.slice(0, 300);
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
  if (state.structuredMemories.length > 5000) {
    state.structuredMemories = state.structuredMemories.slice(0, 5000);
  }
}
