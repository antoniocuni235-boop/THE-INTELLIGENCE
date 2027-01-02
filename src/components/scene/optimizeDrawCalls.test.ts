import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { optimizeDrawCalls } from './optimizeDrawCalls';

test('static merge + dynamic instancing cut draw calls hard', () => {
  const root = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const dark = new THREE.MeshStandardMaterial({ color: 0x111111 });
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  // 30 postazioni statiche x 4 pezzi = 120 mesh -> 2 draw (per materiale)
  for (let i = 0; i < 30; i++) {
    const desk = new THREE.Group();
    desk.position.set(i * 3, 0, 0);
    for (let k = 0; k < 4; k++) {
      const m = new THREE.Mesh(boxGeo, k % 2 ? dark : white);
      m.position.set(k, 0.5, 0);
      desk.add(m);
    }
    root.add(desk);
  }
  // 30 agenti dinamici x 3 parti = 90 mesh -> 2 tipi istanziati
  const skin = new THREE.MeshStandardMaterial({ color: 0xd9a184 });
  const sphGeo = new THREE.SphereGeometry(0.5, 8, 6);
  for (let i = 0; i < 30; i++) {
    const person = new THREE.Group();
    person.userData.dynamic = true;
    person.position.set(i * 3, 1, 2);
    person.add(new THREE.Mesh(sphGeo, skin));
    const arm = new THREE.Mesh(boxGeo, dark);
    arm.position.x = 0.4;
    person.add(arm);
    const arm2 = new THREE.Mesh(boxGeo, dark);
    arm2.position.x = -0.4;
    person.add(arm2);
    root.add(person);
  }
  const opt = optimizeDrawCalls(root);
  assert.equal(opt.stats.staticMerged, 120);
  assert.equal(opt.stats.staticDraws, 2);
  assert.equal(opt.stats.dynamicInstanced, 90);
  assert.equal(opt.stats.dynamicDraws, 2);
  opt.update(); // matrici istanze senza errori
  const instanced = root.children.filter((c) => (c as THREE.InstancedMesh).isInstancedMesh);
  assert.equal(instanced.length, 2);
});
