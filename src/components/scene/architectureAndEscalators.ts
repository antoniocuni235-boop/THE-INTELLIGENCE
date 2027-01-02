import * as THREE from 'three';
import { HUB_CENTER, MAT, box, cyl, cylSegment, ringSlab, signPlane } from './common';

// Due livelli curvi con balconate (retro, verso maxischermo), targhe
// leggibili, porte, divani/piante sui balconi e 2 scale mobili laterali
// simmetriche. Padrone cammina piano terra: scale mobili con collisione.
export interface ArchRefs {
  group: THREE.Group;
  colliders: Array<{ x: number; z: number; r: number; y?: number }>;
  counts: { balconies: number; escalators: number };
}

const BACK_A0 = -Math.PI + 0.32, BACK_A1 = -0.32; // arco retro (sin<0 => -Z)

function balconyLevel(y: number, signs: Array<[string, number]>, mobile: boolean): THREE.Group {
  const g = new THREE.Group();
  const slab = ringSlab(MAT.white, 26.5, 35.5, y, 0.55, BACK_A0, BACK_A1, mobile ? 40 : 60);
  g.add(slab);
  const woodTop = ringSlab(MAT.woodDark, 26.6, 35.4, y + 0.03, 0.05, BACK_A0, BACK_A1, mobile ? 40 : 60);
  g.add(woodTop);
  // Fascia bianca curva + profilo oro sotto.
  g.add(cylSegment(MAT.white, 26.5, 0.9, y - 0.45, BACK_A0, BACK_A1));
  const trim = cylSegment(MAT.gold, 26.52, 0.12, y - 0.92, BACK_A0, BACK_A1);
  g.add(trim);
  // Parapetto vetro + corrimano metallo.
  const rail = cylSegment(MAT.glassRail, 26.9, 1.05, y + 0.55, BACK_A0, BACK_A1);
  g.add(rail);
  const hand = cylSegment(MAT.steel, 26.9, 0.09, y + 1.1, BACK_A0, BACK_A1);
  g.add(hand);
  // Colonne portanti istanziate.
  const colGeo = new THREE.CylinderGeometry(0.32, 0.36, y, 10);
  const nCol = mobile ? 9 : 13;
  const cols = new THREE.InstancedMesh(colGeo, MAT.white, nCol);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < nCol; i++) {
    const a = BACK_A0 + (BACK_A1 - BACK_A0) * (i / (nCol - 1));
    dummy.position.set(Math.cos(a) * 27.4, y / 2, Math.sin(a) * 27.4);
    dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); cols.setMatrixAt(i, dummy.matrix);
  }
  cols.castShadow = true; g.add(cols);
  // Parete curva dietro il balcone con porte e vetrate uffici.
  const wall = cylSegment(new THREE.MeshStandardMaterial({ color: 0xf3ede0, roughness: 0.7, side: THREE.DoubleSide }), 35.5, 5.2, y + 2.6, BACK_A0, BACK_A1);
  g.add(wall);
  for (let i = 0; i < 7; i++) {
    const a = BACK_A0 + 0.35 + i * ((BACK_A1 - BACK_A0 - 0.7) / 6);
    const px = Math.cos(a) * 35.2, pz = Math.sin(a) * 35.2;
    const ry = Math.atan2(-px, -pz);
    if (i % 2 === 0) {
      g.add(box(MAT.woodDark, 1.15, 2.5, 0.12, px, y + 1.25, pz, ry)); // porta legno
    } else {
      const win = box(MAT.glassRail, 2.6, 2.7, 0.1, px, y + 1.55, pz, ry); // vetrata ufficio
      g.add(win);
      g.add(box(MAT.darkMetal, 2.7, 0.1, 0.14, px, y + 2.92, pz, ry));
    }
  }
  // Targhe leggibili sulla fascia (testo nitido, non crop impastato).
  for (const [text, a] of signs) {
    const sign = signPlane(text, 5.4);
    sign.position.set(Math.cos(a) * 26.35, y - 0.45, Math.sin(a) * 26.35);
    sign.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
    g.add(sign);
  }
  // Divani + piante sul balcone (foto: lounge sopra).
  for (const a of [-2.55, -1.85, -1.3, -0.62]) {
    const px = Math.cos(a) * 32.5, pz = Math.sin(a) * 32.5, ry = Math.atan2(-px, -pz);
    const sofa = new THREE.Group();
    sofa.add(box(MAT.sofa, 2.6, 0.5, 1.0, 0, 0.35, 0));
    sofa.add(box(MAT.sofa, 2.6, 0.75, 0.28, 0, 0.75, 0.42));
    sofa.add(box(MAT.sofa, 0.3, 0.62, 1.0, -1.3, 0.55, 0));
    sofa.add(box(MAT.sofa, 0.3, 0.62, 1.0, 1.3, 0.55, 0));
    sofa.position.set(px, y + 0.05, pz); sofa.rotation.y = ry; g.add(sofa);
    const plant = new THREE.Group();
    plant.add(cyl(MAT.whiteMatte, 0.32, 0.55, 0, 0.28, 0, 12));
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), MAT.leaf);
    leaf.position.y = 1.05; leaf.scale.y = 1.25; leaf.castShadow = true; plant.add(leaf);
    plant.position.set(Math.cos(a + 0.22) * 31, y + 0.05, Math.sin(a + 0.22) * 31);
    g.add(plant);
  }
  return g;
}

