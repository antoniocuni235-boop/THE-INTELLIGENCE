import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMt5VerificationChecklist,
  calculateMt5LotSize,
  classifyMemoryCategory,
  computeAgentEvaluation,
  computeExtendedBacktestStats,
  evaluateProfitLoungeAccess,
} from './intelligenceCity';
import { DEFAULT_CONFIG } from './riskEngine';
import { createInitialAgents } from './rosterAndLibrary';
import type { PaperTrade } from './types';

function makeTrade(overrides: Partial<PaperTrade> = {}): PaperTrade {
  const now = new Date().toISOString();
  return {
    ticketId: 'PAPER-0001',
    label: 'PAPER',
    symbol: 'BTCUSD',
    assetClass: 'Crypto',
    direction: 'LONG',
    status: 'CHIUSO',
    openedAt: now,
    closedAt: now,
    entryPrice: 50000,
    currentPrice: 51000,
    exitPrice: 51000,
    stopLoss: 49500,
    takeProfit: 51500,
    quantity: 0.1,
    notionalEur: 5000,
    riskPct: 1,
    riskEur: 100,
    spreadCostEur: 2,
    slippageCostEur: 1,
    reason: 'Test',
    strategyName: 'Regime Adaptive',
    source: 'Binance',
    approvingAgents: ['Chief', 'Risk Manager', 'Watchdog'],
    outcome: 'TAKE_PROFIT',
    pnlEur: 97,
    pnlPct: 1.94,
    ...overrides,
  };
}

test('evaluateProfitLoungeAccess enforces real verified profit and risk rules', () => {
  const now = Date.now();
  const empty = evaluateProfitLoungeAccess([], DEFAULT_CONFIG, false, now);
  assert.equal(empty.unlocked, false);
  assert.equal(empty.stateLabel, 'BLOCCATO');

  const win = evaluateProfitLoungeAccess([makeTrade({ pnlEur: 120 })], DEFAULT_CONFIG, false, now);
  assert.equal(win.unlocked, true);
  assert.equal(win.stateLabel, 'ACCESSO DISPONIBILE');

  const kill = evaluateProfitLoungeAccess([makeTrade({ pnlEur: 120 })], DEFAULT_CONFIG, true, now);
  assert.equal(kill.unlocked, false);
  assert.equal(kill.stateLabel, 'SOSPESO');

  const badRisk = evaluateProfitLoungeAccess([makeTrade({ pnlEur: 120, stopLoss: 0 })], DEFAULT_CONFIG, false, now);
  assert.equal(badRisk.unlocked, false);
  assert.equal(badRisk.riskViolationsCount, 1);

  const loss = evaluateProfitLoungeAccess([makeTrade({ pnlEur: -50, outcome: 'STOP_LOSS' })], DEFAULT_CONFIG, false, now);
  assert.equal(loss.unlocked, false);
  assert.equal(loss.stateLabel, 'SOSPESO');
});

test('calculateMt5LotSize computes exact risk-adjusted volume and caps risk at 2% and warns', () => {
  const normal = calculateMt5LotSize({
    equity: 10000,
    riskPct: 1,
    slDistancePrice: 0.005, // 50 pips EURUSD
    tickSize: 0.0001,
    tickValue: 10,
    contractSize: 100000,
    commissionPerLot: 7,
  });
  assert.ok(normal.lots > 0.15 && normal.lots <= 0.2);
  assert.equal(normal.warning, null);

  const extreme = calculateMt5LotSize({
    equity: 10000,
    riskPct: 50,
    slDistancePrice: 0.005,
    tickSize: 0.0001,
    tickValue: 10,
    contractSize: 100000,
  });
  assert.ok(extreme.warning && extreme.warning.includes('max 2%'));
});

test('classifyMemoryCategory assigns 6 structured layers cleanly', () => {
  assert.equal(classifyMemoryCategory('Stop loss colpito su BTCUSD'), 'ERROR');
  assert.equal(classifyMemoryCategory('Backtest OOS completato con PF 1.2'), 'STRATEGY');
  assert.equal(classifyMemoryCategory('Studiato paper arXiv microstruttura'), 'SEMANTIC');
  assert.equal(classifyMemoryCategory('Regola checklist MT5 verificata'), 'PROCEDURAL');
  assert.equal(classifyMemoryCategory('Dialogo tra Quant e Risk Manager'), 'SHARED');
});

test('computeExtendedBacktestStats returns Sortino, Recovery, Walk-Forward, and Monte Carlo', () => {
  const stats = computeExtendedBacktestStats([1.2, -0.6, 2.0, -0.5, 1.4, 0.9, -0.4, 1.8], 1.1, 5.9);
  assert.ok(stats.sortinoApprox !== null);
  assert.ok(stats.recoveryFactor !== null && stats.recoveryFactor > 0);
  assert.equal(stats.walkForward.length, 3);
  assert.ok(stats.monteCarlo !== null && stats.monteCarlo.iterations === 200);
});

test('computeAgentEvaluation and 10-point MT5 checklist return structured metrics', () => {
  const agents = createInitialAgents();
  const evalRes = computeAgentEvaluation(agents[0], [], [], [], []);
  assert.equal(evalRes.careerLevel, 'Junior Researcher');

  const checklist = buildMt5VerificationChecklist(
    {
      connected: false,
      statusLabel: 'NON COLLEGATO',
      broker: 'RoboForex MT5 Demo',
      accountMode: 'SCONOSCIUTO',
      realMoneyLocked: true,
      configuredUrlPresent: false,
      lastCheckedAt: null,
      message: 'Non collegato',
      requirements: [],
      accountSummary: null,
      livePositions: [],
    },
    DEFAULT_CONFIG,
    false,
    [],
  );
  assert.equal(checklist.length, 10);
  assert.equal(checklist.filter((item) => item.critical).length, 2);
  assert.ok(checklist.filter((item) => item.critical).every((item) => !item.passed));
  assert.equal(checklist.find((item) => item.label.toLowerCase().includes('feed'))?.passed, false);
});
