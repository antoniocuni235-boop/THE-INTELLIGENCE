import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONFIG,
  calculatePerformanceStats,
  checkLossCooldown,
  computePaperTradePnl,
  evaluateTradeProposal,
  sanitizeConfig,
} from './riskEngine';
import type { PaperTrade, TradeProposal } from './types';

function makeProposal(overrides: Partial<TradeProposal> = {}): TradeProposal {
  const nowIso = new Date('2026-12-29T10:00:00Z').toISOString();
  return {
    symbol: 'BTCUSD',
    direction: 'LONG',
    entryPrice: 100000,
    stopLoss: 98000,
    takeProfit: 104000,
    reason: 'Trend rialzista confermato su 1h e 4h',
    strategyName: 'Trend Pullback ATR',
    timeframe: '1h',
    source: 'Binance Public API',
    marketStatus: 'APERTO',
    dataTimestamp: nowIso,
    spreadPct: 0.08,
    highRiskNewsActive: false,
    proposingAgentId: 'tech_analyst',
    ...overrides,
  };
}

function makePaperTrade(overrides: Partial<PaperTrade> = {}): PaperTrade {
  return {
    ticketId: 'PAPER-0001',
    label: 'PAPER',
    symbol: 'ETHUSD',
    assetClass: 'Crypto',
    direction: 'LONG',
    status: 'APERTO',
    openedAt: '2026-12-29T09:00:00Z',
    closedAt: null,
    entryPrice: 3000,
    currentPrice: 3000,
    exitPrice: null,
    stopLoss: 2900,
    takeProfit: 3200,
    quantity: 1,
    notionalEur: 3000,
    riskPct: 1,
    riskEur: 100,
    spreadCostEur: 2.4,
    slippageCostEur: 1.2,
    reason: 'Test',
    strategyName: 'Test',
    source: 'Binance',
    approvingAgents: ['Chief', 'Risk Manager', 'Watchdog'],
    outcome: 'APERTO',
    pnlEur: 0,
    pnlPct: 0,
    ...overrides,
  };
}

test('sanitizeConfig hard-caps risk at 2% and locks real money', () => {
  const cfg = sanitizeConfig(
    {
      maxRiskPerTradePct: 15,
      maxDailyStopPct: 25,
      realMoneyLocked: false as unknown as true,
    },
    DEFAULT_CONFIG,
  );
  assert.equal(cfg.maxRiskPerTradePct, 2);
  assert.equal(cfg.maxDailyStopPct, 6);
  assert.equal(cfg.realMoneyLocked, true);
});

test('approves a valid proposal with tri-approval', () => {
  const nowMs = Date.parse('2026-12-29T10:02:00Z');
  const res = evaluateTradeProposal(makeProposal(), [], [], DEFAULT_CONFIG, { nowMs });
  assert.equal(res.approved, true);
  assert.equal(res.votes.length, 3);
  assert.equal(res.votes.every((v) => v.approved), true);
  assert.equal(res.rewardToRisk, 2);
  assert.equal(res.riskEur, 100);
});

test('blocks stale market data and closed markets', () => {
  const nowMs = Date.parse('2026-12-29T10:30:00Z');
  const stale = evaluateTradeProposal(makeProposal(), [], [], DEFAULT_CONFIG, { nowMs });
  assert.equal(stale.approved, false);
  assert.equal(stale.votes.find((v) => v.role === 'Watchdog')?.approved, false);

  const closed = evaluateTradeProposal(
    makeProposal({ marketStatus: 'CHIUSO' }),
    [],
    [],
    DEFAULT_CONFIG,
    { nowMs: Date.parse('2026-12-29T10:01:00Z') },
  );
  assert.equal(closed.approved, false);
});

test('blocks duplicate symbol, martingale, and bad stop loss', () => {
  const nowMs = Date.parse('2026-12-29T10:01:00Z');
  const dup = evaluateTradeProposal(
    makeProposal({ symbol: 'ETHUSD' }),
    [makePaperTrade({ symbol: 'ETHUSD' })],
    [],
    DEFAULT_CONFIG,
    { nowMs },
  );
  assert.equal(dup.approved, false);

  const mart = evaluateTradeProposal(
    makeProposal({ strategyName: 'Martingala BTC' }),
    [],
    [],
    DEFAULT_CONFIG,
    { nowMs },
  );
  assert.equal(mart.approved, false);

  const badSl = evaluateTradeProposal(
    makeProposal({ stopLoss: 101000 }),
    [],
    [],
    DEFAULT_CONFIG,
    { nowMs },
  );
  assert.equal(badSl.approved, false);
});

test('blocks when daily stop -6% is reached or governance agent is inactive', () => {
  const nowMs = Date.parse('2026-12-29T10:01:00Z');
  const bigLoss = makePaperTrade({
    status: 'CHIUSO',
    closedAt: '2026-12-29T09:30:00Z',
    pnlEur: -620,
  });
  const resStop = evaluateTradeProposal(makeProposal(), [], [bigLoss], DEFAULT_CONFIG, { nowMs });
  assert.equal(resStop.approved, false);

  const resWatchdogOff = evaluateTradeProposal(makeProposal(), [], [], DEFAULT_CONFIG, {
    nowMs,
    watchdogActive: false,
  });
  assert.equal(resWatchdogOff.approved, false);
});

test('triggers cooldown after 2 consecutive losses', () => {
  const nowMs = Date.parse('2026-12-29T10:00:00Z');
  const trades = [
    makePaperTrade({ ticketId: 'PAPER-0001', status: 'CHIUSO', closedAt: '2026-12-29T09:40:00Z', pnlEur: -50 }),
    makePaperTrade({ ticketId: 'PAPER-0002', status: 'CHIUSO', closedAt: '2026-12-29T09:10:00Z', pnlEur: -40 }),
  ];
  const cd = checkLossCooldown(trades, DEFAULT_CONFIG, nowMs);
  assert.equal(cd.active, true);
  assert.equal(cd.consecutiveLosses, 2);
  assert.ok(cd.remainingMinutes > 0);
});

test('computePaperTradePnl deducts spread and slippage costs', () => {
  const t = makePaperTrade({ entryPrice: 100, quantity: 10, notionalEur: 1000, spreadCostEur: 2, slippageCostEur: 1 });
  const pnl = computePaperTradePnl(t, 105);
  assert.equal(pnl.pnlEur, 47);
});

test('calculatePerformanceStats returns NON PROVATO with fewer than 20 closed trades', () => {
  const stats = calculatePerformanceStats(
    [makePaperTrade({ status: 'CHIUSO', closedAt: '2026-12-29T09:30:00Z', pnlEur: 120 })],
    10000,
  );
  assert.equal(stats.verdict, 'NON PROVATO');
  assert.equal(stats.totalClosedTrades, 1);
  assert.equal(stats.winRatePct, 100);
});

test('performance PnL: realized gross + unrealized gross - costs = total net', () => {
  const stats = calculatePerformanceStats([
    makePaperTrade({ status: 'CHIUSO', closedAt: '2026-12-29T10:00:00Z', pnlEur: 97, spreadCostEur: 2, slippageCostEur: 1 }),
    makePaperTrade({ ticketId: 'PAPER-0002', status: 'APERTO', pnlEur: -11, spreadCostEur: 0.7, slippageCostEur: 0.3 }),
  ], DEFAULT_CONFIG.paperCapitalEur);
  assert.equal(stats.realizedGrossPnlEur, 100);
  assert.equal(stats.unrealizedGrossPnlEur, -10);
  assert.equal(stats.totalCostsEur, 4);
  assert.equal(stats.totalNetPnlEur, 86);
});
