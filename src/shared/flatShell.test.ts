import assert from 'node:assert/strict';
import test from 'node:test';
import { FLAT_SHELL } from './flatShell.js';

test('huge shell is empty, tall, camera inside, glass front only and solid other walls', () => {
  assert.equal(FLAT_SHELL.width, 120);
  assert.equal(FLAT_SHELL.depth, 70);
  assert.equal(FLAT_SHELL.height, 28);
  assert.equal(FLAT_SHELL.rectangular, true);
  assert.equal(FLAT_SHELL.flatFloor, true);
  assert.equal(FLAT_SHELL.closedCeiling, true);
  assert.equal(FLAT_SHELL.cameraInside, true);
  assert.deepEqual(FLAT_SHELL.glassSides, ['front']);
  assert.deepEqual(FLAT_SHELL.solidSides, ['back', 'left', 'right']);
  assert.equal(FLAT_SHELL.contents.length, 0);
});
