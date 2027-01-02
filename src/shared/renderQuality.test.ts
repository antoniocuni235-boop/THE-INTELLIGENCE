import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qualityProfile, nextQualityTier, pixelRatioForTier, twoBoneIK, footPlantLift, surfaceAt, npcBehavior } from './renderQuality';

test('phone profile: 1 dynamic light, 1K textures, 30 FPS target', () => {
  const p = qualityProfile(true);
  assert.equal(p.dynamicLights, 1);
  assert.equal(p.textureMax, 1024);
  assert.equal(p.targetFps, 30);
  assert.ok(p.pixelRatioCap <= 1);
  const pc = qualityProfile(false);
  assert.equal(pc.textureMax, 2048);
  assert.equal(pc.targetFps, 60);
});
test('adaptive quality steps down under target and back up with headroom', () => {
  assert.equal(nextQualityTier(0, 18, 30), 1);
  assert.equal(nextQualityTier(1, 15, 30), 2);
  assert.equal(nextQualityTier(2, 10, 30), 2);
  assert.equal(nextQualityTier(2, 60, 30), 1);
  assert.equal(nextQualityTier(0, 60, 30), 0);
  assert.equal(pixelRatioForTier(2, 1.35), 0.75);
});
test('foot IK: straight leg near full reach, bent knee when foot is raised', () => {
  const straight = twoBoneIK(0.46, 0.46, 0.9);
  assert.ok(straight.knee < 0.5, `knee ${straight.knee}`);
  const raised = twoBoneIK(0.46, 0.46, 0.62); // foot on a higher step
  assert.ok(raised.knee > 1.0, `knee ${raised.knee}`);
  const clamped = twoBoneIK(0.46, 0.46, 5); // impossible reach never NaN
  assert.ok(Number.isFinite(clamped.hip) && Number.isFinite(clamped.knee));
});
test('foot plant lift clamped to one stair rise', () => {
  assert.equal(footPlantLift(0.175), 0.175);
  assert.equal(footPlantLift(2), 0.19);
  assert.equal(footPlantLift(-2), -0.19);
});
test('surface for footstep sound/decals', () => {
  assert.equal(surfaceAt(0, false), 'marmo');
  assert.equal(surfaceAt(7.2, false), 'legno');
  assert.equal(surfaceAt(3.5, true), 'scale');
});
test('NPC behaviour tree priority: work > talk > read > walk > pause', () => {
  assert.equal(npcBehavior({ taskRunning: true, inDialogue: true, studying: true, patrolSlot: true }), 'lavora-pc');
  assert.equal(npcBehavior({ taskRunning: false, inDialogue: true, studying: true, patrolSlot: true }), 'parla');
  assert.equal(npcBehavior({ taskRunning: false, inDialogue: false, studying: true, patrolSlot: true }), 'legge');
  assert.equal(npcBehavior({ taskRunning: false, inDialogue: false, studying: false, patrolSlot: true }), 'cammina');
  assert.equal(npcBehavior({ taskRunning: false, inDialogue: false, studying: false, patrolSlot: false }), 'pausa');
});
