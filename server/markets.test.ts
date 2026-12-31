import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCoinbaseCandles, parseCoinbaseStats, parseKrakenOhlc, parseKrakenTicker } from './markets.js';

test('Coinbase parser: candles newest-first -> chronological, stats change', () => {
  const candles = parseCoinbaseCandles([[7200, 9, 12, 10, 11, 5], [3600, 8, 11, 9, 10, 4], ['x', 0, 0, 0, 0, 0]]);
  assert.equal(candles.length, 2);
  assert.deepEqual(candles[0], { time: 3600000, open: 9, high: 11, low: 8, close: 10, volume: 4 });
  const q = parseCoinbaseStats({ open: '100', high: '120', low: '90', last: '110' });
  assert.equal(q?.price, 110); assert.equal(q?.change24hPct, 10); assert.equal(q?.high24h, 120);
  assert.equal(parseCoinbaseStats({ last: '0' }), null);
});

test('Kraken parser: OHLC + ticker 24h high/low', () => {
  const candles = parseKrakenOhlc({ result: { XXBTZUSD: [[3600, '9', '11', '8', '10', '9.5', '4', 7]], last: 3600 } });
  assert.deepEqual(candles[0], { time: 3600000, open: 9, high: 11, low: 8, close: 10, volume: 4 });
  const q = parseKrakenTicker({ result: { XXBTZUSD: { c: ['110', '0.1'], o: '100', h: ['115', '120'], l: ['95', '90'] } } });
  assert.equal(q?.price, 110); assert.equal(q?.change24hPct, 10); assert.equal(q?.high24h, 120); assert.equal(q?.low24h, 90);
  assert.deepEqual(parseKrakenOhlc({ result: {} }), []);
});
