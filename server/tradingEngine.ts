import {
  calculateDailyPnlEur,
  calculatePerformanceStats,
  computePaperTradePnl,
  evaluateTradeProposal,
} from '../src/shared/riskEngine.js';
import { runOutOfSampleBacktest, type BacktestStrategyKey } from '../src/shared/indicators.js';
import {
  buildPostMortemReview,
  computeStrategyStats,
  getStrategyProfile,
} from '../src/shared/strategyAdvisor.js';
import { REAL_LIBRARY_CATALOG } from '../src/shared/rosterAndLibrary.js';
import {
  buildMt5VerificationChecklist,
  computeAgentEvaluation,
  evaluateProfitLoungeAccess,
} from '../src/shared/intelligenceCity.js';
import { appendAgentMemory, appendAuditLog, saveDb, type PersistentDbState } from './db.js';
import { computeAgentMotivation } from '../src/shared/liveRealism.js';
import {
  fetchHistoricalCandlesForBacktest,
  fetchPublicNews,
  refreshLivePricesFast,
  scanAllMarkets,
} from './markets.js';
import {
  isGeminiConfigured,
  runAgentCollaborationTurnAi,
  runAgentMeetingSummary,
  runAiStudyWithSearch,
  isNvidiaConfigured,
} from './aiEngine.js';
import type {
  Agent,
  AgentDialogue,
  BacktestMetrics,
  DecisionRecord,
  MarketSnapshot,
  Mt5AccountSummary,
  Mt5BridgeStatus,
  Mt5LivePosition,
  OfficeStateResponse,
  PaperTrade,
  PendingRiskConfirmation,
  StudyRecord,
  TradeProposal,
} from '../src/shared/types.js';

function isAgentUsable(state: PersistentDbState, agentId: string): boolean {
  const a = state.agents.find((x) => x.id === agentId);
  return Boolean(a && !a.fired && !a.poweredOff);
}

function getNextIso(state: PersistentDbState, lastIso: string | null, intervalSec: number): string | null {
  if (state.config.autoScanPaused) return null;
  if (!lastIso) return null;
  const ms = Date.parse(lastIso);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms + intervalSec * 1000).toISOString();
}

function getNextScanIso(state: PersistentDbState): string | null {
  return getNextIso(state, state.lastScanAt, state.config.scanIntervalSeconds);
}

export function recordPostMortemAndAdapt(state: PersistentDbState, closedTrade: PaperTrade): void {
  const closedTrades = state.paperTrades.filter((t) => t.status === 'CHIUSO');
  const stats = computeStrategyStats(closedTrades, state.studies, state.activeStrategyKey);
  const { review, nextStrategyKey, rotated, rotationReason } = buildPostMortemReview(
    closedTrade,
    state.activeStrategyKey,
    stats,
  );

  state.tradeReviews.unshift(review);
  const nowIso = new Date().toISOString();

  appendAgentMemory(
    state,
    'exec_demo',
    `Auto-revisione ${closedTrade.ticketId} (${review.outcome}): ${review.lesson.slice(0, 140)}`,
  );
  appendAgentMemory(
    state,
    'risk_manager',
    `Controllo post-trade ${closedTrade.ticketId}: PnL ${closedTrade.pnlEur.toFixed(2)} €, costi ${review.costsEur.toFixed(2)} €.` ,
  );
  appendAgentMemory(
    state,
    'quant_researcher',
    `Feedback strategia "${closedTrade.strategyName}" su ${closedTrade.symbol}: ${review.outcome}.`,
  );

  appendAuditLog(state, {
    category: 'DECISIONE',
    agentId: 'auditor',
    agentName: 'Roberto Cattaneo (Auditor)',
    message: `Auto-revisione post-trade ${closedTrade.ticketId} (${review.outcome}): ${review.diagnosis}`,
    details: review.lesson,
  });

  if (rotated && rotationReason) {
    state.activeStrategyKey = nextStrategyKey;
    state.strategySwitchesCount += 1;
    const newProfile = getStrategyProfile(nextStrategyKey);

    const quantAg = state.agents.find((a) => a.id === 'quant_researcher');
    if (quantAg && !quantAg.fired && !quantAg.poweredOff) {
      quantAg.currentTask = `Rotazione strategia attiva -> ${newProfile.label}`;
      quantAg.updatedAt = nowIso;
    }

    appendAgentMemory(state, 'chief', rotationReason);
    appendAgentMemory(state, 'backtest_eng', rotationReason);

    appendAuditLog(state, {
      category: 'SISTEMA',
      agentId: 'quant_researcher',
      agentName: 'Beatrice Fontana (Quant Researcher)',
      message: rotationReason,
    });
  }
}

export function buildMt5Status(lastCheckedAt: string | null = null, testError?: string): Mt5BridgeStatus {
  const bridgeUrl = process.env.MT5_BRIDGE_URL?.trim();
  const requirements = [
    'Accedi al tuo conto RoboForex MT5 Demo direttamente su MetaTrader 5 Desktop (Windows o VPS) — nessuna password viene mai inserita nel browser o in chat.',
    'Avvia lo script bridge locale (mt5_demo_bridge.py) sullo stesso PC/VPS con il tuo MT5_BRIDGE_TOKEN segreto.',
    'Esponi il bridge con un tunnel HTTPS sicuro (es. Cloudflare Tunnel) e salva MT5_BRIDGE_URL e MT5_BRIDGE_TOKEN nei Secrets del server.',
    'Premi "Test connessione MT5": verificato account_mode = "DEMO", i 30 agenti inviano ordini (con SL/TP obbligatori e max 2% rischio) e vedi qui le posizioni MT5 dal vivo.',
  ];

  if (!bridgeUrl) {
    return {
      connected: false,
      statusLabel: 'NON COLLEGATO',
      broker: 'RoboForex MT5 Demo',
      accountMode: 'SCONOSCIUTO',
      realMoneyLocked: true,
      configuredUrlPresent: false,
      lastCheckedAt,
      message: 'Bridge MT5 RoboForex non ancora configurato. Nessun login, saldo o ordine MT5 simulato.',
      requirements,
      accountSummary: null,
      livePositions: [],
    };
  }

  return {
    connected: false,
    statusLabel: 'ERRORE_CONFIGURAZIONE',
    broker: 'RoboForex MT5 Demo',
    accountMode: 'SCONOSCIUTO',
    realMoneyLocked: true,
    configuredUrlPresent: true,
    lastCheckedAt,
    message: testError ?? 'MT5_BRIDGE_URL presente ma connessione DEMO non ancora verificata.',
    requirements,
    accountSummary: null,
    livePositions: [],
  };
}

let cachedMt5Status: Mt5BridgeStatus = buildMt5Status();

function isSafeBridgeUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === 'metadata.google.internal' ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    if (/^(10\.|192\.168\.|169\.254\.|127\.)/.test(host)) return false;
    const m172 = host.match(/^172\.(\d+)\./);
    if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return false;
    return true;
  } catch {
    return false;
  }
}

