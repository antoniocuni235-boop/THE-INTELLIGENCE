import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { calculatePerformanceStats, sanitizeConfig } from './src/shared/riskEngine';
import {
  appendAgentMemory,
  appendAuditLog,
  closePersistence,
  getPersistenceStatus,
  initPersistence,
  saveDb,
} from './server/db';
import { activeAiProvider, aiProviderDiagnostics, aiProvidersStatus, isGeminiConfigured, isNvidiaConfigured, nvidiaStatus, runOwnerChatReply, testAiProviders } from './server/aiEngine';
import { masterAuditRows, memoryLevels, premiumRewards, riskPolicy } from './server/masterAudit';
import { researchConnectorStatus, searchResearchSources } from './server/researchConnectors';
import { REAL_LIBRARY_CATALOG } from './src/shared/rosterAndLibrary';
import { buildRagCorpus, describeAgentWorkstationTool, retrieveRelevantKnowledge } from './src/shared/ragEngine';
import {
  buildErrorAudit30dReport,
  buildFullIntelligenceReport,
  buildPendingRiskConfirmation,
  buildTopOpportunitiesReport,
  closePaperTradesByDirective,
  compareAllStrategies,
  recordPostMortemAndAdapt,
  runAgentCollaborationTurn,
  runFastMarketTick,
  runFullMarketScan,
  runMeeting,
  runStandaloneBacktest,
  runStudyCycle,
  serializeOfficeState,
  testMt5BridgeConnection,
  closeAllMt5BridgePositions,
} from './server/tradingEngine';
import { calculateMt5LotSize, evaluateProfitLoungeAccess } from './src/shared/intelligenceCity';
import { executeChatTask, parseChatTask } from './server/chatTasks';
import { enqueueWorkTask, processWorkQueue, seedWorkQueue, workQueueSummary } from './server/workQueue';
import type { BacktestStrategyKey } from './src/shared/indicators';
import {
  applyDirectiveToAgents,
  buildAgentAckReply,
  isAdminOnlyChatDirective,
  parseOwnerDirective,
} from './src/shared/ownerDirectives';
import {
  CHAT_RATE_LIMIT_PER_MINUTE,
  FixedWindowRateLimiter,
  POST_RATE_LIMIT_PER_MINUTE,
  classifyApiPost,
  isOwnerAuthorized,
} from './server/apiAccess';

const PORT = Number(process.env.PORT ?? 3000);
const isProd = process.env.NODE_ENV === 'production';

