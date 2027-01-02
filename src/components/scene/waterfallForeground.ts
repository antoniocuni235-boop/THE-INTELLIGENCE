import * as THREE from 'three';
import { HUB_CENTER, MAT, canvasTex } from './common';

// Fascia rocce + cascata in primo piano (basso foto): rocce istanziate,
// piano acqua UV-scroll leggero, schiuma alla base. Niente fiume 3D pesante.
export function buildWaterfallForeground(mobile: boolean): {
  group: THREE.Group;
  colliders: Array<{ x: number; z: number; r: number }>;
  update: (t: number) => void;
} {
  const g = new THREE.Group(); g.name = 'waterfall-foreground';
  const zBase = HUB_CENTER.z + 37;
  // Rocce arco in primo piano.
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const n = mobile ? 26 : 40;
  const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, n);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const x = -26 + t * 52;
    const dip = Math.exp(-Math.pow((t - 0.5) * 3.2, 2)); // varco centrale cascata
    const s = 1.6 + ((i * 37) % 10) / 4 - dip * 1.1;
    dummy.position.set(x, s * 0.32, zBase + Math.sin(t * Math.PI) * -2.5 + ((i * 53) % 7) / 3);
    dummy.rotation.set(i * 0.7, i * 1.3, i * 0.4);
    dummy.scale.set(s * 1.25, s * 0.8, s);
    dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix);
  }
  rocks.castShadow = true; rocks.receiveShadow = true; g.add(rocks);
  // Palme ai lati primo piano.
  for (const sx of [-1, 1]) {
    const palm = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 4.6, 8),
      new THREE.MeshStandardMaterial({ color: 0x7a5c40, roughness: 0.9 }));
    trunk.position.y = 2.3; trunk.rotation.z = sx * 0.12; trunk.castShadow = true; palm.add(trunk);
    for (let i = 0; i < 7; i++) {
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.32, 3.1, 5), MAT.leaf);
      const a = (i / 7) * Math.PI * 2;
      frond.position.set(Math.cos(a) * 1.25, 4.85, Math.sin(a) * 1.25);
      frond.rotation.set(Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15);
      frond.castShadow = true; palm.add(frond);
    }
    palm.position.set(sx * 21, 0, zBase - 2);
    g.add(palm);
  }
  // Cascata centrale: piano inclinato UV scroll.
  const fallsTex = canvasTex(128, 256, (x) => {
    x.clearRect(0, 0, 128, 256);
    for (let i = 0; i < 80; i++) {
      x.strokeStyle = `rgba(215,242,255,${0.3 + (i % 5) * 0.13})`; x.lineWidth = 1 + (i % 3);
      const px = (i * 37) % 128;
      x.beginPath(); x.moveTo(px, (i * 53) % 70); x.lineTo(px + 3, 160 + (i * 29) % 96); x.stroke();
    }
  });
  fallsTex.wrapS = fallsTex.wrapT = THREE.RepeatWrapping; fallsTex.repeat.set(2, 1.4);
  const falls = new THREE.Mesh(
    new THREE.PlaneGeometry(7.5, 3.4),
    new THREE.MeshBasicMaterial({ map: fallsTex, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }),
  );
  falls.position.set(0, 1.55, zBase - 1.6); falls.rotation.x = 0.28; g.add(falls);
  // Laghetto/schiuma alla base.
  const foamTex = canvasTex(256, 128, (x) => {
    const grad = x.createRadialGradient(128, 64, 8, 128, 64, 120);
    grad.addColorStop(0, 'rgba(190,235,250,.95)'); grad.addColorStop(0.55, 'rgba(70,170,210,.75)');
    grad.addColorStop(1, 'rgba(70,170,210,0)');
    x.fillStyle = grad; x.fillRect(0, 0, 256, 128);
    x.fillStyle = 'rgba(255,255,255,.8)';
    for (let i = 0; i < 60; i++) { x.beginPath(); x.arc((i * 47) % 256, 34 + (i * 29) % 60, 2 + (i % 4), 0, 7); x.fill(); }
  });
  const pond = new THREE.Mesh(new THREE.PlaneGeometry(15, 6),
    new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, depthWrite: false }));
  pond.rotation.x = -Math.PI / 2; pond.position.set(0, 0.19, zBase - 4.2); g.add(pond);

  const colliders = [];
  for (let x = -24; x <= 24; x += 6) colliders.push({ x, z: zBase - 1, r: 3.2 });
  return {
    group: g, colliders,
    update: (t) => { fallsTex.offset.y = -(t * 0.55) % 1; },
  };
}