export async function testMt5BridgeConnection(): Promise<Mt5BridgeStatus> {
  const nowIso = new Date().toISOString();
  const bridgeUrl = process.env.MT5_BRIDGE_URL?.trim();
  const bridgeToken = process.env.MT5_BRIDGE_TOKEN?.trim();

  if (!bridgeUrl) {
    cachedMt5Status = buildMt5Status(nowIso);
    return cachedMt5Status;
  }

  if (!isSafeBridgeUrl(bridgeUrl)) {
    cachedMt5Status = buildMt5Status(
      nowIso,
      'URL MT5_BRIDGE_URL non valido o bloccato (usa un URL pubblico HTTPS/tunnel, non indirizzi locali/privati).',
    );
    return cachedMt5Status;
  }

  const base = bridgeUrl.replace(/\/+$/, '');
  const authHeaders: Record<string, string> = bridgeToken ? { Authorization: `Bearer ${bridgeToken}` } : {};

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${base}/status`, {
      signal: controller.signal,
      headers: authHeaders,
    });
    clearTimeout(timer);

    if (!res.ok) {
      cachedMt5Status = buildMt5Status(nowIso, `Bridge ha risposto HTTP ${res.status}.`);
      return cachedMt5Status;
    }

    const body = (await res.json()) as {
      account_mode?: string;
      broker?: string;
      server?: string;
      currency?: string;
      balance?: number;
      equity?: number;
      margin_free?: number;
      leverage?: number;
      account_masked?: string;
    };
    if (String(body.account_mode).toUpperCase() === 'REAL') {
      cachedMt5Status = {
        ...buildMt5Status(nowIso),
        statusLabel: 'BLOCCATO_CONTO_REALE',
        accountMode: 'REAL_BLOCCATO',
        message: 'ATTENZIONE: il bridge segnala un conto REALE. Connessione bloccata dal vincolo hard lock.',
      };
      return cachedMt5Status;
    }

    if (String(body.account_mode).toUpperCase() === 'DEMO') {
      const accountSummary: Mt5AccountSummary | null =
        typeof body.balance === 'number' && typeof body.equity === 'number'
          ? {
              server: String(body.server ?? body.broker ?? 'RoboForex-Demo'),
              currency: String(body.currency ?? 'USD'),
              balance: Number(body.balance),
              equity: Number(body.equity),
              marginFree: typeof body.margin_free === 'number' ? Number(body.margin_free) : null,
              leverage: typeof body.leverage === 'number' ? Number(body.leverage) : null,
              accountMasked: body.account_masked ? String(body.account_masked) : null,
            }
          : null;

      let livePositions: Mt5LivePosition[] = [];
      try {
        const posCtrl = new AbortController();
        const posTimer = setTimeout(() => posCtrl.abort(), 5000);
        const posRes = await fetch(`${base}/positions`, {
          signal: posCtrl.signal,
          headers: authHeaders,
        });
        clearTimeout(posTimer);
        if (posRes.ok) {
          const posJson = (await posRes.json()) as { positions?: unknown[] };
          if (Array.isArray(posJson.positions)) {
            livePositions = posJson.positions.slice(0, 50).map((raw: any) => ({
              ticket: raw.ticket ?? 'N/A',
              symbol: String(raw.symbol ?? ''),
              direction: String(raw.direction ?? raw.type ?? 'BUY').toUpperCase() === 'SELL' ? 'SELL' : 'BUY',
              volume: Number(raw.volume ?? 0),
              openPrice: Number(raw.open_price ?? raw.openPrice ?? 0),
              currentPrice: Number(raw.current_price ?? raw.currentPrice ?? 0),
              stopLoss: raw.sl != null ? Number(raw.sl) : null,
              takeProfit: raw.tp != null ? Number(raw.tp) : null,
              profit: Number(raw.profit ?? 0),
              comment: String(raw.comment ?? ''),
              openedAt: raw.opened_at ? String(raw.opened_at) : null,
            }));
          }
        }
      } catch {
        // Ignore positions fetch timeout; keep verified status
      }

      cachedMt5Status = {
        ...buildMt5Status(nowIso),
        connected: true,
        statusLabel: 'VERIFICATO_DEMO',
        accountMode: 'DEMO',
        message: `Bridge MT5 Demo verificato (${accountSummary?.server ?? 'RoboForex-Demo'}). Posizioni aperte sul terminale: ${livePositions.length}.`,
        accountSummary,
        livePositions,
      };
      return cachedMt5Status;
    }

    cachedMt5Status = buildMt5Status(nowIso, 'Il bridge non ha confermato account_mode = "DEMO".');
    return cachedMt5Status;
  } catch (err) {
    cachedMt5Status = buildMt5Status(
      nowIso,
      `Impossibile raggiungere il bridge MT5: ${err instanceof Error ? err.message : 'errore di rete'}.`,
    );
    return cachedMt5Status;
  }
}

export interface Mt5CloseAllResult {
  attempted: boolean;
  ok: boolean;
  closed: Array<string | number>;
  errors: unknown[];
  message: string;
}

export async function closeAllMt5BridgePositions(): Promise<Mt5CloseAllResult> {
  const bridgeUrl = process.env.MT5_BRIDGE_URL?.trim();
  const bridgeToken = process.env.MT5_BRIDGE_TOKEN?.trim();
  if (!bridgeUrl) {
    return { attempted: false, ok: false, closed: [], errors: [], message: 'Bridge MT5 non configurato: nessuna chiusura MT5 inviata.' };
  }
  if (!isSafeBridgeUrl(bridgeUrl)) {
    return { attempted: false, ok: false, closed: [], errors: [], message: 'URL bridge MT5 non valido/bloccato: nessuna chiusura MT5 inviata.' };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch(`${bridgeUrl.replace(/\/+$/, '')}/close-all`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(bridgeToken ? { Authorization: `Bearer ${bridgeToken}` } : {}),
        },
        body: JSON.stringify({ reason: 'KILL_SWITCH', magic: 240301 }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; closed?: unknown[]; errors?: unknown[]; message?: string; detail?: string };
      const closed = Array.isArray(data.closed) ? data.closed.filter((x): x is string|number => typeof x==='string'||typeof x==='number') : [];
      const errors = Array.isArray(data.errors) ? data.errors : [];
      const ok = res.ok && data.ok !== false && errors.length === 0;
      return {
        attempted: true, ok, closed, errors,
        message: ok
          ? `Bridge MT5 Demo /close-all OK: chiuse ${closed.length} posizioni magic 240301${closed.length ? ` (${closed.join(', ')})` : ''}.`
          : `Bridge MT5 Demo /close-all HTTP ${res.status}: chiuse ${closed.length}, errori ${errors.length}${data.message||data.detail ? ` — ${data.message ?? data.detail}` : ''}.`,
      };
    } finally { clearTimeout(timer); }
  } catch (err) {
    return { attempted: true, ok: false, closed: [], errors: [err instanceof Error ? err.message : String(err)], message: `Bridge MT5 Demo /close-all non raggiungibile/timeout: ${err instanceof Error ? err.message : 'errore di rete'}.` };
  }
}

async function submitOrderToMt5Bridge(params: {
  symbol: string;
  direction: 'LONG' | 'SHORT';
  stopLoss: number;
  takeProfit: number;
  riskPct: number;
  paperTicketId: string;
  strategyName: string;
}): Promise<{ ok: boolean; mt5Ticket?: string | number; message: string }> {
  if (!cachedMt5Status.connected || cachedMt5Status.accountMode !== 'DEMO') {
    return { ok: false, message: 'Bridge MT5 Demo non verificato.' };
  }
  if (!(params.stopLoss > 0 && params.takeProfit > 0)) {
    return { ok: false, message: 'Ordine rifiutato: SL e TP obbligatori.' };
  }
  const bridgeUrl = process.env.MT5_BRIDGE_URL?.trim();
  const bridgeToken = process.env.MT5_BRIDGE_TOKEN?.trim();
  if (!bridgeUrl || !isSafeBridgeUrl(bridgeUrl)) {
    return { ok: false, message: 'URL bridge MT5 non valido.' };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(`${bridgeUrl.replace(/\/+$/, '')}/order`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(bridgeToken ? { Authorization: `Bearer ${bridgeToken}` } : {}),
      },
      body: JSON.stringify({
        symbol: params.symbol,
        direction: params.direction === 'LONG' ? 'BUY' : 'SELL',
        sl: params.stopLoss,
        tp: params.takeProfit,
        risk_pct: params.riskPct,
        paper_ticket_id: params.paperTicketId,
        comment: `AI-AGENTS|${params.paperTicketId}`,
        strategy: params.strategyName,
      }),
    });
    clearTimeout(timer);
    const data = (await res.json()) as { ok?: boolean; ticket?: string | number; message?: string };
    if (!res.ok || !data.ok) {
      return { ok: false, message: data.message ?? `Errore bridge HTTP ${res.status}` };
    }
    return { ok: true, mt5Ticket: data.ticket, message: data.message ?? 'Ordine Demo inviato a MT5.' };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Errore rete invio ordine MT5' };
  }
}


export function refreshAgentMotivation(state: PersistentDbState): void {
  const lounge = evaluateProfitLoungeAccess(state.paperTrades, state.config, state.killSwitchActive, Date.now());
  const perf = calculatePerformanceStats(state.paperTrades, state.config.paperCapitalEur);
  for (const ag of state.agents) {
    const veto = state.decisions.filter(d=>d.action==='VETO_BLOCCATO' && d.votes.some(v=>v.agentId===ag.id)).length;
    const ev = computeAgentEvaluation(ag, state.studies, state.decisions, state.agentDialogues, state.tradeReviews);
    ag.motivation = computeAgentMotivation({
      agentId: ag.id,
      netPnl: ag.measuredTrades ? ag.measuredPnl : lounge.netClosedPnlEur,
      drawdownPct: perf.maxDrawdownPct,
      vetoCount: veto,
      errors: ev.errorsCommitted,
      studyCount: ag.studyCount,
      ownerOrder: ag.directive ?? undefined,
      loungeUnlocked: lounge.unlocked,
      measuredTrades: ag.measuredTrades,
      currentZone: ag.currentZone,
    }, ag.motivation);
    if (!ag.directive?.lockedUntilOwnerRelease && !ag.fired && !ag.poweredOff) {
      ag.currentZone = ag.motivation.nextZone;
    }
  }
}

export function serializeOfficeState(state: PersistentDbState): OfficeStateResponse {
  state.config.paperSimulationRiskPct = Math.min(100, Math.max(0.25, state.config.paperSimulationRiskPct ?? state.config.maxRiskPerTradePct));
  state.config.maxRiskPerTradePct = Math.min(2, Math.max(0.25, state.config.maxRiskPerTradePct));
  state.config.realMoneyLocked = true;
  const activeAgents = state.agents.filter((a) => !a.fired && !a.poweredOff).length;
  const firedAgents = state.agents.filter((a) => a.fired).length;
  const poweredOffAgents = state.agents.filter((a) => a.poweredOff && !a.fired).length;
  const paperTradesOpen = state.paperTrades.filter((t) => t.status === 'APERTO').length;
  const paperTradesClosed = state.paperTrades.filter((t) => t.status === 'CHIUSO').length;
  const vetoesCount = state.decisions.filter((d) => d.action === 'VETO_BLOCCATO').length;

  const marketOpenCount = state.markets.filter((m) => m.status === 'APERTO').length;
  const marketClosedCount = state.markets.filter((m) => m.status === 'CHIUSO').length;
  const marketUnavailableCount = state.markets.filter((m) => m.status === 'DATA UNAVAILABLE').length;

  const performance = calculatePerformanceStats(state.paperTrades, state.config.paperCapitalEur);
  const closedTrades = state.paperTrades.filter((t) => t.status === 'CHIUSO');
  const activeProfile = getStrategyProfile(state.activeStrategyKey);
  const strategyStats = computeStrategyStats(closedTrades, state.studies, state.activeStrategyKey);

  const profitLounge = evaluateProfitLoungeAccess(
    state.paperTrades,
    state.config,
    state.killSwitchActive,
    Date.now(),
  );

  const mt5HeartbeatOk =
    cachedMt5Status.connected &&
    cachedMt5Status.lastCheckedAt != null &&
    Date.now() - Date.parse(cachedMt5Status.lastCheckedAt) < 15 * 60 * 1000;
  const mt5WithChecks: Mt5BridgeStatus = {
    ...cachedMt5Status,
    heartbeatOk: mt5HeartbeatOk,
    verificationChecklist: buildMt5VerificationChecklist(
      { ...cachedMt5Status, heartbeatOk: mt5HeartbeatOk },
      state.config,
      state.killSwitchActive,
      state.paperTrades.filter((t) => t.status === 'APERTO'),
    ),
  };

  refreshAgentMotivation(state);
  const enrichedAgents = state.agents.map((ag) => ({
    ...ag,
    evaluation: computeAgentEvaluation(
      ag,
      state.studies,
      state.decisions,
      state.agentDialogues,
      state.tradeReviews,
    ),
  }));

  return {
    serverTime: new Date().toISOString(),
    lastScanAt: state.lastScanAt,
    lastScanStatus: state.lastScanStatus,
    nextScanAt: getNextScanIso(state),
    aiAvailable: isNvidiaConfigured() || isGeminiConfigured(),
    counters: {
      totalAgents: state.agents.length,
      activeAgents,
      firedAgents,
      poweredOffAgents,
      studiesCount: state.studies.length,
      decisionsCount: state.decisions.length,
      vetoesCount,
      paperTradesOpen,
      paperTradesClosed,
      signalsCount: state.signalsCount,
      marketOpenCount,
      marketClosedCount,
      marketUnavailableCount,
      newsCount: state.news.length,
      auditLogsCount: state.auditLogs.length,
      commandsCount: state.messages.filter((m) => m.senderType === 'PROPRIETARIO').length,
      structuredMemoriesCount: state.structuredMemories.length,
    },
    config: state.config,
    performance,
    mt5: mt5WithChecks,
    agents: enrichedAgents,
    markets: state.markets,
    news: state.news,
    studies: state.studies,
    decisions: state.decisions,
    paperTrades: state.paperTrades,
    messages: state.messages,
    agentDialogues: state.agentDialogues,
    auditLogs: state.auditLogs,
    ownerActions: state.ownerActions,
    library: REAL_LIBRARY_CATALOG,
    activeMeetingSummary: state.activeMeetingSummary,
    lastError: state.lastError,
    autonomousMode: {
      enabled: !state.config.autoScanPaused,
      activeStrategyKey: state.activeStrategyKey,
      activeStrategyLabel: activeProfile.label,
      lastStudyAutoAt: state.lastStudyAutoAt,
      nextStudyAutoAt: getNextIso(state, state.lastStudyAutoAt, state.config.autoStudyIntervalSeconds),
      lastMeetingAutoAt: state.lastMeetingAutoAt,
      nextMeetingAutoAt: getNextIso(state, state.lastMeetingAutoAt, state.config.autoMeetingIntervalSeconds),
      strategySwitchesCount: state.strategySwitchesCount,
    },
    strategyStats,
    tradeReviews: state.tradeReviews,
    workTasks: state.workTasks.slice(0, 300),
    structuredMemories: state.structuredMemories,
    killSwitchActive: state.killSwitchActive,
    tradingHoldActive: state.tradingHoldActive,
    researchModeActive: state.researchModeActive,
    pendingRiskConfirmation: state.pendingRiskConfirmation,
    profitLounge,
  };
}

let scanInFlight = false;
let fastTickInFlight = false;

function syncPaperTradesWithSnapshots(state: PersistentDbState, snapshots: MarketSnapshot[], nowIso: string): number {
  const priceBySymbol = new Map<string, MarketSnapshot>();
  for (const s of snapshots) {
    if (s.price !== null) priceBySymbol.set(s.symbol, s);
  }

  let closedCount = 0;
  for (const trade of state.paperTrades) {
    if (trade.status !== 'APERTO') continue;
    const snap = priceBySymbol.get(trade.symbol);
    if (!snap || snap.price === null) continue;
    const livePrice = snap.price;
    trade.currentPrice = livePrice;

    let closedOutcome: PaperTrade['outcome'] | null = null;
    if (trade.direction === 'LONG') {
      if (livePrice <= trade.stopLoss) closedOutcome = 'STOP_LOSS';
      else if (livePrice >= trade.takeProfit) closedOutcome = 'TAKE_PROFIT';
    } else {
      if (livePrice >= trade.stopLoss) closedOutcome = 'STOP_LOSS';
      else if (livePrice <= trade.takeProfit) closedOutcome = 'TAKE_PROFIT';
    }

    if (closedOutcome) {
      closedCount += 1;
      trade.status = 'CHIUSO';
      trade.outcome = closedOutcome;
      trade.exitPrice = livePrice;
      trade.closedAt = nowIso;
      const { pnlEur, pnlPct } = computePaperTradePnl(trade, livePrice);
      trade.pnlEur = pnlEur;
      trade.pnlPct = pnlPct;

      for (const id of ['exec_demo', 'tech_analyst', 'portfolio_mgr']) {
        const ag = state.agents.find((a) => a.id === id);
        if (ag) {
          ag.measuredTrades += 1;
          ag.measuredPnl = Number((ag.measuredPnl + pnlEur).toFixed(2));
          ag.score = ag.measuredTrades > 0 ? Number((ag.measuredPnl / ag.measuredTrades).toFixed(2)) : null;
        }
      }

      appendAuditLog(state, {
        category: 'TRADE_PAPER',
        agentId: 'exec_demo',
        agentName: 'Gabriele Leone (Execution Trader Demo)',
        message: `${trade.ticketId} (${trade.symbol}) chiuso per ${closedOutcome} a ${livePrice} (${snap.source}). PnL paper netto: ${pnlEur.toFixed(2)} €`,
      });
      recordPostMortemAndAdapt(state, trade);
    } else {
      const { pnlEur, pnlPct } = computePaperTradePnl(trade, livePrice);
      trade.pnlEur = pnlEur;
      trade.pnlPct = pnlPct;
    }
  }
  return closedCount;
}

export async function runFastMarketTick(state: PersistentDbState): Promise<void> {
  if (scanInFlight || fastTickInFlight || state.markets.length === 0) return;
  fastTickInFlight = true;
  try {
    const { snapshots, updatedCount } = await refreshLivePricesFast(state.markets);
    if (updatedCount > 0) {
      const nowIso = new Date().toISOString();
      state.markets = snapshots;
      syncPaperTradesWithSnapshots(state, snapshots, nowIso);

      const btc = snapshots.find((m) => m.symbol === 'BTCUSD');
      const eth = snapshots.find((m) => m.symbol === 'ETHUSD');
      const cryptoAg = state.agents.find((a) => a.id === 'scan_crypto');
      if (cryptoAg && !cryptoAg.fired && !cryptoAg.poweredOff && !cryptoAg.directive?.lockedUntilOwnerRelease && btc?.price) {
        cryptoAg.currentTask = `Live: BTC ${btc.price.toFixed(0)}$ (${btc.change24hPct ?? 0}%) · ETH ${eth?.price?.toFixed(0) ?? 'N/D'}$`;
        cryptoAg.updatedAt = nowIso;
      }

      saveDb(state);
    }
  } catch {
    // Silent skip; full scan handles recovery logging
  } finally {
    fastTickInFlight = false;
  }
}

export async function runFullMarketScan(
  state: PersistentDbState,
  trigger: 'AUTO_5MIN' | 'MANUALE' | 'AVVIO' | 'COMANDO_PROPRIETARIO',
  prioritySymbol?: string | null,
): Promise<{ ok: boolean; message: string; evaluatedSymbol?: string; evaluationOutcome?: string }> {
  if (scanInFlight) {
    return { ok: false, message: 'Scan già in corso. Attendi qualche secondo.' };
  }
  scanInFlight = true;

  try {
    const [{ snapshots, status, errors }, newsRes] = await Promise.all([
      scanAllMarkets(state.markets),
      fetchPublicNews(),
    ]);

    const nowIso = new Date().toISOString();
    state.markets = snapshots;
    state.lastScanAt = nowIso;
    state.lastScanStatus = status;
    if (newsRes.items.length > 0) {
      state.news = newsRes.items;
    }

    syncPaperTradesWithSnapshots(state, snapshots, nowIso);

    // Heartbeat MT5 sincronizzato ad ogni scan periodico/manuale:
    // aggiorna se DEMO verificato, azzera se bridge assente/caduto/non DEMO.
    const mt5ScanStatus = await testMt5BridgeConnection();
    state.mt5HeartbeatAt = mt5ScanStatus.connected ? new Date().toISOString() : null;

    // Update scanner agents' live tasks from real counts
    const openCount = snapshots.filter((s) => s.status === 'APERTO').length;
    const closedCount = snapshots.filter((s) => s.status === 'CHIUSO').length;
    const unavailCount = snapshots.filter((s) => s.status === 'DATA UNAVAILABLE').length;

    const classToAgent: Record<string, string> = {
      Crypto: 'scan_crypto',
      Forex: 'scan_forex',
      Metalli: 'scan_gold',
      Indici: 'scan_indices',
      'Azioni/ETF': 'scan_equities',
      'Materie Prime': 'scan_commodities',
    };
    for (const [assetClass, agentId] of Object.entries(classToAgent)) {
      const ag = state.agents.find((a) => a.id === agentId);
      if (!ag || ag.fired || ag.poweredOff) continue;
      const subset = snapshots.filter((s) => s.assetClass === assetClass);
      const ok = subset.filter((s) => s.price !== null).length;
      const open = subset.filter((s) => s.status === 'APERTO').length;
      if (!ag.directive?.lockedUntilOwnerRelease) {
        ag.status = 'analizza';
        ag.currentZone = 'mercati';
        ag.currentTask = `Scan ${assetClass}: ${ok}/${subset.length} prezzi reali, ${open} aperti.`;
        ag.updatedAt = nowIso;
      }
    }

    const macroAg = state.agents.find((a) => a.id === 'scan_macro');
    if (macroAg && !macroAg.fired && !macroAg.poweredOff) {
      const highCount = state.news.filter((n) => n.riskImpact === 'ALTO').length;
      macroAg.currentTask = `${state.news.length} news reali verificate (${highCount} alto impatto).`;
      macroAg.updatedAt = nowIso;
    }

    const watchdogAg = state.agents.find((a) => a.id === 'watchdog');
    if (watchdogAg && !watchdogAg.fired && !watchdogAg.poweredOff) {
      watchdogAg.currentTask = `Integrità feed: ${openCount} aperti, ${closedCount} chiusi, ${unavailCount} DATA UNAVAILABLE.`;
      watchdogAg.updatedAt = nowIso;
    }

    // Evaluate genuine multi-timeframe signals (honoring owner prioritySymbol if requested)
    const highRiskNewsActive = state.news.some(
      (n) => n.riskImpact === 'ALTO' && Date.now() - Date.parse(n.publishedAt) < 2 * 3600 * 1000,
    );

    const activeProfile = getStrategyProfile(state.activeStrategyKey);
    const focusSnap = prioritySymbol ? snapshots.find((s) => s.symbol === prioritySymbol) ?? null : null;

    const candidates = snapshots.filter((s) => {
      if (s.status !== 'APERTO' || s.price === null || s.mtf.length === 0) return false;
      const tf1h = s.mtf.find((t) => t.timeframe === '1h');
      const tf4h = s.mtf.find((t) => t.timeframe === '4h');
      if (!tf1h || !tf1h.atr14 || tf1h.rsi14 === null) return false;
      if (activeProfile.entryRule === 'mean_reversion') {
        return tf1h.rsi14 <= 34 || tf1h.rsi14 >= 66;
      }
      if (activeProfile.entryRule === 'breakout') {
        return Math.abs(tf1h.changePct ?? 0) >= 0.8 && tf1h.rsi14 >= 42 && tf1h.rsi14 <= 72;
      }
      const bullAligned = tf1h.trend === 'RIALZISTA' && (!tf4h || tf4h.trend === 'RIALZISTA') && tf1h.rsi14 >= 44 && tf1h.rsi14 <= 66;
      const bearAligned = tf1h.trend === 'RIBASSISTA' && (!tf4h || tf4h.trend === 'RIBASSISTA') && tf1h.rsi14 >= 34 && tf1h.rsi14 <= 56;
      return bullAligned || bearAligned;
    });

    const target =
      (focusSnap && focusSnap.price !== null && focusSnap.mtf.length > 0 ? focusSnap : null) ??
      candidates[0] ??
      null;

    let evaluationOutcome: string | undefined;

    const orderBlockedByMode =
      state.killSwitchActive || state.tradingHoldActive || state.researchModeActive;

    if (orderBlockedByMode && trigger !== 'AVVIO') {
      const modeLabel = state.killSwitchActive
        ? 'Kill Switch attivo'
        : state.tradingHoldActive
          ? 'Hold operativo attivo'
          : 'Modalità Ricerca attiva';
      evaluationOutcome = `Nuovi ordini sospesi (${modeLabel}). Dati di mercato live aggiornati normalmente.`;
    }

    if (target && trigger !== 'AVVIO' && !orderBlockedByMode) {
      const tf1h = target.mtf.find((t) => t.timeframe === '1h') ?? target.mtf[0];
      const rsiVal = tf1h?.rsi14 ?? 50;
      const atrVal = tf1h?.atr14 ?? target.price! * 0.01;
      const direction: 'LONG' | 'SHORT' =
        activeProfile.entryRule === 'mean_reversion'
          ? rsiVal <= 48
            ? 'LONG'
            : 'SHORT'
          : tf1h?.trend === 'RIBASSISTA'
            ? 'SHORT'
            : 'LONG';
      const entry = target.price!;
      const slDist = Math.max(atrVal * 1.5, entry * 0.008);
      const tpDist = slDist * 2.0; // R:R = 2.0
      const stopLoss = Number((direction === 'LONG' ? entry - slDist : entry + slDist).toPrecision(6));
      const takeProfit = Number((direction === 'LONG' ? entry + tpDist : entry - tpDist).toPrecision(6));

      state.signalsCount += 1;
      const proposal: TradeProposal = {
        symbol: target.symbol,
        direction,
        entryPrice: entry,
        stopLoss,
        takeProfit,
        reason: `Strategia attiva "${activeProfile.label}" (${direction}), RSI 1h ${rsiVal}, ATR ${atrVal.toPrecision(4)}.`,
        strategyName: activeProfile.label,
        timeframe: '1h',
        source: target.source,
        marketStatus: target.status,
        dataTimestamp: target.timestamp,
        spreadPct: target.spreadPctDeclared,
        highRiskNewsActive,
        proposingAgentId: 'tech_analyst',
      };

      const openTrades = state.paperTrades.filter((t) => t.status === 'APERTO');
      const evaluation = evaluateTradeProposal(proposal, openTrades, state.paperTrades, state.config, {
        chiefActive: isAgentUsable(state, 'chief'),
        riskActive: isAgentUsable(state, 'risk_manager'),
        watchdogActive: isAgentUsable(state, 'watchdog'),
      });

      const decisionId = `dec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      let paperTradeId: string | undefined;

      if (evaluation.approved) {
        const ticketId = `PAPER-${String(state.nextTicketNumber).padStart(4, '0')}`;
        state.nextTicketNumber += 1;
        paperTradeId = ticketId;

        let mt5Ticket: string | number | null = null;
        let tradeLabel: PaperTrade['label'] = 'PAPER';

        if (cachedMt5Status.connected && cachedMt5Status.accountMode === 'DEMO' && target.mt5Eligible) {
          const mt5Res = await submitOrderToMt5Bridge({
            symbol: target.symbol,
            direction,
            stopLoss,
            takeProfit,
            riskPct: evaluation.riskPct,
            paperTicketId: ticketId,
            strategyName: proposal.strategyName,
          });
          if (mt5Res.ok && mt5Res.mt5Ticket != null) {
            mt5Ticket = mt5Res.mt5Ticket;
            tradeLabel = 'MT5_DEMO';
            appendAuditLog(state, {
              category: 'MT5',
              agentId: 'mt5_engineer',
              agentName: 'Federico Gallo (MT5 Bridge Engineer)',
              message: `Ordine MT5 Demo inviato per ${ticketId}: ticket MT5 #${mt5Ticket} (${target.symbol} ${direction}, SL ${stopLoss}, TP ${takeProfit}).`,
            });
          } else {
            appendAuditLog(state, {
              category: 'MT5',
              agentId: 'mt5_engineer',
              agentName: 'Federico Gallo (MT5 Bridge Engineer)',
              message: `Bridge MT5 Demo non ha eseguito ${ticketId} (${mt5Res.message}) — mantenuto solo ticket PAPER.`,
            });
          }
        }

        const newTrade: PaperTrade = {
          ticketId,
          label: tradeLabel,
          mt5Ticket,
          symbol: target.symbol,
          assetClass: target.assetClass,
          direction,
          status: 'APERTO',
          openedAt: nowIso,
          closedAt: null,
          entryPrice: entry,
          currentPrice: entry,
          exitPrice: null,
          stopLoss,
          takeProfit,
          quantity: evaluation.positionQuantity,
          notionalEur: evaluation.notionalEur,
          riskPct: evaluation.riskPct,
          riskEur: evaluation.riskEur,
          spreadCostEur: evaluation.estimatedSpreadCostEur,
          slippageCostEur: evaluation.estimatedSlippageCostEur,
          reason: proposal.reason,
          strategyName: proposal.strategyName,
          source: target.source,
          approvingAgents: ['Chief', 'Risk Manager', 'Watchdog'],
          outcome: 'APERTO',
          pnlEur: Number((-(evaluation.estimatedSpreadCostEur + evaluation.estimatedSlippageCostEur)).toFixed(2)),
          pnlPct: 0,
        };
        state.paperTrades.unshift(newTrade);

        appendAuditLog(state, {
          category: 'TRADE_PAPER',
          agentId: 'exec_demo',
          agentName: 'Gabriele Leone (Execution Trader Demo)',
          message:
            tradeLabel === 'MT5_DEMO'
              ? `Aperto ${ticketId} + ordine MT5 Demo #${mt5Ticket} ${direction} ${target.symbol} @ ${entry} (SL ${stopLoss}, TP ${takeProfit}, rischio ${evaluation.riskPct}%).`
              : `Aperto ticket interno ${ticketId} ${direction} ${target.symbol} @ ${entry} (SL ${stopLoss}, TP ${takeProfit}, rischio ${evaluation.riskPct}%). Solo PAPER.`,
        });
      }

      const mt5AfterOrder = await testMt5BridgeConnection();
      state.mt5HeartbeatAt = mt5AfterOrder.connected ? new Date().toISOString() : null;

      const decision: DecisionRecord = {
        id: decisionId,
        timestamp: nowIso,
        symbol: target.symbol,
        direction,
        action: evaluation.approved ? 'APPROVATO_PAPER' : 'VETO_BLOCCATO',
        reason: evaluation.approved
          ? `Approvato da Chief + Risk Manager + Watchdog (R:R ${evaluation.rewardToRisk}). Ticket ${paperTradeId}.`
          : `Veto attivo: ${evaluation.blockReasons.join(' | ')}`,
        votes: evaluation.votes,
        proposedBy: 'Riccardo Testa (Analista Tecnico)',
        paperTradeId,
      };
      state.decisions.unshift(decision);

      for (const vote of evaluation.votes) {
        const ag = state.agents.find((a) => a.id === vote.agentId);
        if (ag) {
          ag.lastDecision = `${target.symbol} ${vote.approved ? 'APPROVATO' : 'VETO'}: ${vote.reason}`;
          ag.updatedAt = nowIso;
        }
      }

      evaluationOutcome = decision.reason;

      appendAuditLog(state, {
        category: 'DECISIONE',
        agentId: 'chief',
        agentName: 'Comitato Chief / Risk / Watchdog',
        message: `${decision.action} su ${target.symbol} ${direction}: ${decision.reason}`,
      });
    } else if (focusSnap && trigger === 'COMANDO_PROPRIETARIO') {
      evaluationOutcome = `${focusSnap.symbol}: stato ${focusSnap.status}, prezzo ${focusSnap.price ?? 'DATA UNAVAILABLE'} (nessun segnale eseguibile fuori sessione/senza candele).`;
    }

    const dailyPnl = calculateDailyPnlEur(state.paperTrades, Date.now());
    appendAuditLog(state, {
      category: 'SCAN',
      agentId: 'api_engineer',
      agentName: 'Matteo Rizzo (API Engineer)',
      message: `Scan ${trigger} completato (${status}): ${openCount} aperti, ${closedCount} chiusi, ${unavailCount} DATA UNAVAILABLE, ${state.news.length} news reali. PnL paper oggi: ${dailyPnl.toFixed(2)} €.${errors.length ? ` Avvisi: ${errors.slice(0, 2).join('; ')}` : ''}`,
    });

    state.lastError = errors.length > 0 && status === 'ERRORE' ? errors[0] : null;
    refreshAgentMotivation(state);
    saveDb(state);
    return {
      ok: true,
      message: `Scan completato (${status}): ${openCount} aperti, ${closedCount} chiusi, ${unavailCount} non disponibili.`,
      evaluatedSymbol: target?.symbol ?? focusSnap?.symbol ?? undefined,
      evaluationOutcome,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Errore sconosciuto durante scan mercati.';
    state.lastError = msg;
    state.lastScanStatus = 'ERRORE';
    appendAuditLog(state, {
      category: 'ERRORE',
      agentId: 'api_engineer',
      agentName: 'Matteo Rizzo (API Engineer)',
      message: `Errore scan mercati: ${msg}`,
    });
    saveDb(state);
    return { ok: false, message: msg };
  } finally {
    scanInFlight = false;
  }
}

