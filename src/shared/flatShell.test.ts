import assert from 'node:assert/strict';
import test from 'node:test';
import { FLAT_SHELL } from './flatShell.js';

test('flat shell is empty rectangular closed glass structure', () => {
  assert.equal(FLAT_SHELL.rectangular, true);
  assert.equal(FLAT_SHELL.flatFloor, true);
  assert.equal(FLAT_SHELL.closedCeiling, true);
  assert.deepEqual(FLAT_SHELL.glassSides, ['north', 'south', 'east', 'west']);
  assert.equal(FLAT_SHELL.contents.length, 0);
  assert.ok(FLAT_SHELL.width > FLAT_SHELL.depth);
});
