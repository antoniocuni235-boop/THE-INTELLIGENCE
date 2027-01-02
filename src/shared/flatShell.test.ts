import assert from 'node:assert/strict';
import test from 'node:test';
import { FLAT_SHELL } from './flatShell.js';

test('huge shell tall, owner walks inside, glass front only and solid other walls', () => {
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
  assert.equal(FLAT_SHELL.windowPhotoRemoved, true);
  assert.equal(FLAT_SHELL.seaSkyBackdropContinuous, true);
  assert.equal(FLAT_SHELL.length, 100);
  assert.equal(FLAT_SHELL.seaBackdropAnimated, true);
  assert.equal(FLAT_SHELL.ownerCharacter, true);
  assert.equal(FLAT_SHELL.ownerWalkAnywhere, true);
  assert.equal(FLAT_SHELL.ownerJoystickMobile, true);
  assert.equal(FLAT_SHELL.ownerCameraFollowBehind, true);
  assert.equal(FLAT_SHELL.ownerRunShift, true);
  assert.equal(FLAT_SHELL.ownerCollisionsWallsGlass, true);
  assert.equal(FLAT_SHELL.photoScene, true);
  assert.equal(FLAT_SHELL.photoSceneMobileLod, true);
  assert.ok(FLAT_SHELL.photoSceneContents.includes('earth-globe-center'));
  assert.ok(FLAT_SHELL.photoSceneContents.includes('global-trading-hub-photo')); // foto Hub padrone 2027-01-02
  assert.ok(FLAT_SHELL.photoSceneContents.includes('two-escalators'));
  assert.ok(FLAT_SHELL.photoSceneContents.includes('trading-wall-live-data'));
  assert.ok(FLAT_SHELL.photoSceneContents.includes('curved-desks-pc-30-agents-seated'));
  assert.deepEqual(FLAT_SHELL.contents, ['owner-character', 'photo-scene-30-agents']);
});
