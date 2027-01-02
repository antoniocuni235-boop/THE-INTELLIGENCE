import * as THREE from 'three';
import { HUB_CENTER, MAT } from './common';

// Rifiniture globo olografico centrale (il globo Terra vive in
// desksAndAgents/photoScene): anelli orbitali inclinati + alone controllato.
export function buildHoloGlobe(): { group: THREE.Group; update: (t: number) => void } {
  const g = new THREE.Group(); g.name = 'holo-globe-orbits'; g.userData.dynamic = true;
  g.position.set(HUB_CENTER.x, 3.6, HUB_CENTER.z);
  const mkOrbit = (r: number, color: number, opacity: number, rx: number, rz: number) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.028, 6, 96),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    ring.rotation.set(rx, 0, rz); g.add(ring); return ring;
  };
  const o1 = mkOrbit(3.15, 0x6fd3ff, 0.65, Math.PI / 2.6, 0.35);
  const o2 = mkOrbit(3.45, 0x9fe8ff, 0.4, Math.PI / 1.85, -0.5);
  const o3 = mkOrbit(2.95, 0xf3d27a, 0.5, Math.PI / 2.15, 0.9);
  // Nodi luminosi sugli anelli (satelliti dati).
  const nodes: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const n = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), MAT.cyanGlow);
    g.add(n); nodes.push(n);
  }
  return {
    group: g,
    update: (t) => {
      o1.rotation.z = 0.35 + t * 0.14; o2.rotation.z = -0.5 - t * 0.1; o3.rotation.z = 0.9 + t * 0.07;
      g.position.y = 3.6 + Math.sin(t * 0.8) * 0.12; // stesso galleggiamento del globo
      nodes.forEach((n, i) => {
        const a = t * (0.35 + i * 0.05) + i * 1.05;
        const r = 3.15 + (i % 3) * 0.28;
        n.position.set(Math.cos(a) * r, Math.sin(a * 1.3) * 0.85, Math.sin(a) * r * 0.55);
      });
    },
  };
}
