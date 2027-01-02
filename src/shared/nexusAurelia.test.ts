import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BALCONY2_LOUNGE_ANGLES, BALCONY_LOUNGE_ANGLES, BALCONY_Y, ESC_BOT_Y,
  ESC_LANDING_CLEAR_RADIUS, HUB_CENTER, NEXUS_FLOORS, NEXUS_GROUND_ONLY,
  NEXUS_ROLES, NVIDIA_MODELS, constrainBalcony, escalatorFrame,
  escalatorHeightAt, escalatorLandingPoint, getWalkableHeight,
  isInEscalatorLandingNoSpawn,
  nexusAssignments, resolveGroundY,
} from './nexusAurelia';

test('30 ruoli Nexus, 4 modelli NVIDIA assegnati a rotazione', () => {
  assert.equal(NEXUS_ROLES.length, 30);
  const a = nexusAssignments(30);
  assert.equal(new Set(a.map((x) => x.role)).size, 30);
  for (const m of NVIDIA_MODELS) assert.ok(a.filter((x) => x.modelId === m.id).length >= 7, m.id);
  assert.ok(a.every((x) => x.model.includes('/')));
});

test('scale mobili salibili: rampa lineare continua da floor a balconata', () => {
  assert.equal(NEXUS_GROUND_ONLY, false);
  assert.deepEqual([...NEXUS_FLOORS], ['piano-terra', 'balconata-1']);
  for (const side of [-1, 1] as const) {
    const f = escalatorFrame(side);
    const dir = { x: Math.sin(f.rotY), z: Math.cos(f.rotY) };
    // Cammina dal pianerottolo basso (lz=15) fino allo sbarco (lz=-1)
    // a sotto-passi da 0,08 m come nel movimento vero: quota continua,
    // mai salti, arrivo esatto a y=6.5.
    let y = 0; let prev = 0;
    for (let lz = 15.6; lz >= -1; lz -= 0.08) {
      const x = f.originX + dir.x * lz, z = f.originZ + dir.z * lz;
      y = getWalkableHeight(x, z, y);
      assert.ok(Math.abs(y - prev) <= 0.06, `salto quota lato ${side} lz=${lz.toFixed(2)} ${prev}->${y}`);
      prev = y;
    }
    assert.equal(y, BALCONY_Y, `sbarco lato ${side}`);
    // E ridiscende fino al floor senza teletrasporti.
    for (let lz = -1; lz <= 15.6; lz += 0.08) {
      const x = f.originX + dir.x * lz, z = f.originZ + dir.z * lz;
      const ny = getWalkableHeight(x, z, y);
      assert.ok(Math.abs(ny - y) <= 0.06, `discesa lato ${side} lz=${lz.toFixed(2)}`);
      y = ny;
    }
    assert.ok(y <= ESC_BOT_Y, `arrivo floor lato ${side}: ${y}`);
  }
  // Altezze rampa: estremi esatti + punto medio lineare.
  assert.equal(escalatorHeightAt(0.9), BALCONY_Y);
  assert.ok(Math.abs(escalatorHeightAt(12.9) - ESC_BOT_Y) < 1e-9);
  assert.ok(Math.abs(escalatorHeightAt(6.9) - (BALCONY_Y + ESC_BOT_Y) / 2) < 1e-9);
});

test('niente teletrasporti: sotto balconata e di lato a meta rampa resta a terra', () => {
  // Sotto la balconata (r=30, retro) da terra: quota 0, non 6.5.
  assert.equal(getWalkableHeight(0, -32, 0), 0);
  // Sulla balconata: quota 6.5.
  assert.equal(getWalkableHeight(0, -32, BALCONY_Y), BALCONY_Y);
  // Centro scena e floor: 0. Alias storico coerente.
  assert.equal(resolveGroundY(0, 10, 0), 0);
  assert.equal(resolveGroundY(-4, 16, 0), 0);
});

test('parapetto balconata: niente attraversamenti, corsia scala libera', () => {
  // Sopra, spinto contro il parapetto interno: fermato a r>=27.35.
  const c = constrainBalcony(0, -2 - 26.0, BALCONY_Y);
  assert.ok(c && Math.hypot(c.x, c.z + 2) >= 27.34, JSON.stringify(c));
  // Sopra, contro la parete esterna: fermato dentro r<=34.95.
  const o = constrainBalcony(0, -2 - 36.5, BALCONY_Y);
  assert.ok(o && Math.hypot(o.x, o.z + 2) <= 34.96, JSON.stringify(o));
  // A terra nessuna costrizione; in corsia scala nessuna costrizione.
  assert.equal(constrainBalcony(0, -28, 0), null);
  const f = escalatorFrame(1);
  assert.equal(constrainBalcony(f.originX, f.originZ, BALCONY_Y), null);
});

test('sbarco scale libero: no-spawn 3 m e isole lounge lontane', () => {
  assert.equal(ESC_LANDING_CLEAR_RADIUS, 3);
  for (const side of [-1, 1] as const) {
    const p = escalatorLandingPoint(side);
    assert.equal(isInEscalatorLandingNoSpawn(p.x, p.z), true);
    assert.equal(isInEscalatorLandingNoSpawn(p.x + 2.99, p.z), true);
    assert.equal(isInEscalatorLandingNoSpawn(p.x + 3.01, p.z), false);
  }
  // Vecchia pianta destra (angolo -0,40, r=31) bloccava lo sbarco: ora
  // quel punto e' dentro la no-spawn zone e non puo' generare arredi.
  assert.equal(
    isInEscalatorLandingNoSpawn(Math.cos(-0.4) * 31, HUB_CENTER.z + Math.sin(-0.4) * 31),
    true,
  );
  for (const a of [...BALCONY_LOUNGE_ANGLES, ...BALCONY2_LOUNGE_ANGLES]) {
    const x = Math.cos(a) * 32;
    const z = HUB_CENTER.z + Math.sin(a) * 32;
    assert.equal(isInEscalatorLandingNoSpawn(x, z), false, `isola lounge ${a}`);
    for (const side of [-1, 1] as const) {
      const p = escalatorLandingPoint(side);
      assert.ok(Math.hypot(x - p.x, z - p.z) > 12, `isola ${a} troppo vicina sbarco ${side}`);
    }
  }
});