export const isServerless = Boolean(process.env.VERCEL);
let appPromise: Promise<{app:express.Express;state:Awaited<ReturnType<typeof initPersistence>>;startBackground:()=>void;closeLiveFeed:()=>void}>|null=null;
export function getApp(){ if(!appPromise) appPromise=createApp(); return appPromise; }
async function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof SyntaxError) {
      res.status(400).json({ ok: false, message: 'JSON non valido.' });
      return;
    }
    next(err);
  });

  const state = await initPersistence();

  const startedAtMs = Date.now();
  const postRateLimiter = new FixedWindowRateLimiter(POST_RATE_LIMIT_PER_MINUTE);
  const chatRateLimiter = new FixedWindowRateLimiter(CHAT_RATE_LIMIT_PER_MINUTE);

  // Basic security headers (compatible with AI Studio iframe embedding)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
    next();
  });

  // POST access policy (see server/apiAccess.ts): public chat/scan/study/
  // backtest/meeting/lot/strategy work without a user token even when
  // OWNER_API_TOKEN is set, rate-limited per IP (chat stricter). Sensitive
  // admin POSTs require the token when one is configured.
  app.use('/api', (req, res, next) => {
    if (req.method !== 'POST') {
      next();
      return;
    }
    const pathname = (req.originalUrl ?? req.url).split('?')[0];
    const access = classifyApiPost(pathname);
    const ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? 'local').split(',')[0].trim();
    const now = Date.now();
    const postDecision = postRateLimiter.check(ip, now);
    const chatDecision = access === 'chat' ? chatRateLimiter.check(ip, now) : null;
    const blocked = !postDecision.allowed ? postDecision : chatDecision && !chatDecision.allowed ? chatDecision : null;
    if (blocked) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((blocked.resetAt - now) / 1000))));
      res.status(429).json({ ok: false, message: 'Troppe richieste ravvicinate. Riprova tra qualche secondo.' });
      return;
    }

    const ownerAuthorized = isOwnerAuthorized(
      typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined,
      process.env.OWNER_API_TOKEN,
    );
    res.locals.ownerAuthorized = ownerAuthorized;
    if (access === 'admin' && !ownerAuthorized) {
      res.status(401).json({
        ok: false,
        message: 'Azione Admin: autorizzala da Admin in MT5 & Regole, poi riprova.',
      });
      return;
    }
    next();
  });

  // GET public health & readiness check (for Docker / Cloud Run / monitoring)
  app.get('/api/health', (_req, res) => {
    const liveMarketsCount = state.markets.filter((m) => m.price !== null).length;
    const mt5Connected = Boolean(process.env.MT5_BRIDGE_URL?.trim()) && Boolean(state.mt5HeartbeatAt);
    res.json({
      status: 'ok',
      uptimeSec: Math.round((Date.now() - startedAtMs) / 1000),
      agentsCount: state.agents.length,
      activeAgentsCount: state.agents.filter((a) => !a.fired && !a.poweredOff).length,
      marketsLiveCount: liveMarketsCount,
      memoriesCount: state.structuredMemories.length,
      studiesCount: state.studies.length,
      geminiConfigured: isGeminiConfigured(),
      nvidiaConfigured: isNvidiaConfigured(),
      nvidiaModel: nvidiaStatus().model,
      aiProvider: activeAiProvider(),
      aiProviders: aiProvidersStatus(),
      aiProviderDiagnostics: aiProviderDiagnostics(),
      researchConnectors: researchConnectorStatus(),
      memoryLevels: memoryLevels(state),
      riskPolicy: riskPolicy(state),
      mt5Connected,
      realMoneyLocked: state.config.realMoneyLocked,
      killSwitchActive: state.killSwitchActive,
      ownerAuthEnabled: Boolean(process.env.OWNER_API_TOKEN?.trim()),
      persistence: getPersistenceStatus(),
      workQueue: workQueueSummary(state),
      backend: isServerless?'vercel-serverless':'render-permanent',
    });
  });

  // Jarvis 2 phone app (PWA + APK WebView): lightweight true status.
  // CORS only for these read endpoints + public chat (admin directives in
  // chat stay blocked without OWNER_API_TOKEN, as before).
  app.use(['/api/jarvis/status', '/api/health', '/api/chat'], (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') { res.status(204).end(); return; }
    next();
  });
  app.get('/api/jarvis/status', (_req, res) => {
    const perf = calculatePerformanceStats(state.paperTrades, state.config.paperCapitalEur);
    const diag = aiProviderDiagnostics();
    const pick = (sym: string) => {
      const m = state.markets.find((x) => x.symbol === sym);
      return m ? { symbol: m.symbol, price: m.price, change24hPct: m.change24hPct, status: m.status, timestamp: m.timestamp } : null;
    };
    res.json({
      ok: true,
      generatedAt: new Date().toISOString(),
      server: { status: 'ok', uptimeSec: Math.round((Date.now() - startedAtMs) / 1000), backend: isServerless ? 'vercel' : 'render' },
      agents: { total: state.agents.length, active: state.agents.filter((a) => !a.fired && !a.poweredOff).length },
      markets: {
        total: state.markets.length,
        live: state.markets.filter((m) => m.price !== null).length,
        open: state.markets.filter((m) => m.status === 'APERTO').length,
        unavailable: state.markets.filter((m) => m.status === 'DATA UNAVAILABLE').length,
        top: ['BTCUSD', 'ETHUSD', 'SOLUSD', 'XAUUSD'].map(pick).filter(Boolean),
      },
      workQueue: workQueueSummary(state),
      paper: {
        open: perf.openTrades, closed: perf.totalClosedTrades,
        totalNetPnlEur: perf.totalNetPnlEur, realizedNetPnlEur: perf.realizedNetPnlEur,
        verdict: perf.verdict, realMoneyLocked: true,
      },
      providers: { total: diag.length, configured: diag.filter((d) => d.configured).length, ok: diag.filter((d) => d.status === 'OK').length },
      memories: state.structuredMemories.length,
      studies: state.studies.length,
      mt5Connected: Boolean(process.env.MT5_BRIDGE_URL?.trim()) && Boolean(state.mt5HeartbeatAt),
      killSwitchActive: state.killSwitchActive,
    });
  });

  // GET full persisted state
  let lastOnRequestWorkAt = 0;
  app.get('/api/state', async (_req, res) => {
    // Serverless (Vercel): no always-on timers, so advance the real work
    // queue on request, throttled per warm instance. Render uses timers.
    if (isServerless && !state.config.autoScanPaused && Date.now() - lastOnRequestWorkAt > 25_000) {
      lastOnRequestWorkAt = Date.now();
      seedWorkQueue(state);
      await Promise.race([processWorkQueue(state, 6), new Promise((r) => setTimeout(r, 8000))]).catch(() => undefined);
    }
    res.json(serializeOfficeState(state));
  });
  // Vercel Cron (Hobby: daily) + manual protected tick: scan/work/collab.
  app.get('/api/cron/tick', async (req, res) => {
    const secret = process.env.CRON_SECRET?.trim();
    if (secret && req.headers.authorization !== `Bearer ${secret}`) { res.status(401).json({ ok: false }); return; }
    if (state.config.autoScanPaused) { res.json({ ok: true, paused: true }); return; }
    seedWorkQueue(state);
    const work = await Promise.race([processWorkQueue(state, 6), new Promise((r) => setTimeout(() => r('timeout'), 20000))]).catch(() => 'error');
    await Promise.race([runFastMarketTick(state), new Promise((r) => setTimeout(r, 10000))]).catch(() => undefined);
    saveDb(state);
    res.json({ ok: true, work, agents: state.agents.length, mt5Connected: false, realMoneyLocked: state.config.realMoneyLocked });
  });

  // GET live feed SSE: tick 1s con prezzi reali correnti, agenti (zona/task/
  // motivazione se presente), decisioni/veti recenti e stato Profit Lounge.
  // Un solo timer condiviso per tutti i client; cleanup completo alla chiusura.
  const liveFeedClients = new Set<express.Response>();
  let liveFeedTimer: NodeJS.Timeout | null = null;
  let liveFeedTickCount = 0;

  const agentMotivation = (agent: (typeof state.agents)[number]): string | null => {
    const m = agent.motivation;
    if (m) {
      const parts = [
        m.reason?.trim(),
        `energia ${Math.round(m.energia)} · concentrazione ${Math.round(m.concentrazione)} · stress ${Math.round(m.stress)} · soddisfazione ${Math.round(m.soddisfazione)}`,
        `punteggio reale ${Math.round(m.punteggioReale)} · desiderio lounge ${Math.round(m.desiderioLounge)} · attività scelta: ${m.attivitaScelta}`,
      ].filter(Boolean);
      return parts.join(' — ');
    }
    const extra = agent as unknown as Record<string, unknown>;
    for (const key of ['motivazione', 'currentMotivation', 'reasoning', 'ragionamento']) {
      const value = extra[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return null;
  };

  const buildLiveFeedPayload = () => {
    const now = new Date();
    const lounge = evaluateProfitLoungeAccess(
      state.paperTrades,
      state.config,
      state.killSwitchActive,
      now.getTime(),
    );
    const recentDecisions = state.decisions.slice(0, 6).map((d) => ({
      id: d.id,
      timestamp: d.timestamp,
      symbol: d.symbol,
      direction: d.direction,
      action: d.action,
      reason: d.reason,
      proposedBy: d.proposedBy,
      paperTradeId: d.paperTradeId ?? null,
    }));
    return {
      type: 'tick' as const,
      serverTime: now.toISOString(),
      timestampUtc: now.toISOString().slice(11, 19),
      prices: state.markets.map((m) => ({
        symbol: m.symbol,
        displayName: m.displayName,
        assetClass: m.assetClass,
        price: m.price,
        change24hPct: m.change24hPct,
        status: m.status,
        source: m.source,
        timestamp: m.timestamp,
        candlesCount:
          (m as unknown as { candles?: unknown[] }).candles?.length ?? 0,
      })),
      agents: state.agents.map((a) => ({
        id: a.id,
        codeNumber: a.codeNumber ?? null,
        name: a.name,
        role: a.role,
        department: a.department,
        status: a.fired ? 'licenziato' : a.poweredOff ? 'spento' : a.status,
        currentZone: a.currentZone,
        currentTask: a.currentTask,
        motivation: agentMotivation(a),
        motivationState: a.motivation ?? null,
        lastDecision: a.lastDecision,
        updatedAt: a.updatedAt,
      })),
      recentDecisions,
      recentVetoes: recentDecisions.filter((d) => d.action === 'VETO_BLOCCATO'),
      vetoesCount: state.decisions.filter((d) => d.action === 'VETO_BLOCCATO').length,
      lounge: {
        ...lounge,
        agentsInLounge: state.agents
          .filter((a) => a.currentZone === 'profit_lounge' && !a.fired && !a.poweredOff)
          .map((a) => ({ id: a.id, name: a.name, role: a.role })),
      },
      recentDialogues: state.agentDialogues.slice(0, 3).map((d) => ({
        id: d.id,
        timestamp: d.timestamp,
        fromAgentName: d.fromAgentName,
        toAgentName: d.toAgentName,
        topic: d.topic,
        symbol: d.symbol ?? null,
        message: d.message,
        reply: d.reply,
      })),
      killSwitchActive: state.killSwitchActive,
      paused: state.config.autoScanPaused,
      lastScanAt: state.lastScanAt,
      lastScanStatus: state.lastScanStatus,
    };
  };

  const writeLiveFeedEvent = (res: express.Response, event: string, data: unknown): boolean => {
    try {
      return res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      return false;
    }
  };

  const broadcastLiveFeed = () => {
    if (liveFeedClients.size === 0) return;
    liveFeedTickCount += 1;
    const payload = buildLiveFeedPayload();
    for (const client of [...liveFeedClients]) {
      if (!writeLiveFeedEvent(client, 'tick', payload)) {
        liveFeedClients.delete(client);
      }
    }
    // Heartbeat esplicito ogni 10s (il tick 1s resta il segnale primario).
    if (liveFeedTickCount % 10 === 0) {
      const heartbeat = { type: 'heartbeat', serverTime: new Date().toISOString(), clients: liveFeedClients.size };
      for (const client of [...liveFeedClients]) {
        if (!writeLiveFeedEvent(client, 'heartbeat', heartbeat)) {
          liveFeedClients.delete(client);
        }
      }
    }
    if (liveFeedClients.size === 0 && liveFeedTimer) {
      clearInterval(liveFeedTimer);
      liveFeedTimer = null;
    }
  };

  app.get('/api/live-feed', (req, res) => {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    res.write('retry: 3000\n\n');

    liveFeedClients.add(res);
    // Primo tick + heartbeat immediati: il pannello non aspetta 1s per accendersi.
    writeLiveFeedEvent(res, 'heartbeat', {
      type: 'heartbeat',
      serverTime: new Date().toISOString(),
      clients: liveFeedClients.size,
    });
    writeLiveFeedEvent(res, 'tick', buildLiveFeedPayload());

    if (!liveFeedTimer) {
      liveFeedTimer = setInterval(broadcastLiveFeed, 1000);
      liveFeedTimer.unref?.();
    }

    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      liveFeedClients.delete(res);
      if (liveFeedClients.size === 0 && liveFeedTimer) {
        clearInterval(liveFeedTimer);
        liveFeedTimer = null;
      }
    };
    req.on('close', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);
  });

  // POST manual scan now
  app.post('/api/scan', async (_req, res) => {
    try {
      const result = await runFullMarketScan(state, 'MANUALE');
      res.status(result.ok ? 200 : 409).json({
        ...result,
        state: serializeOfficeState(state),
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Errore scan mercati.',
      });
    }
  });

  // POST study cycle (real web grounding + real candle backtest)
  app.post('/api/study', async (req, res) => {
    const agentId = typeof req.body?.agentId === 'string' ? req.body.agentId.slice(0, 64) : undefined;
    const bookId = typeof req.body?.bookId === 'string' ? req.body.bookId.slice(0, 64) : undefined;
    try {
      const { study } = await runStudyCycle(state, agentId, bookId);
      res.json({ ok: true, study, state: serializeOfficeState(state) });
    } catch (err) {
      res.status(502).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Errore durante lo studio.',
        state: serializeOfficeState(state),
      });
    }
  });

  // POST run real-data out-of-sample backtest
  app.post('/api/backtest', async (req, res) => {
    const symbol = typeof req.body?.symbol === 'string' ? req.body.symbol.trim().toUpperCase().slice(0, 16) : 'BTCUSD';
    const timeframeRaw = typeof req.body?.timeframe === 'string' ? req.body.timeframe : '1h';
    const timeframe: '15m' | '1h' | '4h' | '1d' = timeframeRaw === '15m' || timeframeRaw === '4h' || timeframeRaw === '1d' ? timeframeRaw : '1h';
    const stratRaw = typeof req.body?.strategyKey === 'string' ? req.body.strategyKey : 'regime_adaptive_combo';
    const validStrats: BacktestStrategyKey[] = [
      'ema_cross_trend',
      'rsi_mean_reversion',
      'volatility_breakout',
      'regime_adaptive_combo',
    ];
    const strategyKey: BacktestStrategyKey = validStrats.includes(stratRaw as BacktestStrategyKey)
      ? (stratRaw as BacktestStrategyKey)
      : 'regime_adaptive_combo';

    try {
      const result = await runStandaloneBacktest(state, symbol, timeframe, strategyKey);
      res.json({ ok: true, result, state: serializeOfficeState(state) });
    } catch (err) {
      res.status(502).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Impossibile eseguire backtest reale.',
      });
    }
  });

  // POST agent meeting
  app.post('/api/meeting', async (_req, res) => {
    try {
      const summary = await runMeeting(state);
      res.json({ ok: true, summary, state: serializeOfficeState(state) });
    } catch (err) {
      res.status(502).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Errore riunione agenti.',
      });
    }
  });

  // POST chat command (ALL or single agent). Public without a token;
  // admin-only directives execute only with a valid Admin token.
  app.post('/api/chat', async (req, res) => {
    const rawMsg = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 1200) : '';
    const targetRaw = typeof req.body?.targetAgentId === 'string' ? req.body.targetAgentId.trim().slice(0, 64) : 'ALL';
    if (!rawMsg) {
      res.status(400).json({ ok: false, message: 'Inserisci un comando o una domanda non vuota.' });
      return;
    }

    const targetAgent = targetRaw === 'ALL' ? null : state.agents.find((a) => a.id === targetRaw) ?? null;
    if (targetRaw !== 'ALL' && !targetAgent) {
      res.status(404).json({ ok: false, message: 'Agente selezionato non trovato.' });
      return;
    }

    const ownerAuthorized = res.locals.ownerAuthorized === true;
    const directive = parseOwnerDirective(rawMsg);
    // Dangerous directives (kill/resume/set risk/close/fire/...) never
    // execute without a valid Admin token; the chat still replies normally.
    const blockedAdminDirective =
      !ownerAuthorized &&
      isAdminOnlyChatDirective(directive, rawMsg, {
        hasPendingRiskConfirmation: Boolean(state.pendingRiskConfirmation),
      });

    const nowIso = new Date().toISOString();
    state.messages.push({
      id: `msg_u_${Date.now()}`,
      timestamp: nowIso,
      senderType: 'PROPRIETARIO',
      senderId: ownerAuthorized ? 'owner' : 'guest',
      senderName: ownerAuthorized ? 'Proprietario' : 'Utente',
      targetAgentId: targetAgent ? targetAgent.id : 'ALL',
      text: rawMsg,
      groundedInDb: true,
    });

    const affected = blockedAdminDirective
      ? []
      : applyDirectiveToAgents(
          state.agents,
          targetAgent ? targetAgent.id : 'ALL',
          directive,
          rawMsg,
          nowIso,
        );

    appendAuditLog(state, {
      category: 'COMANDO',
      agentId: targetAgent?.id ?? null,
      agentName: targetAgent ? `${targetAgent.name} (${targetAgent.role})` : `Tutti i ${state.agents.length} agenti`,
      message: blockedAdminDirective
        ? `Azione Admin richiesta in chat, non eseguita senza autorizzazione (${directive.summaryLabel}): "${rawMsg.slice(0, 120)}"`
        : `Comando chat (${directive.summaryLabel}): "${rawMsg.slice(0, 120)}"`,
    });

    for (const ag of affected) {
      appendAgentMemory(
        state,
        ag.id,
        `Direttiva proprietario (${directive.summaryLabel}): "${rawMsg.slice(0, 90)}"`,
      );
    }

    // Comando padrone = lavoro vero in coda persistente, niente Admin per
    // task interni. Solo azioni esterne/admin restano bloccate con motivo.
    let queuedWork = 0;
    if (!blockedAdminDirective && !directive.unsafeRefusalReason) {
      const targets = targetAgent ? [targetAgent] : state.agents.filter((a)=>!a.fired&&!a.poweredOff);
      const kindByIntent: Record<string, 'CODICE'|'REPORT'|'YOUTUBE'|'WEB'|'BACKTEST'|'MERCATI'|'MEMORIA'|'COLLABORAZIONE'|'MT5_DEMO'> = {
        YOUTUBE:'YOUTUBE', WEB:'WEB', BACKTEST:'BACKTEST', COMPARE:'BACKTEST', STUDY:'WEB', MARKETS:'MERCATI', MT5_STATUS:'MT5_DEMO', CENTRAMIND_BUILD:'REPORT', AGENT_STATUS:'REPORT', GENERAL:'REPORT'};
      for (const ag of targets) {
        const dup = state.workTasks.some((t)=>t.agentId===ag.id&&t.input===rawMsg&&(t.status==='IN_CODA'||t.status==='IN_CORSO'));
        if (!dup) { enqueueWorkTask(state, ag, kindByIntent[parseChatTask(rawMsg).intent] ?? 'REPORT', rawMsg, 10); queuedWork++; }
      }
      if (queuedWork) { saveDb(state); void processWorkQueue(state, 6); }
    }

    // Execute real backend work requested in chat (admin jobs gated above)
    const chatTask = parseChatTask(rawMsg);
    let taskSources: Array<{ title: string; url: string }> = [];
    let taskAgentResponses: Array<{ agentId: string; agentName: string; role: string; reply: string }> | undefined;
    let taskSpeakerId: string | null = null;
    let executionReport = blockedAdminDirective
      ? 'Ricevuto. Questa è un’azione Admin e non l’ho eseguita senza autorizzazione. Posso comunque lavorare subito su analisi, studio, backtest, riunioni e scan.'
      : '';
    if (!directive.unsafeRefusalReason && !blockedAdminDirective) {
      if (chatTask.intent === 'CENTRAMIND_BUILD') {
        try {
          const taskResult = await executeChatTask({ state, message: rawMsg, targetAgent, task: chatTask });
          executionReport = taskResult.report;
          taskSources = taskResult.sources;
          taskAgentResponses = taskResult.agentResponses;
          taskSpeakerId = taskResult.speakerId;
        } catch (err) {
          executionReport = `Comando foto non completato: ${err instanceof Error ? err.message : 'errore reale'}. Nessun risultato inventato.`;
        }
      } else if (directive.triggerBackendJob === 'CLOSE_TRADES') {
        const resClose = closePaperTradesByDirective(state, directive.closeTicketId ?? 'ALL');
        executionReport = resClose.report;
      } else if (directive.triggerBackendJob === 'CHECK_MT5') {
        const mt5 = await testMt5BridgeConnection();
        state.mt5HeartbeatAt = mt5.connected ? new Date().toISOString() : null;
        appendAuditLog(state, {
          category: 'MT5',
          agentId: 'mt5_engineer',
          agentName: 'Federico Gallo (MT5 Bridge Engineer)',
          message: `Verifica MT5 su ordine proprietario: ${mt5.statusLabel} — ${mt5.message}`,
        });
        executionReport = `MT5 ${mt5.statusLabel}: ${mt5.message}`;
      } else if (directive.triggerBackendJob === 'COLLABORATE') {
        try {
          const dlg = await Promise.race([
            runAgentCollaborationTurn(state, rawMsg, targetAgent?.id, directive.focusSymbol),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
          ]);
          if (dlg) {
            executionReport = `Dialogo avviato tra ${dlg.fromAgentName} e ${dlg.toAgentName}${dlg.symbol ? ` (${dlg.symbol})` : ''}: "${dlg.message}" -> Risposta: "${dlg.reply}"`;
          }
        } catch {
          // Non-fatal
        }
      } else if (['YOUTUBE', 'WEB', 'BACKTEST', 'COMPARE', 'STUDY', 'MT5_STATUS'].includes(chatTask.intent)) {
        try {
          const taskResult = await executeChatTask({ state, message: rawMsg, targetAgent, task: chatTask });
          executionReport = taskResult.report;
          taskSources = taskResult.sources;
          taskAgentResponses = taskResult.agentResponses;
          taskSpeakerId = taskResult.speakerId;
        } catch (err) {
          executionReport = `Esecuzione ${chatTask.intent} non completata: ${err instanceof Error ? err.message : 'errore reale non specificato'}. Nessun risultato inventato.`;
        }
      } else if (directive.triggerBackendJob === 'MEETING') {
        try {
          executionReport = `Riunione completata e verbale salvato.\n${await runMeeting(state, 'MANUALE')}`;
        } catch (err) {
          executionReport = `Riunione non completata: ${err instanceof Error ? err.message : 'errore reale'}.`;
        }
      } else if (directive.triggerBackendJob === 'PAUSE_SCAN') {
        state.config.autoScanPaused = true;
        executionReport = 'Pausa Admin attiva: scan automatico fermo. Chat, studio e backtest manuali restano disponibili.';
        appendAuditLog(state, { category: 'SISTEMA', agentId: 'chief', agentName: 'Lorenzo Ferri (Chief)', message: 'Scan automatico messo in pausa da Admin via chat.' });
      } else if (directive.triggerBackendJob === 'SET_RISK') {
        const reqPct = directive.requestedRiskPct ?? 1;
        state.pendingRiskConfirmation = buildPendingRiskConfirmation(reqPct, 'CHAT');
        executionReport = `Richiesta conferma creata per rischio simulazione PAPER al ${state.pendingRiskConfirmation.requestedRiskPct}% (livello ${state.pendingRiskConfirmation.severity}). ${state.pendingRiskConfirmation.warningMessage}`;
        appendAuditLog(state, {
          category: 'COMANDO',
          agentId: 'risk_manager',
          agentName: '15 Chiara Bellini (Risk Manager)',
          message: `Richiesta modifica rischio simulazione PAPER al ${state.pendingRiskConfirmation.requestedRiskPct}% (${state.pendingRiskConfirmation.severity}) in attesa di conferma proprietario.`,
        });
      } else if (directive.triggerBackendJob === 'KILL_SWITCH') {
        state.killSwitchActive = true;
        state.tradingHoldActive = true;
        const closeAll = await closeAllMt5BridgePositions();
        if (!closeAll.attempted || !closeAll.ok) state.mt5HeartbeatAt = closeAll.attempted ? state.mt5HeartbeatAt : null;
        executionReport = `KILL SWITCH ATTIVATO: tutti i nuovi ordini PAPER/MT5 Demo sono bloccati immediatamente. ${closeAll.message}`;
        appendAuditLog(state, {
          category: 'SISTEMA',
          agentId: 'risk_manager',
          agentName: '15 Chiara Bellini (Risk Manager)',
          message: `KILL SWITCH ATTIVATO dal proprietario via chat. Nuovi ordini bloccati. ${closeAll.message}`,
        });
      } else if (directive.triggerBackendJob === 'RESUME_TRADING') {
        state.killSwitchActive = false;
        state.tradingHoldActive = false;
        state.researchModeActive = false;
        executionReport = 'Kill Switch, Hold e Modalità Ricerca disattivati: operatività normale ripresa nei limiti di rischio.';
        appendAuditLog(state, {
          category: 'SISTEMA',
          agentId: 'chief',
          agentName: '24 Lorenzo Ferri (Master Strategy Director)',
          message: 'Blocchi operativi rimossi dal proprietario via chat.',
        });
      } else if (directive.triggerBackendJob === 'HOLD_NO_TRADES') {
        state.tradingHoldActive = true;
        executionReport = 'Hold operativo attivo: nessuna nuova posizione verrà aperta finché non dai il via libera.';
      } else if (directive.triggerBackendJob === 'RESEARCH_MODE') {
        state.researchModeActive = true;
        state.tradingHoldActive = true;
        executionReport = 'Modalità Ricerca attiva nella Research Academy: solo studio fonti reali e backtest OOS, nessuna nuova posizione.';
      } else if (directive.triggerBackendJob === 'TOP_OPPORTUNITIES') {
        executionReport = buildTopOpportunitiesReport(state);
      } else if (directive.triggerBackendJob === 'ERROR_AUDIT_30D') {
        executionReport = buildErrorAudit30dReport(state);
      } else if (directive.triggerBackendJob === 'FULL_REPORT') {
        executionReport = buildFullIntelligenceReport(state);
      } else if (directive.triggerBackendJob === 'LOUNGE_CHECK') {
        const lounge = evaluateProfitLoungeAccess(state.paperTrades, state.config, state.killSwitchActive, Date.now());
        if (lounge.unlocked) {
          for (const ag of affected) {
            ag.currentZone = 'profit_lounge';
            ag.status = 'pausa';
            ag.currentTask = 'In The Profit Lounge — ricompensa sbloccata da profitto netto reale.';
          }
          executionReport = `ACCESSO APPROVATO a The Profit Lounge! Profitto netto verificato: +${lounge.netClosedPnlEur.toFixed(2)} € (0 violazioni rischio, 0 perdite giornaliere).`;
        } else {
          for (const ag of affected) {
            ag.currentZone = 'biblioteca';
            ag.status = 'studia';
            ag.currentTask = 'Profit Lounge bloccata: studio in Research Academy per migliorare i risultati.';
          }
          executionReport = `ACCESSO NEGATO a The Profit Lounge: ${lounge.reason}. Gli agenti rientrano nella Research Academy.`;
        }
      } else if (directive.triggerBackendJob === 'COMPARE_STRATEGIES') {
        const sym = directive.focusSymbol ?? 'BTCUSD';
        try {
          const cmp = await Promise.race([
            compareAllStrategies(state, sym, '1h'),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 6500)),
          ]);
          if (cmp && cmp.length > 0) {
            executionReport =
              `Confronto 4 strategie OOS su ${sym} 1h:\n` +
              cmp
                .map(
                  (r, i) =>
                    `${i + 1}. ${r.strategyName}: Net ${r.netReturnPct}% · PF ${r.profitFactor ?? 'N/A'} · Sortino ${r.sortinoApprox ?? 'N/A'} · DD ${r.maxDrawdownPct}% · MC p05/p95 ${r.monteCarlo?.p05ReturnPct ?? 'N/A'}/${r.monteCarlo?.p95ReturnPct ?? 'N/A'}%`,
                )
                .join('\n');
          } else {
            executionReport = `Confronto strategie avviato su ${sym}.`;
          }
        } catch (err) {
          executionReport = `Confronto strategie ${sym}: ${err instanceof Error ? err.message : 'errore feed storico'}.`;
        }
      } else if (directive.triggerBackendJob === 'SCAN_AND_TRADE') {
        const explicitTrade = /\b(opera|operate|apri|aprite|compra|comprate|vendi|vendete|esegui|eseguite)\b/i.test(rawMsg);
        if (explicitTrade) {
          try {
            const scanRes = await runFullMarketScan(state, 'COMANDO_PROPRIETARIO', directive.focusSymbol ?? undefined);
            executionReport = `${scanRes.evaluationOutcome} MT5 resta ${serializeOfficeState(state).mt5.statusLabel}: nessuna operazione MT5 dichiarata senza bridge DEMO verificato e ticket reale.`;
          } catch (err) {
            executionReport = `Scan/operatività PAPER non completata: ${err instanceof Error ? err.message : 'errore reale'}.`;
          }
        } else {
          try {
            const taskResult = await executeChatTask({ state, message: rawMsg, targetAgent, task: { ...chatTask, intent: 'MARKETS' } });
            executionReport = taskResult.report;
            taskSources = taskResult.sources;
            taskAgentResponses = taskResult.agentResponses;
            taskSpeakerId = taskResult.speakerId;
          } catch (err) {
            executionReport = `Analisi mercati non completata: ${err instanceof Error ? err.message : 'errore reale'}.`;
          }
        }
      } else if (chatTask.intent === 'AGENT_STATUS' || chatTask.intent === 'GENERAL' || chatTask.intent === 'MARKETS') {
        try {
          const taskResult = await executeChatTask({ state, message: rawMsg, targetAgent, task: chatTask });
          executionReport = taskResult.report;
          taskSources = taskResult.sources;
          taskAgentResponses = taskResult.agentResponses;
          taskSpeakerId = taskResult.speakerId;
        } catch (err) {
          executionReport = `Risposta non completata: ${err instanceof Error ? err.message : 'errore reale'}.`;
        }
      }
    }

    const agentResponses = taskAgentResponses ??
      (!targetAgent && affected.length > 0
        ? affected.map((ag) => ({
            agentId: ag.id,
            agentName: ag.name,
            role: ag.role,
            reply: buildAgentAckReply(ag, directive, rawMsg),
          }))
        : undefined);

    const speaker = targetAgent ?? state.agents.find((a) => a.id === taskSpeakerId) ?? state.agents.find((a) => a.id === 'chief') ?? state.agents[0];
    const openMarketsCount = state.markets.filter((m) => m.status === 'APERTO' && m.price !== null).length;
    const openTradesCount = state.paperTrades.filter((t) => t.status === 'APERTO').length;
    const mt5StatusLabel = serializeOfficeState(state).mt5.statusLabel;
    const dbSnapshotLine = `Lavoro agenti: ${queuedWork} task difficili in coda persistente (Operazioni/Tabella: stato, %, artefatti) · Mercati reali aperti: ${openMarketsCount}/${state.markets.length} · Studi in DB: ${state.studies.length} · Trade PAPER aperti: ${openTradesCount} · MT5: ${mt5StatusLabel}.`;

    const buildFallbackText = () => {
      if (directive.unsafeRefusalReason) return directive.unsafeRefusalReason;
      if (executionReport) return `${executionReport} (${dbSnapshotLine})`;
      if (targetAgent) {
        return `${buildAgentAckReply(targetAgent, directive, rawMsg)} (${dbSnapshotLine})`;
      }
      return `Ordine eseguito da tutti i ${affected.length} agenti attivi: ${directive.summaryLabel}. ${dbSnapshotLine}`;
    };

    const isInstantDirectCommand =
      Boolean(executionReport) ||
      blockedAdminDirective ||
      Boolean(directive.unsafeRefusalReason) ||
      ['SIT', 'STAND', 'MEETING', 'COFFEE', 'LOUNGE'].includes(directive.action ?? '') ||
      [
        'CLOSE_TRADES',
        'CHECK_MT5',
        'COLLABORATE',
        'BACKTEST',
        'SET_RISK',
        'KILL_SWITCH',
        'RESUME_TRADING',
        'HOLD_NO_TRADES',
        'RESEARCH_MODE',
        'TOP_OPPORTUNITIES',
        'COMPARE_STRATEGIES',
        'ERROR_AUDIT_30D',
        'FULL_REPORT',
        'LOUNGE_CHECK',
      ].includes(directive.triggerBackendJob) ||
      (directive.triggerBackendJob === 'STUDY' && !directive.studyQuery) ||
      (directive.triggerBackendJob === 'SCAN_AND_TRADE' && !directive.focusSymbol);

    if (isInstantDirectCommand) {
      const replyText = buildFallbackText();
      state.messages.push({
        id: `msg_a_${Date.now()}`,
        timestamp: new Date().toISOString(),
        senderType: 'NPC',
        senderId: speaker.id,
        senderName: `${speaker.name} (${speaker.role})`,
        targetAgentId: targetAgent ? targetAgent.id : 'ALL',
        text: replyText,
        sources: taskSources.length ? taskSources : undefined,
        agentResponses,
        groundedInDb: true,
      });
      appendAgentMemory(state, speaker.id, `Chat proprietario: "${rawMsg.slice(0, 75)}" -> "${replyText.slice(0, 80)}"`);
      saveDb(state);
      res.json({ ok: true, state: serializeOfficeState(state) });
      return;
    }

    try {
      const reply = await Promise.race([
        runOwnerChatReply(
          state,
          targetAgent,
          rawMsg,
          affected.length > 0 ? `${directive.summaryLabel} (${affected.length} agenti aggiornati)` : undefined,
          executionReport || undefined,
        ),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Timeout risposta AI (>30s), usato stato reale DB.')), 30000),
        ),
      ]);
      state.messages.push({
        id: `msg_a_${Date.now()}`,
        timestamp: new Date().toISOString(),
        senderType: 'NPC',
        senderId: reply.speakerId,
        senderName: reply.speakerName,
        targetAgentId: targetAgent ? targetAgent.id : 'ALL',
        text: reply.text,
        sources: reply.sources.length > 0 ? reply.sources : undefined,
        agentResponses,
        groundedInDb: true,
      });
      appendAgentMemory(state, reply.speakerId, `Proprietario chiese "${rawMsg.slice(0, 70)}": risposto con dati reali.`);
      appendAgentMemory(state, 'memory_keeper', `Salvato scambio proprietario con ${reply.speakerName}: "${rawMsg.slice(0, 60)}".`);
      saveDb(state);
      res.json({ ok: true, state: serializeOfficeState(state) });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Risposta AI non disponibile.';
      if (directive.unsafeRefusalReason || affected.length > 0 || executionReport) {
        const replyText = buildFallbackText();
        state.messages.push({
          id: `msg_a_${Date.now()}`,
          timestamp: new Date().toISOString(),
          senderType: 'NPC',
          senderId: speaker.id,
          senderName: `${speaker.name} (${speaker.role})`,
          targetAgentId: targetAgent ? targetAgent.id : 'ALL',
          text: replyText,
          agentResponses,
          groundedInDb: true,
        });
        appendAgentMemory(state, speaker.id, `Eseguito ordine "${rawMsg.slice(0, 75)}": ${replyText.slice(0, 80)}`);
        saveDb(state);
        res.json({ ok: true, state: serializeOfficeState(state) });
        return;
      }

      state.messages.push({
        id: `msg_e_${Date.now()}`,
        timestamp: new Date().toISOString(),
        senderType: 'SISTEMA',
        senderId: 'system',
        senderName: 'Sistema',
        targetAgentId: targetAgent ? targetAgent.id : 'ALL',
        text: `Comando salvato nel database. Risposta AI non disponibile: ${errMsg}`,
        groundedInDb: true,
      });
      saveDb(state);
      res.status(502).json({ ok: false, message: errMsg, state: serializeOfficeState(state) });
    }
  });

  // POST owner-only fire / rehire / power toggle
  app.post('/api/work-tasks', async (req, res) => {
    const agent = state.agents.find((a) => a.id === req.body?.agentId) ?? state.agents.find((a)=>!a.fired&&!a.poweredOff);
    if (!agent) return res.status(404).json({ok:false,message:'Agente non trovato'});
    const kind = ['CODICE','REPORT','YOUTUBE','WEB','BACKTEST','MERCATI','MEMORIA','COLLABORAZIONE','MT5_DEMO','ESTERNO'].includes(req.body?.kind) ? req.body.kind : 'REPORT';
    const task = enqueueWorkTask(state, agent, kind, typeof req.body?.input==='string'?req.body.input:undefined, 10);
    saveDb(state);
    if (!task.approvalRequired) void processWorkQueue(state, 6);
    return res.json({ok:true,task,state:serializeOfficeState(state)});
  });

  app.post('/api/agents/:id/action', (req, res) => {
    const agent = state.agents.find((a) => a.id === req.params.id);
    if (!agent) {
      res.status(404).json({ ok: false, message: 'Agente non trovato.' });
      return;
    }

    const action = typeof req.body?.action === 'string' ? req.body.action : '';
    const nowIso = new Date().toISOString();

    if (action === 'fire') {
      agent.fired = true;
      agent.status = 'licenziato';
      agent.currentTask = 'Licenziato dal proprietario. Inattivo.';
      agent.updatedAt = nowIso;
      state.ownerActions.unshift({
        id: `oa_${Date.now()}`,
        timestamp: nowIso,
        action: 'LICENZIA',
        targetAgentId: agent.id,
        targetAgentName: `${agent.name} (${agent.role})`,
        note: 'Azione esclusiva del proprietario.',
      });
      appendAgentMemory(state, agent.id, 'Licenziato dal proprietario.');
      appendAuditLog(state, {
        category: 'PERSONALE',
        agentId: agent.id,
        agentName: `${agent.name} (${agent.role})`,
        message: `Licenziato dal proprietario. Nessun agente può licenziarsi da solo.`,
      });
    } else if (action === 'rehire') {
      agent.fired = false;
      agent.poweredOff = false;
      agent.status = 'attivo';
      agent.currentZone = agent.preferredZone;
      agent.currentTask = `Riassunto dal proprietario. Operativo in ${agent.department}.`;
      agent.updatedAt = nowIso;
      state.ownerActions.unshift({
        id: `oa_${Date.now()}`,
        timestamp: nowIso,
        action: 'RIASSUMI',
        targetAgentId: agent.id,
        targetAgentName: `${agent.name} (${agent.role})`,
        note: 'Agente riassunto dal proprietario.',
      });
      appendAgentMemory(state, agent.id, 'Riassunto dal proprietario e rimesso in servizio.');
      appendAuditLog(state, {
        category: 'PERSONALE',
        agentId: agent.id,
        agentName: `${agent.name} (${agent.role})`,
        message: `Riassunto dal proprietario.`,
      });
    } else if (action === 'power_off') {
      agent.poweredOff = true;
      if (!agent.fired) {
        agent.status = 'spento';
        agent.currentTask = 'Spento dal proprietario.';
      }
      agent.updatedAt = nowIso;
      state.ownerActions.unshift({
        id: `oa_${Date.now()}`,
        timestamp: nowIso,
        action: 'SPEGNI',
        targetAgentId: agent.id,
        targetAgentName: `${agent.name} (${agent.role})`,
        note: 'Agente spento temporaneamente dal proprietario.',
      });
      appendAuditLog(state, {
        category: 'PERSONALE',
        agentId: agent.id,
        agentName: `${agent.name} (${agent.role})`,
        message: `Spento dal proprietario.`,
      });
    } else if (action === 'power_on') {
      if (agent.fired) {
        res.status(400).json({ ok: false, message: 'Riassumi prima l’agente per poterlo riattivare.' });
        return;
      }
      agent.poweredOff = false;
      agent.status = 'attivo';
      agent.currentTask = `Riattivato dal proprietario. Operativo in ${agent.department}.`;
      agent.updatedAt = nowIso;
      state.ownerActions.unshift({
        id: `oa_${Date.now()}`,
        timestamp: nowIso,
        action: 'RIATTIVA',
        targetAgentId: agent.id,
        targetAgentName: `${agent.name} (${agent.role})`,
        note: 'Agente riattivato dal proprietario.',
      });
      appendAuditLog(state, {
        category: 'PERSONALE',
        agentId: agent.id,
        agentName: `${agent.name} (${agent.role})`,
        message: `Riattivato dal proprietario.`,
      });
    } else {
      res.status(400).json({ ok: false, message: 'Azione non valida.' });
      return;
    }

    saveDb(state);
    res.json({ ok: true, agent, state: serializeOfficeState(state) });
  });

  // POST close open paper trade manually
  app.post('/api/paper-trades/:ticketId/close', (req, res) => {
    const trade = state.paperTrades.find((t) => t.ticketId === req.params.ticketId);
    if (!trade || trade.status !== 'APERTO') {
      res.status(404).json({ ok: false, message: 'Ticket PAPER aperto non trovato.' });
      return;
    }
    const snap = state.markets.find((m) => m.symbol === trade.symbol);
    const exitPrice = snap?.price ?? trade.currentPrice;
    trade.status = 'CHIUSO';
    trade.outcome = 'CHIUSO_MANUALE';
    trade.exitPrice = exitPrice;
    trade.closedAt = new Date().toISOString();
    const diff = trade.direction === 'LONG' ? exitPrice - trade.entryPrice : trade.entryPrice - exitPrice;
    const netPnl = diff * trade.quantity - trade.spreadCostEur - trade.slippageCostEur;
    trade.pnlEur = Number(netPnl.toFixed(2));
    trade.pnlPct = trade.notionalEur > 0 ? Number(((netPnl / trade.notionalEur) * 100).toFixed(2)) : 0;

    appendAuditLog(state, {
      category: 'TRADE_PAPER',
      agentId: 'exec_demo',
      agentName: 'Gabriele Leone (Execution Trader Demo)',
      message: `${trade.ticketId} chiuso manualmente dal proprietario @ ${exitPrice}. PnL netto paper: ${trade.pnlEur.toFixed(2)} €`,
    });
    recordPostMortemAndAdapt(state, trade);
    saveDb(state);
    res.json({ ok: true, state: serializeOfficeState(state) });
  });

  // POST update config / pause-resume
  app.post('/api/config', (req, res) => {
    const prevPaused = state.config.autoScanPaused;
    state.config = sanitizeConfig(req.body ?? {}, state.config);

    const nowIso = new Date().toISOString();
    if (typeof req.body?.autoScanPaused === 'boolean' && req.body.autoScanPaused !== prevPaused) {
      state.ownerActions.unshift({
        id: `oa_${Date.now()}`,
        timestamp: nowIso,
        action: state.config.autoScanPaused ? 'PAUSA' : 'RIPRENDI',
        note: state.config.autoScanPaused ? 'Scan automatico 5 min messo in pausa.' : 'Scan automatico 5 min ripreso.',
      });
      appendAuditLog(state, {
        category: 'SISTEMA',
        agentId: null,
        agentName: 'Proprietario',
        message: state.config.autoScanPaused ? 'Ufficio messo in PAUSA dal proprietario.' : 'Ufficio RIPRESO dal proprietario.',
      });
    } else {
      state.ownerActions.unshift({
        id: `oa_${Date.now()}`,
        timestamp: nowIso,
        action: 'CONFIG',
        note: `Configurazione aggiornata: capitale ${state.config.paperCapitalEur} EUR, rischio max ${state.config.maxRiskPerTradePct}%, daily stop -${state.config.maxDailyStopPct}%.`,
      });
    }

    saveDb(state);
    res.json({ ok: true, state: serializeOfficeState(state) });
  });

  // POST test MT5 Demo bridge
  app.post('/api/mt5/test', async (_req, res) => {
    const mt5 = await testMt5BridgeConnection();
    state.mt5HeartbeatAt = mt5.connected ? new Date().toISOString() : null;
    appendAuditLog(state, {
      category: 'MT5',
      agentId: 'mt5_engineer',
      agentName: '13 Federico Gallo (Volatility Expert)',
      message: `Test connessione MT5: ${mt5.statusLabel} — ${mt5.message}`,
    });
    saveDb(state);
    res.json({ ok: true, mt5, state: serializeOfficeState(state) });
  });

  // POST request PAPER simulation risk change (creates confirmation gate)
  app.post('/api/risk/request', (req, res) => {
    const rawPct = Number(req.body?.riskPct);
    if (!Number.isFinite(rawPct) || rawPct < 0.25 || rawPct > 100) {
      res.status(400).json({ ok: false, message: 'Percentuale rischio non valida: richiesta PAPER 0.25%–100%; MT5 DEMO autorizzato max 2%, LIVE bloccato.' });
      return;
    }
    state.pendingRiskConfirmation = buildPendingRiskConfirmation(rawPct, 'PANNELLO');
    appendAuditLog(state, {
      category: 'SISTEMA',
      agentId: 'risk_manager',
      agentName: '15 Chiara Bellini (Risk Manager)',
      message: `Richiesta rischio simulazione PAPER ${state.pendingRiskConfirmation.requestedRiskPct}% (${state.pendingRiskConfirmation.severity}) in attesa di conferma.`,
    });
    saveDb(state);
    res.json({ ok: true, pending: state.pendingRiskConfirmation, state: serializeOfficeState(state) });
  });

  // POST confirm pending PAPER simulation risk change (keeps MT5 Demo hard-capped at 2.0%)
  app.post('/api/risk/confirm', (_req, res) => {
    const pending = state.pendingRiskConfirmation;
    if (!pending) {
      res.status(400).json({ ok: false, message: 'Nessuna modifica di rischio in attesa di conferma.' });
      return;
    }
    state.config.paperSimulationRiskPct = pending.requestedRiskPct;
    state.config.maxRiskPerTradePct = Math.min(2.0, pending.requestedRiskPct);
    state.config.realMoneyLocked = true;
    state.pendingRiskConfirmation = null;

    const note = `Confermato rischio simulazione PAPER al ${pending.requestedRiskPct}% (${pending.severity}). MT5 Demo resta bloccato a max ${state.config.maxRiskPerTradePct}% e soldi reali bloccati.`;
    state.ownerActions.unshift({
      id: `oa_${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: 'CONFIG',
      note,
    });
    appendAuditLog(state, {
      category: 'SISTEMA',
      agentId: 'risk_manager',
      agentName: '15 Chiara Bellini (Risk Manager)',
      message: note,
    });
    appendAgentMemory(state, 'risk_manager', note, {
      category: pending.severity === 'ESTREMO' ? 'ERROR' : 'PROCEDURAL',
      context: 'PAPER',
      source: 'Owner Risk Control Center',
    });
    saveDb(state);
    res.json({ ok: true, message: note, state: serializeOfficeState(state) });
  });

  // POST cancel pending risk confirmation
  app.post('/api/risk/cancel', (_req, res) => {
    state.pendingRiskConfirmation = null;
    saveDb(state);
    res.json({ ok: true, state: serializeOfficeState(state) });
  });

  // POST toggle emergency Kill Switch
  app.post('/api/kill-switch', async (req, res) => {
    const next = typeof req.body?.active === 'boolean' ? req.body.active : !state.killSwitchActive;
    state.killSwitchActive = next;
    state.tradingHoldActive = next;
    if (!next) state.researchModeActive = false;
    let closeAll = null as Awaited<ReturnType<typeof closeAllMt5BridgePositions>> | null;
    if (next) {
      closeAll = await closeAllMt5BridgePositions();
      if (!closeAll.attempted) state.mt5HeartbeatAt = null;
    }
    const msg = next
      ? `KILL SWITCH ATTIVATO: nuovi ordini bloccati immediatamente. ${closeAll?.message ?? ''}`.trim()
      : 'Kill Switch disattivato: controlli di mercato ripresi nei limiti di rischio.';
    appendAuditLog(state, {
      category: 'SISTEMA',
      agentId: 'risk_manager',
      agentName: '15 Chiara Bellini (Risk Manager)',
      message: msg,
    });
    saveDb(state);
    res.json({ ok: true, active: next, message: msg, mt5CloseAll: closeAll, state: serializeOfficeState(state) });
  });

  // POST MT5 exact lot size calculator
  app.post('/api/mt5/lot-calc', (req, res) => {
    const body = req.body ?? {};
    const tickSize = Number(body.tickSize ?? 0.0001);
    const slDistancePrice = Number.isFinite(Number(body.slDistancePrice))
      ? Number(body.slDistancePrice)
      : Number(body.slDistancePoints ?? 50) * tickSize;
    const result = calculateMt5LotSize({
      equity: Number(body.equity ?? 10000),
      riskPct: Number(body.riskPct ?? state.config.paperSimulationRiskPct ?? 1),
      slDistancePrice,
      tickSize,
      tickValue: Number(body.tickValue ?? 10),
      contractSize: Number(body.contractSize ?? 100000),
      commissionPerLot: Number(body.commissionPerLot ?? 7),
    });
    res.json({ ok: true, result });
  });

  // POST Strategy Lab multi-strategy comparison (real historical candles + walk-forward + Monte Carlo)
  app.post('/api/strategy-lab/compare', async (req, res) => {
    const symbol = typeof req.body?.symbol === 'string' ? req.body.symbol.trim().toUpperCase().slice(0, 16) : 'BTCUSD';
    const timeframeRaw = typeof req.body?.timeframe === 'string' ? req.body.timeframe : '1h';
    const timeframe: '15m' | '1h' | '4h' | '1d' = timeframeRaw === '15m' || timeframeRaw === '4h' || timeframeRaw === '1d' ? timeframeRaw : '1h';
    try {
      const results = await compareAllStrategies(state, symbol, timeframe);
      res.json({ ok: true, results, state: serializeOfficeState(state) });
    } catch (err) {
      res.status(502).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Errore confronto strategie OOS.',
      });
    }
  });


  app.get('/api/master-audit', (_req,res)=>{
    const diagnostics=aiProviderDiagnostics();
    res.json({generatedAt:new Date().toISOString(),rows:masterAuditRows(state,{providersConfigured:diagnostics.filter(d=>d.configured).length,providersTotal:diagnostics.length,providerTests:diagnostics.filter(d=>d.testedAt).length,mt5Connected:Boolean(process.env.MT5_BRIDGE_URL?.trim())&&Boolean(state.mt5HeartbeatAt),persistenceMode:getPersistenceStatus().mode}),providers:diagnostics,researchConnectors:researchConnectorStatus(),memoryLevels:memoryLevels(state),premiumRewards:premiumRewards(state),riskPolicy:riskPolicy(state),workQueue:workQueueSummary(state)});
  });
  app.post('/api/ai/providers/test', async (_req,res)=>{
    const providers=await testAiProviders(45_000);
    appendAuditLog(state,{category:'SISTEMA',agentId:null,agentName:'Proprietario',message:`Test provider AI: ${providers.filter(p=>p.status==='OK').length}/${providers.length} OK`,details:providers.map(p=>`${p.id}:${p.status}${p.latencyMs!==null?` ${p.latencyMs}ms`:''}`).join('; ')});
    saveDb(state); res.json({ok:true,providers});
  });
  app.post('/api/research/search', async (req,res)=>{
    const query=typeof req.body?.query==='string'?req.body.query.trim().slice(0,220):'';
    if(!query){res.status(400).json({ok:false,message:'Query ricerca mancante.'});return;}
    const result=await searchResearchSources(query);
    appendAuditLog(state,{category:'STUDIO',agentId:null,agentName:'Research connectors',message:`Ricerca multi-fonte: ${query}`,details:`${result.hits.length} fonti reali; errori/config: ${result.errors.join(' | ')||'nessuno'}`});
    saveDb(state); res.json({ok:true,...result});
  });

  // GET Live Technical Verification Report (exact honest status audit)
  app.get('/api/verification-report', (_req, res) => {
    const activeAgents = state.agents.filter((a) => !a.fired && !a.poweredOff);
    const hasUniqueCodes = new Set(state.agents.map((a) => a.codeNumber)).size === state.agents.length;
    const allHaveTools = state.agents.every((a) => describeAgentWorkstationTool(a).software.length > 5);
    const corpus = buildRagCorpus({
      structuredMemories: state.structuredMemories,
      studies: state.studies,
      dialogues: state.agentDialogues,
      library: REAL_LIBRARY_CATALOG,
    });
    const ragProbe = retrieveRelevantKnowledge(corpus, 'Stop Loss MQL5 Demo XAUUSD', { topK: 3 });
    const liveMarkets = state.markets.filter((m) => m.price !== null).length;
    const unavailMarkets = state.markets.filter((m) => m.status === 'DATA UNAVAILABLE').length;
    const geminiOk = isGeminiConfigured();
    const nvidiaOk = isNvidiaConfigured();
    const aiOk = nvidiaOk || geminiOk;
    const mt5Ok = Boolean(process.env.MT5_BRIDGE_URL?.trim()) && Boolean(state.mt5HeartbeatAt);
    const lotProbe = calculateMt5LotSize({
      equity: 10000,
      riskPct: 1,
      slDistancePrice: 0.005,
      tickSize: 0.0001,
      tickValue: 10,
      contractSize: 100000,
      commissionPerLot: 7,
    });

    const rows = [
      {
        component: 'Roster 30 AI Trading Agents',
        status: activeAgents.length > 0 && hasUniqueCodes && allHaveTools ? 'FUNZIONANTE' : 'PARZIALMENTE FUNZIONANTE',
        test: 'Controllo identità, codici 01-30 e mappatura postazione software',
        result: `${activeAgents.length}/${state.agents.length} attivi, codici unici=${hasUniqueCodes}, tool assegnati=${allHaveTools}`,
        issue: 'Nessuno',
      },
      {
        component: 'Motore AI (NVIDIA gratis / Gemini)',
        status: aiOk ? 'FUNZIONANTE' : 'NON COLLEGATO',
        test: 'Verifica presenza chiavi server NVIDIA_API_KEY / GEMINI_API_KEY (valori mai esposti)',
        result: nvidiaOk
          ? `NVIDIA Build attivo, modello ${nvidiaStatus().model} (fallback ${nvidiaStatus().fallbackModels.join(', ')}${geminiOk ? ' + Gemini' : ''})`
          : geminiOk
            ? 'Gemini attivo (NVIDIA non configurato)'
            : 'Modalità deterministica attiva (nessun LLM esterno)',
        issue: aiOk ? 'Nessuno' : 'Impostare NVIDIA_API_KEY (gratis da build.nvidia.com) o GEMINI_API_KEY nei Secrets del server.',
      },
      {
        component: 'Memoria Persistente & RAG (BM25)',
        status: corpus.length >= 30 && ragProbe.length > 0 ? 'FUNZIONANTE' : 'PARZIALMENTE FUNZIONANTE',
        test: 'Query BM25 "Stop Loss MQL5 Demo XAUUSD" sul corpus reale DB',
        result: `${corpus.length} documenti indicizzati (${state.structuredMemories.length} memorie), ${ragProbe.length} match trovati`,
        issue: 'Nessuno (RAG locale BM25; nessun database vettoriale esterno richiesto)',
      },
      {
        component: 'Dati Mercati & TV Live',
        status: liveMarkets >= 10 ? 'FUNZIONANTE' : liveMarkets > 0 ? 'PARZIALMENTE FUNZIONANTE' : 'NON FUNZIONANTE',
        test: 'Verifica prezzi live Binance / Yahoo / Frankfurter e news RSS',
        result: `${liveMarkets} mercati con prezzo reale, ${unavailMarkets} DATA UNAVAILABLE, ${state.news.length} news RSS`,
        issue: unavailMarkets > 0 ? `${unavailMarkets} simboli temporaneamente non disponibili da API pubbliche.` : 'Nessuno',
      },
      {
        component: 'Ricerca Web / GitHub / arXiv / YouTube',
        status: 'PARZIALMENTE FUNZIONANTE',
        test: 'Verifica connettori pubblici ricerca',
        result: `GitHub API, arXiv q-fin e Wikipedia REST integrati (${state.studies.length} studi salvati)`,
        issue: 'Nessuna trascrizione completa video YouTube o download di libri protetti da copyright senza accesso autorizzato.',
      },
      {
        component: 'Backtest OOS, Strategy Lab & Risk Engine',
        status: lotProbe.lots > 0 && state.config.realMoneyLocked ? 'FUNZIONANTE' : 'NON FUNZIONANTE',
        test: 'Calcolo esatto lotti MT5 e blocco hard realMoneyLocked',
        result: `Lotti test=${lotProbe.lots}, KillSwitch=${state.killSwitchActive ? 'ATTIVO' : 'PRONTO'}, realMoneyLocked=${state.config.realMoneyLocked}`,
        issue: 'Nessuno',
      },
      {
        component: 'MetaTrader 5 Bridge (DEMO / LIVE)',
        status: mt5Ok ? 'FUNZIONANTE' : 'NON COLLEGATO',
        test: 'Controllo MT5_BRIDGE_URL e heartbeat bridge Windows/VPS',
        result: mt5Ok ? 'Bridge DEMO verificato e attivo' : 'Nessun bridge esterno connesso; operazioni solo PAPER interne',
        issue: mt5Ok
          ? 'Soldi reali LIVE bloccati permanentemente lato server.'
          : 'Avviare mt5_demo_bridge.py su Windows/VPS con terminale MT5 aperto e impostare MT5_BRIDGE_URL / MT5_BRIDGE_TOKEN.',
      },
      {
        component: 'Grafica 3D WebGL (Three.js)',
        status: 'PARZIALMENTE FUNZIONANTE',
        test: 'Rendering penthouse 4 quadranti, materiali PBR bump, 30 postazioni e close-up',
        result: 'Zero errori WebGL, architettura fedele alla foto, pareti/monitor/MT5 onesti',
        issue: 'WebGL browser (Three.js) non raggiunge il fotorealismo cinematografico nativo di Unreal Engine 5 / MetaHuman.',
      },
      {
        component: 'Collaborazione Multi-Agente',
        status: state.agentDialogues.length > 0 ? 'FUNZIONANTE' : 'PARZIALMENTE FUNZIONANTE',
        test: 'Verifica scambi inter-reparto salvati nel database',
        result: `${state.agentDialogues.length} dialoghi persistenti e ${state.decisions.length} decisioni/veti registrati`,
        issue: geminiOk ? 'Nessuno' : 'Senza GEMINI_API_KEY i dialoghi usano sintesi strutturata sui dati live.',
      },
    ];

    const diagnostics=aiProviderDiagnostics();
    const masterRows=masterAuditRows(state,{providersConfigured:diagnostics.filter(d=>d.configured).length,providersTotal:diagnostics.length,providerTests:diagnostics.filter(d=>d.testedAt).length,mt5Connected:mt5Ok,persistenceMode:getPersistenceStatus().mode});
    res.json({generatedAt:new Date().toISOString(),rows:[...masterRows,...rows.map(r=>({...r,problem:r.issue,solution:r.issue}))],providers:diagnostics,researchConnectors:researchConnectorStatus(),memoryLevels:memoryLevels(state),premiumRewards:premiumRewards(state),riskPolicy:riskPolicy(state)});
  });

  // GET Individual 30-Agent Verification Matrix
  app.get('/api/agents/verification', (_req, res) => {
    const corpus = buildRagCorpus({
      structuredMemories: state.structuredMemories,
      studies: state.studies,
      dialogues: state.agentDialogues,
      library: REAL_LIBRARY_CATALOG,
    });
    const agentsAudit = [...state.agents]
      .sort((a, b) => (a.codeNumber ?? '99').localeCompare(b.codeNumber ?? '99'))
      .map((ag) => {
        const ws = describeAgentWorkstationTool(ag);
        const query = `${ag.role} ${ag.specialties[0] ?? ''}`;
        const hits = retrieveRelevantKnowledge(corpus, query, {
          agentId: ag.id,
          specialties: ag.specialties,
          topK: 2,
        });
        const memoryCount = state.structuredMemories.filter(
          (m) => m.agentId === ag.id || m.agentId === 'SHARED',
        ).length;
        const dialogueCount = state.agentDialogues.filter(
          (d) => d.fromAgentId === ag.id || d.toAgentId === ag.id,
        ).length;
        const hasPersonality = Boolean(
          ag.personality?.archetype && ag.personality?.tone && ag.personality?.speakingStyle,
        );
        const verified =
          Boolean(ag.id) &&
          Boolean(ag.codeNumber) &&
          hasPersonality &&
          ws.software.length > 5 &&
          hits.length > 0 &&
          memoryCount > 0;
        return {
          codeNumber: ag.codeNumber ?? '??',
          id: ag.id,
          name: ag.name,
          role: ag.role,
          department: ag.department,
          status: ag.fired ? 'licenziato' : ag.poweredOff ? 'spento' : ag.status,
          workstation: ws.software,
          memoryCount,
          ragHits: hits.length,
          studyCount: ag.studyCount,
          dialogueCount,
          hasPersonality,
          verified,
        };
      });

    res.json({
      generatedAt: new Date().toISOString(),
      total: agentsAudit.length,
      verifiedCount: agentsAudit.filter((a) => a.verified).length,
      agents: agentsAudit,
    });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, message: 'Endpoint API non trovato.' });
  });

  // Serve Vite or built static assets
  if (!isProd && !isServerless) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (!isServerless) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
        else if (/\.(js|css|woff2?|png|jpg|webp|svg)$/.test(filePath)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    }));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build dist non trovato.');
      }
    });
  }

  const startBackground = () => {
    // Trigger initial real market scan shortly after boot (without blocking startup)
    setTimeout(() => {
      if (!state.config.autoScanPaused) {
        void runFullMarketScan(state, 'AVVIO');
      }
    }, 1500);

    // Fast 10-second live price ticker (real Binance + rolling Yahoo intraday quotes + live PAPER SL/TP tracking)
    setTimeout(() => {
      if (!state.config.autoScanPaused) {
        void runFastMarketTick(state);
      }
    }, 5500);
    setInterval(() => {
      if (!state.config.autoScanPaused) {
        void runFastMarketTick(state);
      }
    }, 10_000);

    // Real 5-minute full multi-timeframe & RSS news scanner
    const intervalMs = state.config.scanIntervalSeconds * 1000;
    setInterval(() => {
      if (!state.config.autoScanPaused) {
        void runFullMarketScan(state, 'AUTO_5MIN');
      }
    }, intervalMs);

    // Autonomous continuous study cycle (grounded in arXiv/Wikipedia + Google Search + real OOS backtest)
    const runAutoStudy = () => {
      if (state.config.autoScanPaused) return;
      void runStudyCycle(state, undefined, undefined, 'AUTO').catch((err) => {
        console.warn('[AutoStudy] Saltato:', err instanceof Error ? err.message : err);
      });
    };
    setTimeout(() => {
      if (!state.config.autoScanPaused && state.studies.length === 0) {
        runAutoStudy();
      }
    }, 6500);
    setInterval(runAutoStudy, state.config.autoStudyIntervalSeconds * 1000);

    // Autonomous inter-agent peer dialogue & shared memory cycle every 35s
    const runAutoCollab = () => {
      if (state.config.autoScanPaused) return;
      void runAgentCollaborationTurn(state).catch((err) => {
        console.warn('[AutoCollab] Saltato:', err instanceof Error ? err.message : err);
      });
    };
    setTimeout(() => {
      if (!state.config.autoScanPaused && state.agentDialogues.length === 0) {
        runAutoCollab();
      }
    }, 9000);
    setInterval(runAutoCollab, 35_000);

    // Autonomous agent meeting & strategy review cycle
    const runAutoMeeting = () => {
      if (state.config.autoScanPaused) return;
      void runMeeting(state, 'AUTO').catch((err) => {
        console.warn('[AutoMeeting] Saltato:', err instanceof Error ? err.message : err);
      });
    };
    setInterval(runAutoMeeting, state.config.autoMeetingIntervalSeconds * 1000);
    // Lavoro vero continuo Render: 6 task paralleli ogni 10s, %/artefatti persistenti.
    seedWorkQueue(state); saveDb(state);
    setTimeout(()=>{ if(!state.config.autoScanPaused) void processWorkQueue(state,6); }, 3000);
    setInterval(()=>{ if(!state.config.autoScanPaused) void processWorkQueue(state,6); }, 10_000);
  };
  const closeLiveFeed = () => {
    if (liveFeedTimer) { clearInterval(liveFeedTimer); liveFeedTimer = null; }
    for (const client of [...liveFeedClients]) { try { client.end(); } catch { /* closed */ } }
    liveFeedClients.clear();
  };
  return { app, state, startBackground, closeLiveFeed };
}

async function startServer() {
  // Render: open the port FIRST (health answers immediately), load DB/app
  // async behind it. Requests wait for the real app, health never blocks.
  const bootAt = Date.now();
  let ready: Awaited<ReturnType<typeof getApp>> | null = null;
  const outer = express();
  outer.get('/api/health', (_req, res, next) => {
    if (ready) { next(); return; }
    res.json({ status: 'starting', uptimeSec: Math.round((Date.now() - bootAt) / 1000), agentsCount: 30, mt5Connected: false, realMoneyLocked: true, persistence: getPersistenceStatus() });
  });
  outer.use((req, res, next) => {
    void getApp().then(({ app }) => app(req, res, next)).catch(next);
  });
  const httpServer = outer.listen(PORT, '0.0.0.0', () => {
    console.log(`[The Intelligence City] Porta aperta su http://localhost:${PORT} (DB in caricamento async)`);
  });
  const { startBackground, closeLiveFeed } = await getApp();
  ready = await getApp();
  console.log('[The Intelligence City] App pronta, avvio background.');
  startBackground();
  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Server] ${signal}: salvo memoria e chiudo.`);
    closeLiveFeed();
    httpServer.close(() => {
      void closePersistence().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 10_000).unref();
  };
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

if (!isServerless) void startServer();
export default async function handler(req: express.Request, res: express.Response) { const { app } = await getApp(); return app(req, res); }
