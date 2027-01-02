import test from 'node:test';
import assert from 'node:assert/strict';
import { TEST_ROOM, PRIVATE_SUITE, testRoomBudget, frameStats, fpsVerdict, testRoomGroundY } from './testRoom';

test('test room starts small: one window, puddle, lamp light, three steps', () => {
  assert.equal(TEST_ROOM.dynamicLights, 1);
  assert.equal(TEST_ROOM.reflectionProbes, 1);
  assert.equal(TEST_ROOM.steps.count, 3);
  assert.ok(TEST_ROOM.widthM <= 8 && TEST_ROOM.depthM <= 6);
});

test('asset budget: phone ships 1K textures, PC 2K, one dynamic light', () => {
  assert.equal(testRoomBudget(true).textureMaxPx, 1024);
  assert.equal(testRoomBudget(false).textureMaxPx, 2048);
  assert.equal(testRoomBudget(true).dynamicLights, 1);
  assert.ok(testRoomBudget(true).maxTriangles < testRoomBudget(false).maxTriangles);
});

test('FPS stats expose stutter through p95 and 1% low', () => {
  const smooth = frameStats(Array.from({ length: 300 }, () => 16.6));
  assert.ok(Math.abs(smooth.avgFps - 60.2) < 0.2);
  assert.equal(fpsVerdict(smooth, 60), 'PASS');
  const stutter = frameStats([...Array.from({ length: 297 }, () => 16.7), 120, 140, 160]);
  assert.ok(stutter.onePercentLowFps < 10);
  assert.equal(fpsVerdict(stutter, 60), 'FAIL');
  assert.equal(fpsVerdict(frameStats([16.7]), 30), 'NO-DATA');
});

test('three steps have real rise/tread ground heights for Foot IK', () => {
  assert.equal(testRoomGroundY(0, 0), 0);
  assert.equal(testRoomGroundY(2.7, -1.2), 0.175);
  assert.equal(testRoomGroundY(2.7, -1.55), 0.35);
  assert.ok(Math.abs(testRoomGroundY(2.7, -1.9) - 0.525) < 1e-9);
  assert.ok(Math.abs(testRoomGroundY(2.7, -2.6) - 0.525) < 1e-9);
});

test('private suite: seated camera stays behind monitors, budget mobile capped', () => {
  assert.ok(PRIVATE_SUITE.seatedCamera.z - PRIVATE_SUITE.monitorZ >= 0.9);
  assert.ok(PRIVATE_SUITE.seatedCamera.y > PRIVATE_SUITE.deskTopY + 0.35);
  assert.ok(Math.abs(PRIVATE_SUITE.chair.x - PRIVATE_SUITE.seatedCamera.x) < 0.05);
  assert.ok(testRoomBudget(true).maxDrawCalls <= 150);
  assert.ok(testRoomBudget(true).maxTriangles <= 60_000);
});
