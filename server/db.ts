import fs from 'fs';
import path from 'path';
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
        if (ag.memoryNotes.length > 60) ag.memoryNotes = ag.memoryNotes.slice(0, 60);
      }
    }
  }
  return [...structuredMemories, ...added].slice(0, 360);
}

export function loadDb(): PersistentDbState {
  if (cachedState) return cachedState;

  try {
    if (fs.existsSync(DB_FILE_PATH)) {
      const raw = fs.readFileSync(DB_FILE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistentDbState>;
      if (parsed && Array.isArray(parsed.agents) && parsed.agents.length >= 24) {
        const mergedAgents = mergeAgentsWithV2Roster(parsed.agents);
        const rawLoaded: StructuredMemoryEntry[] = Array.isArray(parsed.structuredMemories)
          ? parsed.structuredMemories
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
        cachedState = {
          ...createEmptyState(),
          ...parsed,
          schemaVersion: 3,
          agents: mergedAgents,
          agentDialogues: Array.isArray(parsed.agentDialogues) ? parsed.agentDialogues : [],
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
        return cachedState;
      }
    }
  } catch (err) {
    console.error('[DB] Errore lettura database esistente, ricreo stato pulito:', err);
  }

  cachedState = createEmptyState();
  cachedState.structuredMemories = seedInitialKnowledge(cachedState.agents, cachedState.structuredMemories);
  saveDb(cachedState);
  return cachedState;
}

export function saveDb(state: PersistentDbState): void {
  cachedState = state;
  if (state.auditLogs.length > 400) state.auditLogs = state.auditLogs.slice(0, 400);
  if (state.messages.length > 200) state.messages = state.messages.slice(-200);
  if (state.agentDialogues.length > 120) state.agentDialogues = state.agentDialogues.slice(0, 120);
  if (state.decisions.length > 200) state.decisions = state.decisions.slice(0, 200);
  if (state.studies.length > 200) state.studies = state.studies.slice(0, 200);
  if (state.ownerActions.length > 150) state.ownerActions = state.ownerActions.slice(0, 150);
  if (state.tradeReviews.length > 150) state.tradeReviews = state.tradeReviews.slice(0, 150);
  if (state.structuredMemories.length > 360) state.structuredMemories = state.structuredMemories.slice(0, 360);

  const dir = path.dirname(DB_FILE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${DB_FILE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_FILE_PATH);
  maybeWriteBackup(DB_FILE_PATH);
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
    agent.memoryNotes = agent.memoryNotes.slice(0, 60);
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
  if (state.structuredMemories.length > 300) {
    state.structuredMemories = state.structuredMemories.slice(0, 300);
  }
}
