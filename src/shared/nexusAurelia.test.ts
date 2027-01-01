import assert from 'node:assert/strict';
import test from 'node:test';
import { NEXUS_ROLES, NVIDIA_MODELS, STAIR_FLIGHTS, STEP_RISE, STEP_TREAD, nexusAssignments, resolveGroundY, walkableHeightsAt } from './nexusAurelia';

test('30 ruoli Nexus, 9 provider configurati assegnati a rotazione', () => {
  assert.equal(NEXUS_ROLES.length, 30);
  const a = nexusAssignments(30);
  assert.equal(new Set(a.map((x) => x.role)).size, 30);
  for (const m of NVIDIA_MODELS) assert.ok(a.filter((x) => x.modelId === m.id).length >= 3, m.id);
  assert.ok(a.every((x) => x.model.length > 2));
});

test('scale: alzata/pedata reali, salita continua gradino per gradino fino ai balconi', () => {
  assert.ok(STEP_RISE <= 0.18 && STEP_TREAD >= 0.28);
  assert.ok(Math.abs(2 * STEP_RISE + STEP_TREAD - 0.65) < 0.01);
  for (const f of STAIR_FLIGHTS) {
    assert.equal(f.steps, Math.round(Math.abs(f.yEnd - f.yStart) / STEP_RISE), f.id);
    let y = f.yStart; let prev = y;
    for (let i = 0; i <= 60; i++) {
      const z = f.zStart + (f.zEnd - f.zStart) * (i / 60);
      y = resolveGroundY(f.x, z, y);
      assert.ok(y >= prev - 0.001, `${f.id} non scende salendo: ${prev} -> ${y}`);
      assert.ok(y - prev <= STEP_RISE + 0.001, `${f.id} salto ${prev} -> ${y}`);
      prev = y;
    }
    assert.ok(Math.abs(y - f.yEnd) < 0.01, `${f.id} arriva ${y} atteso ${f.yEnd}`);
  }
});

test('sotto il balcone resta a terra, sul balcone cammina sul piano', () => {
  assert.equal(resolveGroundY(-40, 20, 0), 0);
  assert.ok(walkableHeightsAt(-40, 20).some((h) => h > 7));
  assert.equal(resolveGroundY(-40, 20, 7.35), 7.35);
  // arrivo scala sinistra L1: dal pianerottolo si entra sul piano balcone
  assert.equal(resolveGroundY(-30, 12, 7.35), 7.35);
});
