import type {
  Agent,
  AgentDialogue,
  AgentStatus,
  ChatMessage,
  DecisionRecord,
  OfficeStateResponse,
  PaperTrade,
  StrategyStatusRow,
  StudyRecord,
} from './types.js';

/**
 * Modello puro dei pannelli overlay dell'ufficio.
 *
 * Regole di onestà:
 * - nessun dato viene inventato: ogni riga deriva dallo stato esistente;
 * - il "progresso" misura solo la quantità di prove raccolte (studi,
 *   backtest, decisioni, trade PAPER chiusi), mai il profitto;
 * - il PnL per agente usa esclusivamente measuredPnl / measuredTrades.
 *   Se nessun agente ha trade attribuiti, la leaderboard è vuota e il PnL
 *   PAPER complessivo resta dichiarato come NON attribuito.
 */

/** Traguardi (denominatori) della formula di progresso-prove complessiva. */
export const EVIDENCE_TARGETS = {
  studies: 30,
  backtests: 10,
  decisions: 30,
  closedPaperTrades: 30,
} as const;

/** Peso percentuale di ciascuna componente: la somma è 100. */
export const EVIDENCE_WEIGHTS = {
  studies: 25,
  backtests: 25,
  decisions: 25,
  closedPaperTrades: 25,
} as const;

/** Formula progetto-strategia: 40 punti backtest + 60 punti campione PAPER. */
export const PROJECT_BACKTEST_POINTS = 40;
export const PROJECT_PAPER_POINTS = 60;
export const PROJECT_PAPER_TRADE_TARGET = 20;

export type EvidenceKey = keyof typeof EVIDENCE_TARGETS;

export interface EvidenceComponent {
  key: EvidenceKey;
  label: string;
  count: number;
  target: number;
  weightPct: number;
  /** Punti guadagnati: weightPct * min(count / target, 1). */
  points: number;
}

export interface EvidenceProgress {
  /** 0-100, somma dei punti delle componenti. */
  pct: number;
  components: EvidenceComponent[];
  formulaLabel: string;
}

export interface OfficeProject {
  key: StrategyStatusRow['key'];
  label: string;
  status: StrategyStatusRow['status'];
  isActiveStrategy: boolean;
  closedTrades: number;
  wins: number;
  losses: number;
  winRatePct: number | null;
  netPnlEur: number;
  lastBacktestPf: number | null;
  lastBacktestVerdict: string;
  /** 0-100: solo prove raccolte, non rendimento. */
  progressPct: number;
  backtestPoints: number;
  paperPoints: number;
}

export interface AgentTaskRow {
  agentId: string;
  codeNumber: string | null;
  name: string;
  role: string;
  department: Agent['department'];
  status: AgentStatus;
  currentZone: Agent['currentZone'];
  currentTask: string;
  studyCount: number;
  updatedAt: string;
}

export interface CommunicationRow {
  id: string;
  kind: 'CHAT' | 'DIALOGO';
  timestamp: string;
  /** Agente cliccabile (focus + target chat), null se mittente non è un agente. */
  agentId: string | null;
  headline: string;
  text: string;
  reply: string | null;
}

export interface OperationRow {
  id: string;
  kind: 'TRADE_PAPER' | 'DECISIONE';
  timestamp: string;
  headline: string;
  detail: string;
  /** PnL solo per i trade PAPER; null per le decisioni. */
  pnlEur: number | null;
  tone: 'positivo' | 'negativo' | 'neutro' | 'veto';
}

export interface PnlLeaderboardRow {
  rank: number;
  agentId: string;
  codeNumber: string | null;
  name: string;
  role: string;
  measuredTrades: number;
  measuredPnl: number;
  pnlPerTrade: number;
}

export interface PnlSummary {
  /** Agenti con almeno 1 trade attribuito (measuredTrades > 0). */
  attributedAgents: number;
  attributedTrades: number;
  attributedPnlEur: number;
  /** PnL PAPER totale da performance.netPnlEur, mai ripartito a mano. */
  totalPaperPnlEur: number;
  closedPaperTrades: number;
  openPaperTrades: number;
  verdict: OfficeStateResponse['performance']['verdict'];
}

