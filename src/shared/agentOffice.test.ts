import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAgentOfficeModel,
  buildOfficeProjects,
  buildPnlLeaderboard,
  computeEvidenceProgress,
  EVIDENCE_TARGETS,
  EVIDENCE_WEIGHTS,
  type AgentOfficeStateInput,
} from './agentOffice';
import type {
  Agent,
  AgentDialogue,
  ChatMessage,
  DecisionRecord,
  PaperTrade,
  StrategyStatusRow,
  StudyRecord,
} from './types';

function agent(patch: Partial<Agent>): Agent {
  return {
    id: 'a1',
    name: 'Ada',
    role: 'Quant',
    department: 'Ricerca',
    label: 'AI Trading Agent',
    originGroup: 'CentraMind',
    specialties: [],
    preferredZone: 'scrivanie',
    currentZone: 'scrivanie',
    status: 'attivo',
    fired: false,
    poweredOff: false,
    currentTask: 'Analisi BTC',
    lastStudy: null,
    lastDecision: null,
    studyCount: 2,
    booksCompletedIds: [],
    score: null,
    measuredTrades: 0,
    measuredPnl: 0,
    memoryNotes: [],
    visual: { skin: '#fff', hair: '#000', hairStyle: 'short', suit: '#111', shirt: '#eee', deskIndex: 0 },
    updatedAt: '2026-12-31T00:00:00.000Z',
    ...patch,
  };
}

function study(id: string, withBacktest: boolean): StudyRecord {
  return {
    id,
    timestamp: '2026-12-31T00:00:00.000Z',
    agentId: 'a1',
    agentName: 'Ada',
    title: `Studio ${id}`,
    authorOrSource: 'Fonte',
    url: null,
    urlVerifiedType: 'curated_library',
    category: 'Trading',
    conceptLearned: 'x',
    hypothesis: 'y',
    backtestSummary: withBacktest ? ({} as StudyRecord['backtestSummary']) : null,
    outcome: 'MEMORIZZATO',
    cycleStage: 'Studio',
    isNovelStrategy: false,
    collaborators: [],
  };
}

function trade(patch: Partial<PaperTrade>): PaperTrade {
  return {
    ticketId: 'PAPER-0001',
    label: 'PAPER',
    symbol: 'BTCUSD',
    assetClass: 'Crypto',
    direction: 'LONG',
    status: 'CHIUSO',
    openedAt: '2026-12-30T10:00:00.000Z',
    closedAt: '2026-12-30T12:00:00.000Z',
    entryPrice: 100,
    currentPrice: 101,
    exitPrice: 101,
    stopLoss: 99,
    takeProfit: 102,
    quantity: 1,
    notionalEur: 100,
    riskPct: 1,
    riskEur: 1,
    spreadCostEur: 0,
    slippageCostEur: 0,
    reason: 'test',
    strategyName: 'EMA',
    source: 'test',
    approvingAgents: [],
    outcome: 'TAKE_PROFIT',
    pnlEur: 5,
    pnlPct: 5,
    ...patch,
  };
}

function decision(patch: Partial<DecisionRecord>): DecisionRecord {
  return {
    id: 'd1',
    timestamp: '2026-12-31T01:00:00.000Z',
    symbol: 'ETHUSD',
    direction: 'NESSUNA',
    action: 'VETO_BLOCCATO',
    reason: 'Spread alto',
    votes: [],
    proposedBy: 'a1',
    ...patch,
  };
}