let studyInFlight = false;
let meetingInFlight = false;

export async function runStudyCycle(
  state: PersistentDbState,
  requestedAgentId?: string,
  requestedBookId?: string,
  trigger: 'MANUALE' | 'AUTO' = 'MANUALE',
  customQuery?: string | null,
  focusSymbol?: string | null,
): Promise<{ study: StudyRecord }> {
  if (studyInFlight) {
    throw new Error('Ciclo di studio già in corso.');
  }
  const usable = state.agents.filter((a) => !a.fired && !a.poweredOff);
  if (usable.length === 0) {
    throw new Error('Nessun agente attivo per studiare. Riassumi o riattiva almeno un agente.');
  }
  studyInFlight = true;
  try {

  const studyCounts = new Map<string, number>();
  for (const study of state.studies) studyCounts.set(study.agentId, (studyCounts.get(study.agentId) ?? 0) + 1);
  const agent =
    (requestedAgentId ? usable.find((a) => a.id === requestedAgentId) : undefined) ??
    [...usable].sort((a, b) =>
      ((studyCounts.get(a.id) ?? 0) + a.studyCount) - ((studyCounts.get(b.id) ?? 0) + b.studyCount) ||
      a.name.localeCompare(b.name),
    )[0];

  const queryMatchBook =
    customQuery && customQuery.trim().length >= 3
      ? REAL_LIBRARY_CATALOG.find(
          (b) =>
            b.title.toLowerCase().includes(customQuery.toLowerCase()) ||
            b.author.toLowerCase().includes(customQuery.toLowerCase()) ||
            b.category.toLowerCase().includes(customQuery.toLowerCase()) ||
            b.keyConcept.toLowerCase().includes(customQuery.toLowerCase()),
        )
      : undefined;

  // Pick a matching or uncompleted book
  const specialtyText = `${agent.role} ${agent.department} ${agent.specialties.join(' ')}`.toLowerCase();
  const categoryBySpecialty = /rischio|audit|governance/.test(specialtyText)
    ? 'Rischio'
    : /macro|news|sentiment/.test(specialtyText)
      ? 'Macro'
      : /mql5|execution|ingegneria/.test(specialtyText)
        ? 'Microstruttura'
        : /psicologia|comportament/.test(specialtyText)
          ? 'Psicologia'
          : /statistica|quant|backtest|machine|deep/.test(specialtyText)
            ? 'Quant & Backtest'
            : null;
  const book =
    (requestedBookId ? REAL_LIBRARY_CATALOG.find((b) => b.id === requestedBookId) : undefined) ??
    queryMatchBook ??
    REAL_LIBRARY_CATALOG.find((b) => categoryBySpecialty && b.category.includes(categoryBySpecialty) && !agent.booksCompletedIds.includes(b.id)) ??
    REAL_LIBRARY_CATALOG.find((b) => !agent.booksCompletedIds.includes(b.id)) ??
    REAL_LIBRARY_CATALOG[state.studies.length % REAL_LIBRARY_CATALOG.length];

  const collaboratorOffset = state.studies.length % Math.max(1, usable.length);
  const collaborators = [...usable]
    .filter((a) => a.id !== agent.id)
    .sort((a, b) => {
      const score = (x: Agent) =>
        (x.department !== agent.department ? 0 : 2) +
        ((studyCounts.get(x.id) ?? 0) + x.studyCount) * 0.1 +
        ((usable.indexOf(x) + collaboratorOffset) % usable.length) * 0.001;
      return score(a) - score(b);
    })
    .slice(0, 3);

  const sampleMarket =
    (focusSymbol ? state.markets.find((m) => m.symbol === focusSymbol && m.price !== null) : undefined) ??
    state.markets.find((m) => m.price !== null && m.assetClass === 'Crypto') ??
    state.markets.find((m) => m.price !== null) ??
    null;

  const aiStudy = await runAiStudyWithSearch(agent, book, collaborators, sampleMarket, customQuery);

  // Run REAL out-of-sample backtest on real historical candles if reachable
  let backtestSummary: BacktestMetrics | null = null;
  const btSymbol = focusSymbol ?? sampleMarket?.symbol ?? 'BTCUSD';
  try {
    const { candles, source, spreadPct } = await fetchHistoricalCandlesForBacktest(btSymbol, '1h');
    backtestSummary = runOutOfSampleBacktest(candles, {
      symbol: btSymbol,
      timeframe: '1h',
      source,
      strategyKey: aiStudy.strategyKey,
      strategyName: aiStudy.strategyName,
      spreadPct,
      slippagePct: 0.04,
      commissionPct: 0.05,
      riskPerTradePct: state.config.maxRiskPerTradePct,
    });
  } catch {
    backtestSummary = null;
  }

  const outcome: StudyRecord['outcome'] = !backtestSummary
    ? 'MEMORIZZATO'
    : backtestSummary.verdict === 'CANDIDATO PAPER'
      ? 'CANDIDATO_PAPER'
      : backtestSummary.verdict === 'SCARTATO'
        ? 'SCARTATO'
        : 'TESTATO_NON_PROVATO';

  const nowIso = new Date().toISOString();
  const study: StudyRecord = {
    id: `std_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowIso,
    agentId: agent.id,
    agentName: `${agent.name} (${agent.role})`,
    title: book.title,
    authorOrSource: aiStudy.authorOrSource,
    url: aiStudy.verifiedUrl,
    urlVerifiedType: aiStudy.urlVerifiedType,
    category: book.category,
    conceptLearned: aiStudy.conceptLearned,
    hypothesis: aiStudy.hypothesis,
    backtestSummary,
    outcome,
    cycleStage: backtestSummary ? 'Memoria' : 'Ipotesi',
    isNovelStrategy: aiStudy.isNovelStrategy,
    collaborators: aiStudy.collaborators,
  };

  state.studies.unshift(study);
  agent.studyCount += 1;
  if (!agent.booksCompletedIds.includes(book.id)) {
    agent.booksCompletedIds.push(book.id);
  }
  agent.lastStudy = `${book.title} (${outcome})`;
  if (!agent.directive?.lockedUntilOwnerRelease || agent.directive.action === 'STUDY') {
    agent.currentZone = 'biblioteca';
    agent.status = 'studia';
    agent.currentTask = `Studiato "${book.title}" — ${outcome}`;
    agent.updatedAt = nowIso;
  }

  appendAgentMemory(
    state,
    agent.id,
    `Studiato "${book.title}" (${aiStudy.urlVerifiedType}). Ipotesi: ${aiStudy.hypothesis.slice(0, 110)}. Esito: ${outcome}.`,
  );

  for (const col of collaborators) {
    if (!col.directive?.lockedUntilOwnerRelease || col.directive.action === 'STUDY') {
      col.currentZone = 'biblioteca';
      col.currentTask = `Collaborato con ${agent.name} su "${book.title}".`;
    }
    appendAgentMemory(state, col.id, `Aiutato ${agent.name} nella revisione di "${book.title}" (${outcome}).`);
  }

  if (trigger === 'AUTO') {
    state.lastStudyAutoAt = nowIso;
  }
  appendAuditLog(state, {
    category: 'STUDIO',
    agentId: agent.id,
    agentName: `${agent.name} (${agent.role})`,
    message: `Completato studio ${trigger === 'AUTO' ? 'automatico ' : ''}"${book.title}" (${aiStudy.urlVerifiedType}). Strategia: ${aiStudy.strategyName}. Esito: ${outcome}.`,
    details: backtestSummary ? `Backtest OOS ${backtestSummary.symbol} ${backtestSummary.timeframe}: ${backtestSummary.tradesCount} trade, PF ${backtestSummary.profitFactor ?? 'N/A'}, DD ${backtestSummary.maxDrawdownPct}%, return ${backtestSummary.netReturnPct}%` : 'Nessun backtest live disponibile in questo giro.',
  });

  if (collaborators[0]) {
    const peer = collaborators[0];
    const studyDlg: AgentDialogue = {
      id: `dlg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      fromAgentId: agent.id,
      fromAgentName: agent.name,
      fromRole: agent.role,
      toAgentId: peer.id,
      toAgentName: peer.name,
      toRole: peer.role,
      topic: `Verifica studio "${book.title}"`,
      symbol: btSymbol,
      message: `Ho completato lo studio su "${book.title}" (${aiStudy.urlVerifiedType}). ${aiStudy.hypothesis.slice(0, 110)}`,
      reply: backtestSummary
        ? `Ho eseguito il backtest OOS su ${btSymbol}: ${backtestSummary.tradesCount} trade, PF ${backtestSummary.profitFactor ?? 'N/A'}, DD ${backtestSummary.maxDrawdownPct}%, esito ${backtestSummary.verdict}.`
        : `Ho archiviato il concetto nella memoria condivisa (${outcome}) per i prossimi test OOS.`,
      memorySaved: `Studio+Verifica "${book.title}" su ${btSymbol}: ${outcome}`,
    };
    state.agentDialogues.unshift(studyDlg);
  }

  saveDb(state);
  return { study };
  } finally {
    studyInFlight = false;
  }
}

