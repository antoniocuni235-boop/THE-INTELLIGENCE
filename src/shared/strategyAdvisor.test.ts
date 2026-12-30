import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPostMortemReview, computeStrategyStats } from './strategyAdvisor';
import type { PaperTrade } from './types';

function makeClosedTrade(overrides: Partial<PaperTrade>): PaperTrade {
  return {
    ticketId: 'PAPER-0001',
    label: 'PAPER',
    symbol: 'BTCUSD',
    assetClass: 'Crypto',
    direction: 'LONG',
    status: 'CHIUSO',
    openedAt: '2026-12-29T10:00:00.000Z',
    closedAt: '2026-12-29T11:00:00.000Z',
    entryPrice: 50000,
    currentPrice: 49500,
    exitPrice: 49500,
    stopLoss: 49500,
    takeProfit: 51000,
    quantity: 0.1,
    notionalEur: 5000,
    riskPct: 1,
    riskEur: 100,
    spreadCostEur: 3,
    slippageCostEur: 2,
    reason: 'Test signal',
    strategyName: 'EMA 12/34 Trend Pullback',
    source: 'Binance',
    approvingAgents: ['Chief', 'Risk Manager', 'Watchdog'],
    outcome: 'STOP_LOSS',
    pnlEur: -55,
    pnlPct: -1.1,
    ...overrides,
  };
}

test('computeStrategyStats counts consecutive losses and suspends losing strategies', () => {
  const t1 = makeClosedTrade({ ticketId: 'PAPER-0001', closedAt: '2026-12-29T11:00:00.000Z', pnlEur: -50 });
  const t2 = makeClosedTrade({ ticketId: 'PAPER-0002', closedAt: '2026-12-29T12:00:00.000Z', pnlEur: -40 });
  const stats = computeStrategyStats([t2, t1], [], 'regime_adaptive_combo');
  const ema = stats.find((s) => s.key === 'ema_cross_trend');
  assert.ok(ema);
  assert.equal(ema.closedTrades, 2);
  assert.equal(ema.consecutiveLosses, 2);
  assert.equal(ema.netPnlEur, -90);
  assert.equal(ema.status, 'SOSPESA_PER_PERDITE');
});

test('buildPostMortemReview automatically rotates away after 2 consecutive losses', () => {
  const t1 = makeClosedTrade({ ticketId: 'PAPER-0001', closedAt: '2026-12-29T11:00:00.000Z', pnlEur: -55 });
  const t2 = makeClosedTrade({ ticketId: 'PAPER-0002', closedAt: '2026-12-29T12:00:00.000Z', pnlEur: -60 });
  const stats = computeStrategyStats([t2, t1], [], 'ema_cross_trend');
  const result = buildPostMortemReview(t2, 'ema_cross_trend', stats);
  assert.equal(result.rotated, true);
  assert.notEqual(result.nextStrategyKey, 'ema_cross_trend');
  assert.ok(result.review.rotatedToStrategy);
  assert.equal(result.review.outcome, 'LOSS');
});

test('buildPostMortemReview keeps strategy after a winning trade', () => {
  const winTrade = makeClosedTrade({
    ticketId: 'PAPER-0003',
    outcome: 'TAKE_PROFIT',
    pnlEur: 120,
    pnlPct: 2.4,
  });
  const stats = computeStrategyStats([winTrade], [], 'ema_cross_trend');
  const result = buildPostMortemReview(winTrade, 'ema_cross_trend', stats);
  assert.equal(result.rotated, false);
  assert.equal(result.nextStrategyKey, 'ema_cross_trend');
  assert.equal(result.review.outcome, 'WIN');
});