test('formula prove: pesi sommano 100 e progresso è cappato ai traguardi', () => {
  assert.equal(Object.values(EVIDENCE_WEIGHTS).reduce((a, b) => a + b, 0), 100);
  const empty = computeEvidenceProgress({ studies: [], decisions: [], paperTrades: [] });
  assert.equal(empty.pct, 0);

  const half = computeEvidenceProgress({
    studies: Array.from({ length: 15 }, (_, i) => study(`s${i}`, i < 5)),
    decisions: Array.from({ length: 15 }, (_, i) => decision({ id: `d${i}` })),
    paperTrades: Array.from({ length: 15 }, (_, i) => trade({ ticketId: `PAPER-${i}` })),
  });
  assert.equal(half.pct, 50);
  assert.deepEqual(
    half.components.map((c) => [c.count, c.target, c.points]),
    [
      [15, EVIDENCE_TARGETS.studies, 12.5],
      [5, EVIDENCE_TARGETS.backtests, 12.5],
      [15, EVIDENCE_TARGETS.decisions, 12.5],
      [15, EVIDENCE_TARGETS.closedPaperTrades, 12.5],
    ],
  );

  const over = computeEvidenceProgress({
    studies: Array.from({ length: 90 }, (_, i) => study(`s${i}`, true)),
    decisions: Array.from({ length: 90 }, (_, i) => decision({ id: `d${i}` })),
    paperTrades: Array.from({ length: 90 }, (_, i) => trade({ ticketId: `PAPER-${i}` })),
  });
  assert.equal(over.pct, 100, 'oltre il traguardo non si guadagnano punti extra');
});

test('progetto strategia: 40 punti backtest + 60 punti campione PAPER cappato a 20', () => {
  const rows: StrategyStatusRow[] = [
    {
      key: 'ema_cross_trend',
      label: 'EMA Cross',
      closedTrades: 10,
      wins: 6,
      losses: 4,
      consecutiveLosses: 0,
      netPnlEur: 12,
      winRatePct: 60,
      lastBacktestPf: 1.4,
      lastBacktestVerdict: 'CANDIDATO PAPER',
      status: 'ATTIVA',
    },
    {
      key: 'rsi_mean_reversion',
      label: 'RSI',
      closedTrades: 40,
      wins: 20,
      losses: 20,
      consecutiveLosses: 1,
      netPnlEur: -3,
      winRatePct: 50,
      lastBacktestPf: null,
      lastBacktestVerdict: 'NON PROVATO',
      status: 'NON PROVATA',
    },
  ];
  const [ema, rsi] = buildOfficeProjects(rows, 'ema_cross_trend');
  assert.equal(ema.progressPct, 70); // 40 + 60*10/20
  assert.equal(ema.isActiveStrategy, true);
  assert.equal(rsi.progressPct, 60); // nessun backtest, campione oltre target cappato
  assert.equal(rsi.lastBacktestPf, null);
});

test('leaderboard PnL: solo measuredTrades > 0, ordinata per measuredPnl', () => {
  const board = buildPnlLeaderboard([
    agent({ id: 'zero', name: 'Zero', measuredTrades: 0, measuredPnl: 999 }),
    agent({ id: 'neg', name: 'Neg', measuredTrades: 4, measuredPnl: -8 }),
    agent({ id: 'pos', name: 'Pos', measuredTrades: 2, measuredPnl: 10 }),
  ]);
  assert.deepEqual(board.map((r) => [r.rank, r.agentId, r.pnlPerTrade]), [
    [1, 'pos', 5],
    [2, 'neg', -2],
  ]);
});

