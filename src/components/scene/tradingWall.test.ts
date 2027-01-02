import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WALL_CLOCKS, WALL_TEXTURE, zonedTime } from './tradingWall';

test('maxischermo: texture 3072x768 anisotropy clamp 4, update controllato', () => {
  assert.equal(WALL_TEXTURE.width, 3072);
  assert.equal(WALL_TEXTURE.height, 768);
  assert.ok(WALL_TEXTURE.anisotropy <= 4);
  assert.equal(WALL_TEXTURE.clockMsNear, 100);
  assert.equal(WALL_TEXTURE.clockMsFar, 250);
});

test('5 orologi veri con fusi diversi e secondi fluidi', () => {
  assert.deepEqual(WALL_CLOCKS.map(([label]) => label), ['NEW YORK', 'LONDRA', 'ATENE', 'TOKYO', 'SYDNEY']);
  const instant = new Date('2027-01-02T12:00:00.500Z');
  assert.deepEqual(zonedTime('Europe/Athens', instant), { h: 14, m: 0, s: 0.5 });
  assert.equal(zonedTime('America/New_York', instant).h, 7);
  assert.equal(zonedTime('Asia/Tokyo', instant).h, 21);
  assert.equal(zonedTime('Europe/London', instant).s, 0.5);
});