export interface AgentOfficeModel {
  evidence: EvidenceProgress;
  projects: OfficeProject[];
  agentTasks: AgentTaskRow[];
  activeAgents: number;
  totalAgents: number;
  communications: CommunicationRow[];
  operations: OperationRow[];
  leaderboard: PnlLeaderboardRow[];
  pnl: PnlSummary;
}

export type AgentOfficeStateInput = Pick<
  OfficeStateResponse,
  | 'agents'
  | 'studies'
  | 'decisions'
  | 'paperTrades'
  | 'messages'
  | 'agentDialogues'
  | 'strategyStats'
  | 'performance'
  | 'autonomousMode'
>;

export interface AgentOfficeLimits {
  agentTasks?: number;
  communications?: number;
  operations?: number;
  leaderboard?: number;
}

const DEFAULT_LIMITS: Required<AgentOfficeLimits> = {
  agentTasks: 30,
  communications: 14,
  operations: 14,
  leaderboard: 10,
};

function finite(value: number | null | undefined, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function nonNegativeInt(value: number | null | undefined): number {
  return Math.max(0, Math.floor(finite(value)));
}

function clampPct(value: number): number {
  return Math.min(100, Math.max(0, finite(value)));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function timeValue(timestamp: string | null | undefined): number {
  const parsed = timestamp ? Date.parse(timestamp) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Ordine decrescente per data; a parità resta l'ordine originale (stabile). */
function byTimestampDesc<T extends { timestamp: string }>(rows: T[]): T[] {
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => timeValue(b.row.timestamp) - timeValue(a.row.timestamp) || a.index - b.index)
    .map(({ row }) => row);
}

export function computeEvidenceProgress(input: {
  studies: StudyRecord[];
  decisions: DecisionRecord[];
  paperTrades: PaperTrade[];
}): EvidenceProgress {
  const counts: Record<EvidenceKey, number> = {
    studies: input.studies.length,
    backtests: input.studies.filter((study) => study.backtestSummary !== null).length,
    decisions: input.decisions.length,
    closedPaperTrades: input.paperTrades.filter((trade) => trade.status === 'CHIUSO').length,
  };
  const labels: Record<EvidenceKey, string> = {
    studies: 'Studi salvati',
    backtests: 'Backtest registrati',
    decisions: 'Decisioni registrate',
    closedPaperTrades: 'Trade PAPER chiusi',
  };
  const components = (Object.keys(EVIDENCE_TARGETS) as EvidenceKey[]).map((key) => {
    const target = EVIDENCE_TARGETS[key];
    const weightPct = EVIDENCE_WEIGHTS[key];
    const count = counts[key];
    return {
      key,
      label: labels[key],
      count,
      target,
      weightPct,
      points: round1(weightPct * Math.min(count / target, 1)),
    };
  });
  return {
    pct: clampPct(round1(components.reduce((sum, component) => sum + component.points, 0))),
    components,
    formulaLabel:
      'Progresso prove = 25%·min(studi/30,1) + 25%·min(backtest/10,1) + ' +
      '25%·min(decisioni/30,1) + 25%·min(trade PAPER chiusi/30,1). ' +
      'Misura le prove raccolte, non il profitto.',
  };
}

export function buildOfficeProjects(
  strategyStats: StrategyStatusRow[],
  activeStrategyKey: string,
): OfficeProject[] {
  return strategyStats.map((row) => {
    const closedTrades = nonNegativeInt(row.closedTrades);
    const hasBacktest = row.lastBacktestPf !== null && Number.isFinite(row.lastBacktestPf);
    const backtestPoints = hasBacktest ? PROJECT_BACKTEST_POINTS : 0;
    const paperPoints = round1(
      PROJECT_PAPER_POINTS * Math.min(closedTrades / PROJECT_PAPER_TRADE_TARGET, 1),
    );
    return {
      key: row.key,
      label: row.label,
      status: row.status,
      isActiveStrategy: row.key === activeStrategyKey,
      closedTrades,
      wins: nonNegativeInt(row.wins),
      losses: nonNegativeInt(row.losses),
      winRatePct: row.winRatePct === null ? null : finite(row.winRatePct),
      netPnlEur: finite(row.netPnlEur),
      lastBacktestPf: hasBacktest ? finite(row.lastBacktestPf) : null,
      lastBacktestVerdict: row.lastBacktestVerdict,
      progressPct: clampPct(round1(backtestPoints + paperPoints)),
      backtestPoints,
      paperPoints,
    };
  });
}

const STATUS_ORDER: Record<AgentStatus, number> = {
  attivo: 0,
  analizza: 1,
  studia: 2,
  riunione: 3,
  pausa: 4,
  spento: 5,
  licenziato: 6,
};

export function buildAgentTasks(agents: Agent[], limit = DEFAULT_LIMITS.agentTasks): AgentTaskRow[] {
  return [...agents]
    .sort(
      (a, b) =>
        STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
        timeValue(b.updatedAt) - timeValue(a.updatedAt) ||
        a.name.localeCompare(b.name, 'it'),
    )
    .slice(0, Math.max(0, limit))
    .map((agent) => ({
      agentId: agent.id,
      codeNumber: agent.codeNumber ?? null,
      name: agent.name,
      role: agent.role,
      department: agent.department,
      status: agent.status,
      currentZone: agent.currentZone,
      currentTask: agent.currentTask?.trim() || 'Nessun task dichiarato',
      studyCount: nonNegativeInt(agent.studyCount),
      updatedAt: agent.updatedAt,
    }));
}

export function buildCommunications(
  messages: ChatMessage[],
  agentDialogues: AgentDialogue[],
  agents: Agent[],
  limit = DEFAULT_LIMITS.communications,
): CommunicationRow[] {
  const agentIds = new Set(agents.map((agent) => agent.id));
  const chatRows: CommunicationRow[] = messages.map((message) => {
    const replies = message.agentResponses ?? [];
    const firstReply = replies[0];
    const clickableId =
      message.senderType === 'NPC' && agentIds.has(message.senderId)
        ? message.senderId
        : message.targetAgentId !== 'ALL' && agentIds.has(message.targetAgentId)
          ? message.targetAgentId
          : firstReply && agentIds.has(firstReply.agentId)
            ? firstReply.agentId
            : null;
    return {
      id: `chat-${message.id}`,
      kind: 'CHAT',
      timestamp: message.timestamp,
      agentId: clickableId,
      headline:
        message.targetAgentId === 'ALL'
          ? `${message.senderName} → Tutti gli agenti`
          : `${message.senderName} → agente selezionato`,
      text: message.text,
      reply: firstReply
        ? `${firstReply.agentName}: ${firstReply.reply}${replies.length > 1 ? ` (+${replies.length - 1} risposte)` : ''}`
        : null,
    };
  });
  const dialogueRows: CommunicationRow[] = agentDialogues.map((dialogue) => ({
    id: `dialogo-${dialogue.id}`,
    kind: 'DIALOGO',
    timestamp: dialogue.timestamp,
    agentId: agentIds.has(dialogue.fromAgentId) ? dialogue.fromAgentId : null,
    headline: `${dialogue.fromAgentName} → ${dialogue.toAgentName} · ${dialogue.topic}`,
    text: dialogue.message,
    reply: dialogue.reply ? `${dialogue.toAgentName}: ${dialogue.reply}` : null,
  }));
  return byTimestampDesc([...chatRows, ...dialogueRows]).slice(0, Math.max(0, limit));
}

export function buildOperations(
  paperTrades: PaperTrade[],
  decisions: DecisionRecord[],
  limit = DEFAULT_LIMITS.operations,
): OperationRow[] {
  const tradeRows: OperationRow[] = paperTrades.map((trade) => {
    const pnlEur = finite(trade.pnlEur);
    return {
      id: `trade-${trade.ticketId}`,
      kind: 'TRADE_PAPER',
      timestamp: trade.closedAt ?? trade.openedAt,
      headline: `${trade.ticketId} · ${trade.symbol} ${trade.direction} · ${trade.status}`,
      detail: `${trade.strategyName} · ${trade.outcome} · rischio ${finite(trade.riskPct).toFixed(2)}%`,
      pnlEur,
      tone: trade.status === 'APERTO' ? 'neutro' : pnlEur > 0 ? 'positivo' : pnlEur < 0 ? 'negativo' : 'neutro',
    };
  });
  const vetoGroups = new Map<string, typeof decisions>();
  const decisionRows: OperationRow[] = [];
  for (const decision of decisions) {
    if (decision.action === 'VETO_BLOCCATO') {
      const key = `${decision.symbol}|${decision.direction}|${decision.reason.slice(0, 100).toLowerCase()}`;
      vetoGroups.set(key, [...(vetoGroups.get(key) ?? []), decision]);
    } else {
      decisionRows.push({
        id: `decisione-${decision.id}`,
        kind: 'DECISIONE',
        timestamp: decision.timestamp,
        headline: `${decision.symbol} ${decision.direction} · ${decision.action}`,
        detail: decision.reason,
        pnlEur: null,
        tone: 'neutro',
      });
    }
  }
  for (const [key, group] of vetoGroups) {
    const latest = byTimestampDesc(group)[0];
    decisionRows.push({
      id: `veto-gruppo-${key}`,
      kind: 'DECISIONE',
      timestamp: latest.timestamp,
      headline: `VETO ×${group.length} · ${latest.symbol} ${latest.direction}`,
      detail: `${latest.reason} (raggruppati ${group.length} veti uguali/simili; ultimo ${latest.timestamp.slice(0, 16).replace('T', ' ')} UTC)`,
      pnlEur: null,
      tone: 'veto',
    });
  }
  return byTimestampDesc([...tradeRows, ...decisionRows]).slice(0, Math.max(0, limit));
}

/**
 * Leaderboard PnL: solo agenti con trade realmente attribuiti.
 * measuredTrades = 0 => fuori classifica, nessun PnL presunto.
 */
export function buildPnlLeaderboard(
  agents: Agent[],
  limit = DEFAULT_LIMITS.leaderboard,
): PnlLeaderboardRow[] {
  return agents
    .filter((agent) => nonNegativeInt(agent.measuredTrades) > 0)
    .map((agent) => {
      const measuredTrades = nonNegativeInt(agent.measuredTrades);
      const measuredPnl = finite(agent.measuredPnl);
      return {
        agentId: agent.id,
        codeNumber: agent.codeNumber ?? null,
        name: agent.name,
        role: agent.role,
        measuredTrades,
        measuredPnl,
        pnlPerTrade: measuredPnl / measuredTrades,
      };
    })
    .sort(
      (a, b) =>
        b.measuredPnl - a.measuredPnl ||
        b.measuredTrades - a.measuredTrades ||
        a.name.localeCompare(b.name, 'it'),
    )
    .slice(0, Math.max(0, limit))
    .map((row, index) => ({ rank: index + 1, ...row }));
}

export function buildAgentOfficeModel(
  state: AgentOfficeStateInput,
  limits: AgentOfficeLimits = {},
): AgentOfficeModel {
  const merged = { ...DEFAULT_LIMITS, ...limits };
  const attributed = state.agents.filter((agent) => nonNegativeInt(agent.measuredTrades) > 0);
  return {
    evidence: computeEvidenceProgress(state),
    projects: buildOfficeProjects(state.strategyStats, state.autonomousMode.activeStrategyKey),
    agentTasks: buildAgentTasks(state.agents, merged.agentTasks),
    activeAgents: state.agents.filter((agent) => !agent.fired && !agent.poweredOff).length,
    totalAgents: state.agents.length,
    communications: buildCommunications(state.messages, state.agentDialogues, state.agents, merged.communications),
    operations: buildOperations(state.paperTrades, state.decisions, merged.operations),
    leaderboard: buildPnlLeaderboard(state.agents, merged.leaderboard),
    pnl: {
      attributedAgents: attributed.length,
      attributedTrades: attributed.reduce((sum, agent) => sum + nonNegativeInt(agent.measuredTrades), 0),
      attributedPnlEur: attributed.reduce((sum, agent) => sum + finite(agent.measuredPnl), 0),
      totalPaperPnlEur: finite(state.performance.totalNetPnlEur, finite(state.performance.netPnlEur)),
      closedPaperTrades: state.paperTrades.filter((trade) => trade.status === 'CHIUSO').length,
      openPaperTrades: state.paperTrades.filter((trade) => trade.status === 'APERTO').length,
      verdict: state.performance.verdict,
    },
  };
}