test('modello completo: 0 attribuiti resta onesto, comunicazioni e operazioni ordinate', () => {
  const messages: ChatMessage[] = [
    {
      id: 'm1',
      timestamp: '2026-12-31T02:00:00.000Z',
      senderType: 'PROPRIETARIO',
      senderId: 'owner',
      senderName: 'Proprietario',
      targetAgentId: 'a1',
      text: 'Controlla BTC',
      groundedInDb: true,
    },
  ];
  const dialogues: AgentDialogue[] = [
    {
      id: 'g1',
      timestamp: '2026-12-31T03:00:00.000Z',
      fromAgentId: 'a1',
      fromAgentName: 'Ada',
      fromRole: 'Quant',
      toAgentId: 'a2',
      toAgentName: 'Bruno',
      toRole: 'Risk',
      topic: 'BTC',
      message: 'Setup debole',
      reply: 'Concordo',
      memorySaved: 'nota',
    },
  ];
  const state: AgentOfficeStateInput = {
    agents: [agent({}), agent({ id: 'a2', name: 'Bruno', status: 'pausa', currentTask: 'Pausa' })],
    studies: [study('s1', true)],
    decisions: [decision({})],
    paperTrades: [trade({}), trade({ ticketId: 'PAPER-0002', status: 'APERTO', closedAt: null, outcome: 'APERTO', pnlEur: -1 })],
    messages,
    agentDialogues: dialogues,
    strategyStats: [],
    performance: {
      totalClosedTrades: 1,
      openTrades: 1,
      wins: 1,
      losses: 0,
      winRatePct: 100,
      profitFactor: null,
      maxDrawdownEur: 0,
      maxDrawdownPct: 0,
      netPnlEur: 5,
      realizedGrossPnlEur: 5,
      unrealizedGrossPnlEur: -1,
      realizedNetPnlEur: 5,
      unrealizedNetPnlEur: -1,
      totalNetPnlEur: 4,
      totalCostsEur: 0,
      expectancyEur: 5,
      verdict: 'NON PROVATO',
      verdictNote: 'campione piccolo',
    },
    autonomousMode: {
      enabled: true,
      activeStrategyKey: 'ema_cross_trend',
      activeStrategyLabel: 'EMA Cross',
      lastStudyAutoAt: null,
      nextStudyAutoAt: null,
      lastMeetingAutoAt: null,
      nextMeetingAutoAt: null,
      strategySwitchesCount: 0,
    },
  };
  const model = buildAgentOfficeModel(state);
  assert.deepEqual(model.leaderboard, [], 'nessun trade attribuito => classifica vuota');
  assert.equal(model.pnl.attributedTrades, 0);
  assert.equal(model.pnl.attributedPnlEur, 0);
  assert.equal(model.pnl.totalPaperPnlEur, 4, 'totale PAPER resta separato, non ripartito');
  assert.equal(model.communications[0].kind, 'DIALOGO', 'più recente prima');
  assert.equal(model.communications[0].agentId, 'a1');
  assert.equal(model.communications[1].agentId, 'a1', 'target chat cliccabile');
  assert.equal(model.operations[0].kind, 'DECISIONE');
  assert.equal(model.agentTasks[0].agentId, 'a1', 'attivi prima di pausa');
  assert.equal(model.activeAgents, 2);
});

test('veto log raggruppa duplicati per simbolo/direzione/motivo', () => {
  const state = {
    agents: [agent({})], studies: [], paperTrades: [], messages: [], agentDialogues: [],
    decisions: [decision({ id: 'd1' }), decision({ id: 'd2', timestamp: '2026-12-31T02:00:00.000Z' })],
    strategyStats: [],
    performance: {
      totalClosedTrades: 0, openTrades: 0, wins: 0, losses: 0, winRatePct: 0,
      profitFactor: null, maxDrawdownEur: 0, maxDrawdownPct: 0, netPnlEur: 0,
      realizedGrossPnlEur: 0, unrealizedGrossPnlEur: 0, realizedNetPnlEur: 0,
      unrealizedNetPnlEur: 0, totalNetPnlEur: 0, totalCostsEur: 0,
      expectancyEur: 0, verdict: 'NON PROVATO' as const, verdictNote: 'test',
    },
    autonomousMode: {
      enabled: true, activeStrategyKey: 'ema_cross_trend' as const, activeStrategyLabel: 'EMA Cross',
      lastStudyAutoAt: null, nextStudyAutoAt: null, lastMeetingAutoAt: null,
      nextMeetingAutoAt: null, strategySwitchesCount: 0,
    },
  };
  const model = buildAgentOfficeModel(state);
  assert.equal(model.operations.length, 1);
  assert.match(model.operations[0].headline, /VETO ×2/);
});
