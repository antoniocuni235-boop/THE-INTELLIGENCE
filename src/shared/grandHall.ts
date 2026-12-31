import type { OfficeStateResponse } from './types.js';

export interface GrandAgentRow {
  agentId: string; codeNumber: string; name: string; role: string; department: string;
  status: string; currentZone: string; currentTask: string;
  activityCount: number; recordedSpanMinutes: number | null; lastActivityAt: string | null;
  studies: number; backtests: number; decisions: number; vetoes: number;
  dialogues: number; chatReplies: number; auditEvents: number; workCompleted: number; workQueued: number; latestWork: string;
  paperTradesAttributed: number; measuredTrades: number; measuredPnlEur: number | null;
  pnlLabel: string;
}
export interface GrandHallTotals {
  agents: number; activeAgents: number; activityEvents: number; studies: number; backtests: number;
  decisions: number; vetoes: number; paperOpen: number; paperClosed: number;
  realizedNetPnlEur: number; unrealizedNetPnlEur: number; totalNetPnlEur: number; costsEur: number;
  mt5RealTrades: number; mt5Connected: boolean; mt5Status: string;
}
const validTime = (v?: string | null) => { const t = v ? Date.parse(v) : NaN; return Number.isFinite(t) ? t : null; };
const clean = (v: unknown) => typeof v === 'string' && v.trim() ? v.trim() : '—';

export function buildGrandAgentRows(state: OfficeStateResponse): GrandAgentRow[] {
  return state.agents.map((agent) => {
    const times: number[] = [];
    const add = (v?: string | null) => { const t = validTime(v); if (t !== null) times.push(t); };
    const ownStudies = state.studies.filter((s) => s.agentId === agent.id);
    const collabStudies = state.studies.filter((s) => s.agentId !== agent.id && s.collaborators.some((c) => c.startsWith(agent.name)));
    const studies = [...ownStudies, ...collabStudies];
    studies.forEach((s) => add(s.timestamp));
    const decisions = state.decisions.filter((d) => d.proposedBy === agent.id || d.proposedBy === agent.name || d.votes.some((v) => v.agentId === agent.id));
    decisions.forEach((d) => add(d.timestamp));
    const dialogues = state.agentDialogues.filter((d) => d.fromAgentId === agent.id || d.toAgentId === agent.id);
    dialogues.forEach((d) => add(d.timestamp));
    let chatReplies = 0;
    state.messages.forEach((m) => {
      const n = (m.agentResponses ?? []).filter((r) => r.agentId === agent.id).length + (m.senderId === agent.id ? 1 : 0);
      if (n) { chatReplies += n; add(m.timestamp); }
    });
    const audit = state.auditLogs.filter((a) => a.agentId === agent.id || a.agentName === agent.name);
    audit.forEach((a) => add(a.timestamp));
    // approvingAgents contains roles, not ids: do not falsely attribute paper trades.
    const measuredTrades = Math.max(0, Math.floor(agent.measuredTrades || 0));
    const measuredPnlEur = measuredTrades > 0 && Number.isFinite(agent.measuredPnl) ? agent.measuredPnl : null;
    const work=(state.workTasks??[]).filter(t=>t.agentId===agent.id); work.forEach(t=>add(t.completedAt||t.createdAt));
    const activityCount = studies.length + decisions.length + dialogues.length + chatReplies + audit.length + work.filter(t=>t.status==='COMPLETATO').length;
    const span = times.length > 1 ? Math.max(0, Math.round((Math.max(...times) - Math.min(...times)) / 60000)) : null;
    return {
      agentId: agent.id, codeNumber: clean(agent.codeNumber), name: agent.name, role: agent.role,
      department: agent.department, status: agent.fired ? 'Licenziato' : agent.poweredOff ? 'Spento' : agent.status,
      currentZone: agent.currentZone, currentTask: clean(agent.currentTask), activityCount,
      recordedSpanMinutes: span, lastActivityAt: times.length ? new Date(Math.max(...times)).toISOString() : null,
      studies: studies.length, backtests: studies.filter((s) => s.backtestSummary).length,
      decisions: decisions.length, vetoes: decisions.filter((d) => d.action === 'VETO_BLOCCATO').length,
      dialogues: dialogues.length, chatReplies, auditEvents: audit.length, workCompleted:work.filter(t=>t.status==='COMPLETATO').length, workQueued:work.filter(t=>t.status==='IN_CODA'||t.status==='IN_CORSO').length, latestWork:work[0]?`${work[0].kind} ${work[0].status}: ${work[0].title}`:'—',
      paperTradesAttributed: measuredTrades, measuredTrades, measuredPnlEur,
      pnlLabel: measuredPnlEur === null ? 'NON PROVATO · 0 chiusi' : `${measuredPnlEur >= 0 ? '+' : ''}${measuredPnlEur.toFixed(2)} € · ${measuredTrades} chiusi`,
    };
  });
}
export function buildGrandHallTotals(state: OfficeStateResponse, rows = buildGrandAgentRows(state)): GrandHallTotals {
  return {
    agents: state.agents.length,
    activeAgents: state.agents.filter((a) => !a.fired && !a.poweredOff).length,
    activityEvents: rows.reduce((n, r) => n + r.activityCount, 0),
    studies: state.studies.length,
    backtests: state.studies.filter((s) => s.backtestSummary).length,
    decisions: state.decisions.length,
    vetoes: state.decisions.filter((d) => d.action === 'VETO_BLOCCATO').length,
    paperOpen: state.paperTrades.filter((t) => t.status === 'APERTO').length,
    paperClosed: state.paperTrades.filter((t) => t.status === 'CHIUSO').length,
    realizedNetPnlEur: state.performance.realizedNetPnlEur,
    unrealizedNetPnlEur: state.performance.unrealizedNetPnlEur,
    totalNetPnlEur: state.performance.totalNetPnlEur,
    costsEur: state.performance.totalCostsEur,
    mt5RealTrades: state.mt5.livePositions?.length ?? 0,
    mt5Connected: state.mt5.connected,
    mt5Status: state.mt5.statusLabel,
  };
}
export function formatRecordedSpan(minutes: number | null): string {
  if (minutes === null) return '—';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60); const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}
