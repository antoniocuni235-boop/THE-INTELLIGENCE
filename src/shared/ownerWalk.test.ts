import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CITY_FEATURES, OWNER_BOUNDS, clampOwnerPosition, ownerMoveVector, stepOwner } from './ownerWalk';

test('WASD/arrows vector: forward is -z, diagonal normalised', () => {
  assert.deepEqual(ownerMoveVector({ forward: true }), { x: 0, z: -1 });
  const d = ownerMoveVector({ forward: true, right: true });
  assert.ok(Math.abs(Math.hypot(d.x, d.z) - 1) < 1e-9 && d.x > 0 && d.z < 0);
});
test('joystick deadzone + clamp magnitude', () => {
  assert.deepEqual(ownerMoveVector({}, { x: 0.03, z: 0.02 }), { x: 0, z: 0 });
  const v = ownerMoveVector({}, { x: 2, z: 0 }); assert.equal(v.x, 1);
});
test('owner stays in hall bounds and out of globe/pool obstacles', () => {
  const c = clampOwnerPosition({ x: 999, z: -999 });
  assert.equal(c.x, OWNER_BOUNDS.maxX); assert.equal(c.z, OWNER_BOUNDS.minZ);
  const g = clampOwnerPosition({ x: 4.5, z: 7.5 });
  assert.ok(Math.hypot(g.x - 4.5, g.z - 7.5) >= 3.09);
});
test('step moves, reports heading, run faster than walk', () => {
  const walk = stepOwner({ x: 0, z: 13 }, { forward: true }, { x: 0, z: 0 }, 1);
  const run = stepOwner({ x: 0, z: 13 }, { forward: true, run: true }, { x: 0, z: 0 }, 1);
  assert.ok(walk.moving && walk.pos.z < 13 && run.pos.z < walk.pos.z);
  assert.ok(Math.abs((walk.heading ?? 0) - Math.PI) < 1e-9);
  assert.equal(stepOwner({ x: 0, z: 13 }, {}, { x: 0, z: 0 }, 1).moving, false);
});
test('city feature list covers photo elements', () => {
  for (const f of ['cupola-vetro','oceano-spiaggia','cascate','stagni-koi','balconi-curvi','scale-mobili','pod-vetro','piscina-lounge','globo-terra','insegna-centramind']) {
    assert.ok((CITY_FEATURES as readonly string[]).includes(f), f);
  }
});
