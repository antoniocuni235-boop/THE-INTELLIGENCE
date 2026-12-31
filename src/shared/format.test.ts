import test from 'node:test';
import assert from 'node:assert/strict';
import { dataAgeLabel, formatTickPrice } from './format';

test('tick formatting by instrument', () => {
  assert.equal(formatTickPrice(1.0854321, 'EURUSD'), '1,08543');
  assert.equal(formatTickPrice(156.1234, 'USDJPY'), '156,123');
  assert.equal(formatTickPrice(97432.1, 'BTCUSD'), '97.432,10');
});

test('stale label after max age', () => {
  const now = Date.parse('2026-12-31T12:10:00Z');
  assert.match(dataAgeLabel('2026-12-31T12:00:00Z', 2, now), /STALE/);
  assert.doesNotMatch(dataAgeLabel('2026-12-31T12:09:30Z', 2, now), /STALE/);
});
