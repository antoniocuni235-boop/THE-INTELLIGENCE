import assert from 'node:assert/strict';
import test from 'node:test';
import { NEXUS_FLOORS, NEXUS_GROUND_ONLY, NEXUS_ROLES, NVIDIA_MODELS, nexusAssignments, resolveGroundY } from './nexusAurelia';

test('30 ruoli Nexus, 4 modelli NVIDIA assegnati a rotazione', () => {
  assert.equal(NEXUS_ROLES.length, 30);
  const a = nexusAssignments(30);
  assert.equal(new Set(a.map((x) => x.role)).size, 30);
  for (const m of NVIDIA_MODELS) assert.ok(a.filter((x) => x.modelId === m.id).length >= 7, m.id);
  assert.ok(a.every((x) => x.model.includes('/')));
});

test('solo piano terra: niente scale, niente posto di sopra, quota sempre 0', () => {
  assert.equal(NEXUS_GROUND_ONLY, true);
  assert.deepEqual([...NEXUS_FLOORS], ['piano-terra']);
  for (let x = -44; x <= 44; x += 4) {
    for (let z = -49; z <= 49; z += 4) {
      assert.equal(resolveGroundY(x, z, 0), 0, `${x},${z}`);
      assert.equal(resolveGroundY(x, z, 21.35), 0, `ex-livello ${x},${z}`);
    }
  }
});