function escalator(side: 1 | -1, mobile: boolean): { group: THREE.Group; colliders: ArchRefs['colliders'] } {
  // Da terra (z=-4) sale al balcone 1 (y=6.5, z=-19), ai lati x=±27.
  const g = new THREE.Group();
  const x = side * 27, z0 = -3, z1 = -19, y1 = 6.5;
  const len = Math.hypot(z1 - z0, y1);
  const ang = Math.atan2(y1, z0 - z1); // inclinazione
  const midZ = (z0 + z1) / 2, midY = y1 / 2;
  const body = box(MAT.white, 2.6, 0.7, len, x, midY - 0.35, midZ);
  body.rotation.x = -ang; g.add(body);
  // Gradini istanziati lungo la rampa.
  const steps = mobile ? 16 : 24;
  const stepMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.9, 0.16, 0.62), MAT.darkMetal, steps);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    dummy.position.set(x, 0.25 + t * y1, z0 + t * (z1 - z0));
    dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); stepMesh.setMatrixAt(i, dummy.matrix);
  }
  g.add(stepMesh);
  // Fianchi vetro + corrimano.
  for (const s of [-1, 1]) {
    const sideGlass = box(MAT.glassRail, 0.08, 1.0, len, x + s * 1.25, midY + 0.55, midZ);
    sideGlass.rotation.x = -ang; g.add(sideGlass);
    const rail = box(MAT.darkMetal, 0.14, 0.1, len, x + s * 1.25, midY + 1.08, midZ);
    rail.rotation.x = -ang; g.add(rail);
  }
  // Pianerottoli basso/alto.
  g.add(box(MAT.white, 3.0, 0.3, 2.2, x, 0.15, z0 + 1.4));
  g.add(box(MAT.white, 3.0, 0.35, 2.6, x, y1 - 0.17, z1 - 1.2));
  const colliders: ArchRefs['colliders'] = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    colliders.push({ x, z: z0 + 1.5 + t * (z1 - z0 - 1), r: 1.9 });
  }
  return { group: g, colliders };
}

export function buildArchitecture(mobile: boolean): ArchRefs {
  const g = new THREE.Group(); g.name = 'architecture-and-escalators';
  g.position.set(HUB_CENTER.x, 0, HUB_CENTER.z);
  const l1 = balconyLevel(6.5, [['MANAGEMENT SUITES', -2.35], ['CAFETERIA / CO-WORKING', -0.8]], mobile);
  const l2 = balconyLevel(12, [['RESEARCH & TECH ACADEMY', -2.35], ['VECTOR CENTER', -0.8]], mobile);
  g.add(l1); g.add(l2);
  // Portale centrale sotto maxischermo: porte vetro verso mare.
  const portal = new THREE.Group();
  portal.add(box(MAT.white, 11, 0.8, 0.6, 0, 5.6, -34.6));
  for (const s of [-1, 1]) portal.add(box(MAT.white, 0.8, 5.6, 0.6, s * 5.2, 2.8, -34.6));
  for (let i = -1; i <= 1; i++) {
    const door = box(MAT.glassRail, 3.1, 5.2, 0.12, i * 3.35, 2.6, -34.6);
    portal.add(door);
    portal.add(box(MAT.darkMetal, 0.09, 1.1, 0.09, i * 3.35 + 0.5, 2.4, -34.45));
  }
  g.add(portal);
  const colliders: ArchRefs['colliders'] = [{ x: 0, z: HUB_CENTER.z - 34.6, r: 5.6 }];
  for (const side of [-1, 1] as const) {
    const esc = escalator(side, mobile);
    g.add(esc.group);
    for (const c of esc.colliders) colliders.push({ x: c.x, z: c.z + HUB_CENTER.z, r: c.r });
  }
  // Colonne balcone: collisione piano terra.
  for (let i = 0; i < 13; i++) {
    const a = BACK_A0 + (BACK_A1 - BACK_A0) * (i / 12);
    colliders.push({ x: Math.cos(a) * 27.4, z: HUB_CENTER.z + Math.sin(a) * 27.4, r: 0.75 });
  }
  return { group: g, colliders, counts: { balconies: 2, escalators: 2 } };
}
