import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateATR,
  calculateEMA,
  calculateRSI,
  runOutOfSampleBacktest,
  summarizeTimeframe,
} from './indicators';
import type { Candle } from './types';

function makeSyntheticCandles(count: number, trendPerBar = 0.2): Candle[] {
  const candles: Candle[] = [];
  let price = 100;
  for (let i = 0; i < count; i++) {
    const wave = Math.sin(i / 4) * 1.8;
    const open = price;
    const close = Math.max(10, price + trendPerBar + wave);
    const high = Math.max(open, close) + 1.2;
    const low = Math.min(open, close) - 1.2;
    candles.push({
      time: 1700000000000 + i * 3600000,
      open,
      high,
      low,
      close,
      volume: 1000 + i * 5,
    });
    price = close;
  }
  return candles;
}

test('EMA and RSI compute valid numeric outputs', () => {
  const closes = Array.from({ length: 60 }, (_, i) => 100 + i * 0.5);
  const ema20 = calculateEMA(closes, 20);
  const rsi14 = calculateRSI(closes, 14);
  assert.equal(ema20[18], null);
  assert.ok(ema20[59] !== null && ema20[59] > 100);
  assert.ok(rsi14[59] !== null && rsi14[59] > 90);
});

test('ATR and timeframe summary detect trend cleanly', () => {
  const candles = makeSyntheticCandles(80, 0.6);
  const atr = calculateATR(candles, 14);
  assert.ok(atr[79] !== null && atr[79] > 0);
  const summary = summarizeTimeframe(candles, '1h', 'TestFeed');
  assert.equal(summary.trend, 'RIALZISTA');
  assert.equal(summary.candleCount, 80);
});

test('runOutOfSampleBacktest returns NON PROVATO on small history', () => {
  const candles = makeSyntheticCandles(40, 0.2);
  const result = runOutOfSampleBacktest(candles, {
    symbol: 'TEST',
    timeframe: '1h',
    source: 'SyntheticUnitTest',
    strategyKey: 'ema_cross_trend',
    strategyName: 'EMA Cross',
  });
  assert.equal(result.verdict, 'NON PROVATO');
  assert.equal(result.tradesCount, 0);
});

test('runOutOfSampleBacktest splits 60/40 and includes costs', () => {
  const candles = makeSyntheticCandles(240, 0.05);
  const result = runOutOfSampleBacktest(candles, {
    symbol: 'TEST',
    timeframe: '1h',
    source: 'SyntheticUnitTest',
    strategyKey: 'ema_cross_trend',
    strategyName: 'EMA Cross',
    spreadPct: 0.1,
    slippagePct: 0.05,
    commissionPct: 0.05,
  });
  assert.equal(result.inSampleCount, 144);
  assert.equal(result.outOfSampleCount, 96);
  assert.equal(result.avgSpreadPct, 0.1);
  assert.ok(result.maxDrawdownPct >= 0);
});
