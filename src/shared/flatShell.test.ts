import assert from 'node:assert/strict';
import test from 'node:test';
import { FLAT_SHELL } from './flatShell.js';

test('huge shell is empty, tall, camera inside, glass front only and solid other walls', () => {
  assert.equal(FLAT_SHELL.width, 90);
  assert.equal(FLAT_SHELL.depth, 100);
  assert.equal(FLAT_SHELL.height, 36);
  assert.equal(FLAT_SHELL.rectangular, true);
  assert.equal(FLAT_SHELL.flatFloor, true);
  assert.equal(FLAT_SHELL.closedCeiling, true);
  assert.equal(FLAT_SHELL.cameraInside, true);
  assert.equal(FLAT_SHELL.cameraLook360, true);
  assert.equal(FLAT_SHELL.backWallComplete, true);
  assert.equal(FLAT_SHELL.backWallWidth, FLAT_SHELL.width);
  assert.equal(FLAT_SHELL.backWallHeight, FLAT_SHELL.height);
  assert.deepEqual(FLAT_SHELL.glassSides, ['front']);
  assert.deepEqual(FLAT_SHELL.solidSides, ['back', 'left', 'right']);
  assert.equal(FLAT_SHELL.windowPhotoOriginal, true);
  assert.equal(FLAT_SHELL.windowPhotoAnimated, true);
  assert.equal(FLAT_SHELL.length, 100);
  assert.equal(FLAT_SHELL.windowPhotoCoversGlass, true);
  assert.equal(FLAT_SHELL.windowPhotoWholeContain, true);
  assert.equal(FLAT_SHELL.windowPhotoEdgeBlurExtension, true);
  assert.equal(FLAT_SHELL.windowPhotoNoStretch, true);
  assert.ok(Math.abs(FLAT_SHELL.windowPhotoWidthMeters - 36 * 736 / 1313) < 0.05);
  assert.equal(FLAT_SHELL.contents.length, 0);
});