let collaborationInFlight = false;
let collabPairIdx = 0;

const COLLAB_PAIRS: Array<[string, string, string]> = [
  ['scan_crypto', 'tech_analyst', 'Verifica momentum e setup multi-timeframe Crypto'],
  ['tech_analyst', 'risk_manager', 'Controllo sizing max 2%, ATR stop e volatilità attiva'],
  ['scan_macro', 'watchdog', 'Impatto news macro su spread e mercati aperti'],
  ['quant_researcher', 'backtest_eng', 'Validazione fuori campione nuove ipotesi'],
  ['portfolio_mgr', 'exec_demo', 'Esposizione portafoglio PAPER/MT5 Demo e correlazioni'],
  ['librarian', 'study_coach', 'Prossima fonte reale da studiare in Biblioteca'],
  ['scan_gold', 'chief', 'Allineamento asset rifugio Oro/Forex e priorità'],
];

export async function runAgentCollaborationTurn(
  state: PersistentDbState,
  customTopic?: string | null,
  requestedAgentId?: string | null,
  focusSymbol?: string | null,
): Promise<AgentDialogue | null> {
  if (collaborationInFlight) return state.agentDialogues[0] ?? null;
  const usable = state.agents.filter((a) => !a.fired && !a.poweredOff);
  if (usable.length < 2) return null;

  collaborationInFlight = true;
  try {
    const [pairFromId, pairToId, defaultTopic] = COLLAB_PAIRS[collabPairIdx % COLLAB_PAIRS.length];
    collabPairIdx += 1;

    let fromAgent: Agent | undefined = requestedAgentId
      ? usable.find((a) => a.id === requestedAgentId)
      : usable.find((a) => a.id === pairFromId);
    if (!fromAgent) fromAgent = usable[0];

    let toAgent: Agent | undefined = usable.find((a) => a.id === pairToId && a.id !== fromAgent!.id);
    if (!toAgent) toAgent = usable.find((a) => a.id !== fromAgent!.id);
    if (!toAgent) return null;

    const focusSnap =
      (focusSymbol ? state.markets.find((m) => m.symbol === focusSymbol && m.price !== null) : undefined) ??
      state.markets.find((m) => m.status === 'APERTO' && m.price !== null && m.mtf.length > 0) ??
      state.markets.find((m) => m.price !== null) ??
      null;

    const topic = customTopic?.trim() || defaultTopic;
    const { message, reply, memorySaved } = await runAgentCollaborationTurnAi({
      state,
      fromAgent,
      toAgent,
      topic,
      focusSnap,
    });

    const nowIso = new Date().toISOString();
    const dialogue: AgentDialogue = {
      id: `dlg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      fromAgentId: fromAgent.id,
      fromAgentName: fromAgent.name,
      fromRole: fromAgent.role,
      toAgentId: toAgent.id,
      toAgentName: toAgent.name,
      toRole: toAgent.role,
      topic,
      symbol: focusSnap?.symbol ?? null,
      message,
      reply,
      memorySaved,
    };

    state.agentDialogues.unshift(dialogue);
    appendAgentMemory(state, fromAgent.id, `Dialogo con ${toAgent.name}: ${memorySaved}`);
    appendAgentMemory(state, toAgent.id, `Aiutato ${fromAgent.name}: ${memorySaved}`);
    appendAgentMemory(state, 'memory_keeper', `Registrato confronto ${fromAgent.name} ↔ ${toAgent.name}: ${memorySaved}`);

    if (!fromAgent.directive?.lockedUntilOwnerRelease) {
      fromAgent.currentTask = `Confronto con ${toAgent.name.split(' ')[0]} (${focusSnap?.symbol ?? 'team'})`;
      fromAgent.updatedAt = nowIso;
    }
    if (!toAgent.directive?.lockedUntilOwnerRelease) {
      toAgent.currentTask = `Supporto a ${fromAgent.name.split(' ')[0]}: ${reply.slice(0, 68)}`;
      toAgent.updatedAt = nowIso;
    }

    appendAuditLog(state, {
      category: 'SISTEMA',
      agentId: fromAgent.id,
      agentName: `${fromAgent.name} ↔ ${toAgent.name}`,
      message: `${fromAgent.name} chiede a ${toAgent.name}: "${message.slice(0, 110)}" -> "${reply.slice(0, 110)}"`,
    });

    saveDb(state);
    return dialogue;
  } finally {
    collaborationInFlight = false;
  }
}

export function closePaperTradesByDirective(
  state: PersistentDbState,
  closeTicketId: string,
): { closedTickets: string[]; totalPnlEur: number; report: string } {
  const openTrades = state.paperTrades.filter((t) => t.status === 'APERTO');
  const targets =
    closeTicketId === 'ALL'
      ? openTrades
      : openTrades.filter((t) => t.ticketId.toUpperCase() === closeTicketId.toUpperCase());

  if (targets.length === 0) {
    return {
      closedTickets: [],
      totalPnlEur: 0,
      report:
        openTrades.length === 0
          ? 'Nessun trade PAPER aperto al momento nel database.'
          : `Ticket ${closeTicketId} non trovato tra gli ${openTrades.length} trade PAPER aperti.`,
    };
  }

  const nowIso = new Date().toISOString();
  const closedTickets: string[] = [];
  let totalPnlEur = 0;

  for (const trade of targets) {
    const snap = state.markets.find((m) => m.symbol === trade.symbol);
    const exitPrice = snap?.price ?? trade.currentPrice;
    trade.status = 'CHIUSO';
    trade.outcome = 'CHIUSO_MANUALE';
    trade.exitPrice = exitPrice;
    trade.closedAt = nowIso;
    const { pnlEur, pnlPct } = computePaperTradePnl(trade, exitPrice);
    trade.pnlEur = pnlEur;
    trade.pnlPct = pnlPct;
    totalPnlEur += pnlEur;
    closedTickets.push(`${trade.ticketId} (${trade.symbol} @ ${exitPrice}: ${pnlEur.toFixed(2)} €)`);

    appendAuditLog(state, {
      category: 'TRADE_PAPER',
      agentId: 'exec_demo',
      agentName: 'Gabriele Leone (Execution Trader Demo)',
      message: `${trade.ticketId} chiuso su ordine in chat del proprietario @ ${exitPrice}. PnL netto paper: ${pnlEur.toFixed(2)} €`,
    });
    recordPostMortemAndAdapt(state, trade);
  }

  saveDb(state);
  return {
    closedTickets,
    totalPnlEur: Number(totalPnlEur.toFixed(2)),
    report: `Chiusi ${closedTickets.length} trade PAPER al prezzo reale di mercato: ${closedTickets.join(', ')}. PnL totale: ${totalPnlEur.toFixed(2)} €`,
  };
}

export async function runStandaloneBacktest(
  state: PersistentDbState,
  symbol: string,
  timeframe: '15m' | '1h' | '4h' | '1d',
  strategyKey: BacktestStrategyKey,
): Promise<BacktestMetrics> {
  const names: Record<BacktestStrategyKey, string> = {
    ema_cross_trend: 'EMA 12/34 Trend Cross',
    rsi_mean_reversion: 'RSI 14 Mean Reversion',
    volatility_breakout: 'Donchian 20 Breakout',
    regime_adaptive_combo: 'Regime Adaptive Multi-Factor (Nuova ipotesi)',
  };

  const { candles, source, spreadPct } = await fetchHistoricalCandlesForBacktest(symbol, timeframe);
  const metrics = runOutOfSampleBacktest(candles, {
    symbol,
    timeframe,
    source,
    strategyKey,
    strategyName: names[strategyKey],
    spreadPct,
    slippagePct: 0.04,
    commissionPct: 0.05,
    riskPerTradePct: state.config.maxRiskPerTradePct,
  });

  appendAuditLog(state, {
    category: 'STUDIO',
    agentId: 'backtest_eng',
    agentName: 'Alessandro Neri (Backtest Engineer)',
    message: `Backtest OOS ${symbol} ${timeframe} (${metrics.strategyName}): ${metrics.candlesCount} candele, ${metrics.tradesCount} trade, Net ${metrics.netReturnPct}%, DD ${metrics.maxDrawdownPct}%, Verdetto: ${metrics.verdict}.`,
  });
  appendAgentMemory(
    state,
    'backtest_eng',
    `Backtest ${symbol} ${timeframe} (${metrics.strategyName}): PF ${metrics.profitFactor ?? 'N/A'}, Net ${metrics.netReturnPct}%, DD ${metrics.maxDrawdownPct}% (${metrics.verdict}).`,
  );
  saveDb(state);
  return metrics;
}

export async function runMeeting(
  state: PersistentDbState,
  trigger: 'MANUALE' | 'AUTO' = 'MANUALE',
): Promise<string> {
  if (meetingInFlight) {
    throw new Error('Riunione già in corso.');
  }
  meetingInFlight = true;
  try {
    const summary = await runAgentMeetingSummary(state);
    const nowIso = new Date().toISOString();
    state.activeMeetingSummary = summary;
    if (trigger === 'AUTO') {
      state.lastMeetingAutoAt = nowIso;
    }

    for (const ag of state.agents) {
      if (ag.fired || ag.poweredOff) continue;
      if (ag.directive?.lockedUntilOwnerRelease && ag.directive.action !== 'MEETING') continue;
      if (['chief', 'risk_manager', 'watchdog', 'portfolio_mgr', 'auditor', 'quant_researcher'].includes(ag.id)) {
        ag.currentZone = 'riunioni';
        ag.status = 'riunione';
        ag.currentTask = 'Partecipa alla riunione operativa degli agenti.';
        ag.updatedAt = nowIso;
      }
    }

    state.decisions.unshift({
      id: `mtg_${Date.now()}`,
      timestamp: nowIso,
      symbol: 'TUTTI',
      direction: 'NESSUNA',
      action: 'STUDIO_RIUNIONE',
      reason: summary,
      votes: [],
      proposedBy: 'Lorenzo Ferri (Sovereign / Chief)',
    });

    appendAuditLog(state, {
      category: 'RIUNIONE',
      agentId: 'chief',
      agentName: 'Lorenzo Ferri (Sovereign / Chief)',
      message: `Riunione operativa ${trigger === 'AUTO' ? 'automatica ' : ''}dei ${state.agents.length} AI Trading Agents completata e verbale salvato in database.`,
      details: summary,
    });

    saveDb(state);
    return summary;
  } finally {
    meetingInFlight = false;
  }
}

export function buildPendingRiskConfirmation(
  requestedPct: number,
  requestedBy: 'CHAT' | 'PANNELLO',
): PendingRiskConfirmation {
  const clamped = Math.max(0.25, Math.min(100, Number(requestedPct.toFixed(2))));
  return {
    id: `rconf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    requestedAt: new Date().toISOString(),
    requestedRiskPct: clamped,
    targetScope: 'PAPER_SIMULATION',
    effectiveMt5RiskPct: Math.min(2, clamped),
    severity: clamped > 10 ? 'ESTREMO' : clamped >= 1.5 ? 'ALTO' : 'NORMALE',
    warningMessage: `Richiesto ${clamped}%: autorizzato solo simulazione PAPER dopo conferma; MT5 DEMO max ${Math.min(2,clamped)}%, LIVE/soldi reali bloccati. Nessuna garanzia profitto. Confermi?`,
    sourceCommand: requestedBy,
  };
}

export async function compareAllStrategies(
  state: PersistentDbState,
  symbol: string,
  timeframe: '15m' | '1h' | '4h' | '1d',
): Promise<BacktestMetrics[]> {
  const stratList: Array<{ key: BacktestStrategyKey; name: string }> = [
    { key: 'ema_cross_trend', name: 'EMA 12/34 Trend Cross' },
    { key: 'rsi_mean_reversion', name: 'RSI 14 Mean Reversion' },
    { key: 'volatility_breakout', name: 'Donchian 20 Breakout' },
    { key: 'regime_adaptive_combo', name: 'Regime Adaptive Multi-Factor' },
  ];
  const { candles, source, spreadPct } = await fetchHistoricalCandlesForBacktest(symbol, timeframe);
  const riskPct = state.config.paperSimulationRiskPct ?? state.config.maxRiskPerTradePct;
  const results = stratList.map((s) =>
    runOutOfSampleBacktest(candles, {
      symbol,
      timeframe,
      source,
      strategyKey: s.key,
      strategyName: s.name,
      spreadPct,
      slippagePct: 0.04,
      commissionPct: 0.05,
      riskPerTradePct: Math.min(2, riskPct),
    }),
  );
  results.sort((a, b) => (b.profitFactor ?? 0) - (a.profitFactor ?? 0));

  appendAuditLog(state, {
    category: 'STUDIO',
    agentId: 'backtest_eng',
    agentName: '17 Alessandro Neri (Strategy Backtester)',
    message: `Strategy Lab: confrontate 4 strategie OOS su ${symbol} ${timeframe} (con Walk-Forward 3x e Monte Carlo 200). Migliore PF: ${results[0]?.strategyName} (${results[0]?.profitFactor ?? 'N/A'}).`,
  });
  appendAgentMemory(
    state,
    'backtest_eng',
    `Confronto 4 strategie ${symbol} ${timeframe}: leader ${results[0]?.strategyName} PF ${results[0]?.profitFactor ?? 'N/A'} Net ${results[0]?.netReturnPct ?? 0}%.`,
    { category: 'STRATEGY', context: 'BACKTEST', source: 'Strategy Lab OOS' },
  );
  saveDb(state);
  return results;
}

export function buildTopOpportunitiesReport(state: PersistentDbState): string {
  const openWithData = state.markets.filter((m) => m.status === 'APERTO' && m.price !== null && m.mtf.length > 0);
  if (openWithData.length === 0) {
    return 'Nessun mercato aperto con candele sufficienti in questo momento. Rimangono validi i controlli live.';
  }
  const scored = openWithData
    .map((m) => {
      const tf1h = m.mtf.find((t) => t.timeframe === '1h') ?? m.mtf[0];
      const tf4h = m.mtf.find((t) => t.timeframe === '4h');
      const aligned = tf1h?.trend && tf4h?.trend && tf1h.trend === tf4h.trend && tf1h.trend !== 'LATERALE';
      const rsi = tf1h?.rsi14 ?? 50;
      const rsiScore = Math.max(0, 100 - Math.abs(rsi - 50) * 1.4);
      const changeScore = Math.min(25, Math.abs(m.change24hPct ?? 0) * 4);
      const score = (aligned ? 40 : 15) + rsiScore * 0.35 + changeScore;
      return { m, tf1h, aligned, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  return `Top 5 opportunità live (${openWithData.length} mercati aperti analizzati):\n` +
    scored
      .map(
        (x, i) =>
          `${i + 1}. ${x.m.symbol}: ${x.m.price} (${x.m.change24hPct != null ? `${x.m.change24hPct >= 0 ? '+' : ''}${x.m.change24hPct}%` : 'N/D'} 24h) · trend 1h ${x.tf1h?.trend ?? 'N/D'} · RSI ${x.tf1h?.rsi14 ?? 'N/D'} · spread ${x.m.spreadPctDeclared}%`,
      )
      .join('\n');
}

export function buildErrorAudit30dReport(state: PersistentDbState): string {
  const cutoff = Date.now() - 30 * 24 * 3600 * 1000;
  const errMem = state.structuredMemories.filter(
    (m) => m.category === 'ERROR' && Date.parse(m.timestamp) >= cutoff,
  );
  const vetoes = state.decisions.filter(
    (d) => d.action === 'VETO_BLOCCATO' && Date.parse(d.timestamp) >= cutoff,
  );
  const lossTrades = state.tradeReviews.filter(
    (r) => r.outcome === 'LOSS' && Date.parse(r.timestamp) >= cutoff,
  );
  const topLessons = lossTrades
    .slice(0, 2)
    .map((r) => `${r.symbol}: ${r.lesson.slice(0, 90)}`)
    .join(' | ');
  return `Audit ultimi 30 giorni: ${errMem.length} memorie di errore, ${vetoes.length} veti preventivi, ${lossTrades.length} trade in perdita revisionati.${topLessons ? ` Lezioni principali: ${topLessons}` : ' Nessuna perdita recente registrata nel periodo.'}`;
}

export function buildFullIntelligenceReport(state: PersistentDbState): string {
  const lounge = evaluateProfitLoungeAccess(state.paperTrades, state.config, state.killSwitchActive, Date.now());
  const openTrades = state.paperTrades.filter((t) => t.status === 'APERTO').length;
  const perf = calculatePerformanceStats(state.paperTrades, state.config.paperCapitalEur);
  const openMarkets = state.markets.filter((m) => m.status === 'APERTO' && m.price !== null).length;
  return [
    `RAPPORTO INTELLIGENCE CITY v2.0`,
    `• Agenti operativi: ${state.agents.filter((a) => !a.fired && !a.poweredOff).length}/24 · Studi reali: ${state.studies.length} · Dialoghi: ${state.agentDialogues.length} · Memorie strutturate: ${state.structuredMemories.length}`,
    `• Mercati: ${openMarkets}/${state.markets.length} aperti live · News verificate: ${state.news.length}`,
    `• Trade PAPER: ${openTrades} aperti, ${perf.totalClosedTrades} chiusi · PnL netto: ${perf.netPnlEur.toFixed(2)} € · Max DD: ${perf.maxDrawdownPct.toFixed(2)}%`,
    `• Rischio: PAPER sim ${state.config.paperSimulationRiskPct ?? 1}% | MT5 Demo cap ${state.config.maxRiskPerTradePct}% | KillSwitch: ${state.killSwitchActive ? 'ON' : 'OFF'} | Hold: ${state.tradingHoldActive ? 'ON' : 'OFF'}`,
    `• The Profit Lounge: ${lounge.unlocked ? 'SBLOCCATA (risultati netti positivi)' : `BLOCCATA — ${lounge.reason}`}`,
  ].join('\n');
}

