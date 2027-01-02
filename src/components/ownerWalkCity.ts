import * as THREE from 'three';
import { twoBoneIK, footPlantLift } from '../shared/renderQuality';

/**
 * CENTRAMIND — The Intelligence City, rebuilt toward the owner's reference
 * photo: huge multi-level curved white hall under a glass dome, ocean/beach/
 * palms outside, waterfalls + koi ponds, curved balconies, stairs/escalators,
 * glass meeting pods, pool lounge, central holographic Earth with circular
 * desks. Bright wood / white / glass. Procedural only, no external assets.
 * The owner character (dark wavy hair, faded sides, moustache + chin beard,
 * black hoodie, gold watch — from his own photos) is walkable; movement math
 * lives in shared/ownerWalk.ts so it is unit-tested without WebGL.
 */

const M = {
  white: new THREE.MeshPhysicalMaterial({ color: '#f7f5ef', roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.3 }),
  whiteMatte: new THREE.MeshStandardMaterial({ color: '#efe9dc', roughness: 0.65 }),
  wood: new THREE.MeshStandardMaterial({ color: '#b98a5a', roughness: 0.55 }),
  woodLight: new THREE.MeshStandardMaterial({ color: '#d9b98c', roughness: 0.6 }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#cfeaf7', transparent: true, opacity: 0.18, roughness: 0.05, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }),
  steel: new THREE.MeshStandardMaterial({ color: '#d7dde3', roughness: 0.25, metalness: 0.85 }),
  rock: new THREE.MeshStandardMaterial({ color: '#6b6259', roughness: 0.95, flatShading: true }),
  leaf: new THREE.MeshStandardMaterial({ color: '#2e7d46', roughness: 0.85, side: THREE.DoubleSide }),
  leafDark: new THREE.MeshStandardMaterial({ color: '#1d5c33', roughness: 0.9, side: THREE.DoubleSide }),
  sand: new THREE.MeshStandardMaterial({ color: '#ecd9ae', roughness: 0.95 }),
  black: new THREE.MeshStandardMaterial({ color: '#14181f', roughness: 0.5 }),
  gold: new THREE.MeshStandardMaterial({ color: '#c9a23b', roughness: 0.3, metalness: 0.85, emissive: '#6d520e', emissiveIntensity: 0.25 }),
};

function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true; return m;
}
function cyl(rt: number, rb: number, h: number, mat: THREE.Material, x = 0, y = 0, z = 0, seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true; return m;
}
function sph(r: number, mat: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  m.castShadow = true; return m;
}

/** Bright daytime ocean / beach / palms panorama (photo: blue sea, white surf). */
function oceanTexture(mobile: boolean) {
  return canvasTex(mobile ? 1024 : 2048, mobile ? 512 : 1024, (x) => {
    const w = x.canvas.width, h = x.canvas.height;
    const sky = x.createLinearGradient(0, 0, 0, h * 0.42);
    sky.addColorStop(0, '#7ec8f2'); sky.addColorStop(0.7, '#cdeefb'); sky.addColorStop(1, '#eef9ff');
    x.fillStyle = sky; x.fillRect(0, 0, w, h * 0.42);
    x.fillStyle = 'rgba(255,255,255,.75)';
    for (let i = 0; i < 22; i++) { x.beginPath(); x.ellipse((i * 173) % w, 40 + (i * 53) % (h * 0.3), 90 + (i % 4) * 40, 12 + (i % 3) * 6, 0, 0, Math.PI * 2); x.fill(); }
    // green headland left, like the photo hills
    x.fillStyle = '#4a7d4f'; x.beginPath(); x.moveTo(0, h * 0.42);
    x.quadraticCurveTo(w * 0.18, h * 0.2, w * 0.34, h * 0.42); x.closePath(); x.fill();
    x.fillStyle = '#5d945f'; x.beginPath(); x.moveTo(0, h * 0.42);
    x.quadraticCurveTo(w * 0.12, h * 0.28, w * 0.26, h * 0.42); x.closePath(); x.fill();
    const sea = x.createLinearGradient(0, h * 0.42, 0, h * 0.86);
    sea.addColorStop(0, '#1b7fae'); sea.addColorStop(0.45, '#27a6c9'); sea.addColorStop(1, '#7fd4e8');
    x.fillStyle = sea; x.fillRect(0, h * 0.42, w, h * 0.44);
    for (let i = 0; i < 240; i++) {
      const y = h * 0.43 + ((i * 47) % (h * 0.4)); const len = 20 + (i % 8) * 16;
      x.strokeStyle = i % 5 ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.8)'; x.lineWidth = 1 + (i % 3);
      x.beginPath(); x.moveTo((i * 211) % w, y); x.lineTo(((i * 211) % w) + len, y + Math.sin(i) * 2); x.stroke();
    }
    // surf + sand
    x.fillStyle = 'rgba(255,255,255,.9)'; x.fillRect(0, h * 0.845, w, h * 0.02);
    const sand = x.createLinearGradient(0, h * 0.86, 0, h);
    sand.addColorStop(0, '#f2e2b8'); sand.addColorStop(1, '#e3cd97');
    x.fillStyle = sand; x.fillRect(0, h * 0.86, w, h * 0.14);
  });
}
function woodTexture() {
  const t = canvasTex(1024, 1024, (x) => {
    x.fillStyle = '#c49a68'; x.fillRect(0, 0, 1024, 1024);
    for (let r = 0; r < 16; r++) {
      x.fillStyle = r % 2 ? '#bb905e' : '#cda26f'; x.fillRect(0, r * 64, 1024, 64);
      x.strokeStyle = 'rgba(120,80,40,.35)'; x.lineWidth = 2; x.strokeRect(-2, r * 64, 1028, 64);
      for (let i = 0; i < 26; i++) {
        x.strokeStyle = `rgba(140,95,50,${0.08 + (i % 4) * 0.03})`; x.lineWidth = 1;
        const y = r * 64 + 6 + ((i * 37) % 52); x.beginPath(); x.moveTo(0, y);
        x.bezierCurveTo(300, y + 3, 700, y - 3, 1024, y + 2); x.stroke();
      }
      x.fillStyle = 'rgba(110,72,36,.5)'; x.fillRect(((r * 331) % 900), r * 64, 3, 64);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(7, 5); return t;
}
function signTexture() {
  return canvasTex(2048, 256, (x) => {
    x.fillStyle = '#10151d'; x.fillRect(0, 0, 2048, 256);
    x.strokeStyle = '#c9a23b'; x.lineWidth = 5; x.strokeRect(14, 14, 2020, 228);
    x.textAlign = 'center'; x.fillStyle = '#f3d27a';
    x.font = '700 92px Georgia, serif'; x.fillText('♛ CENTRAMIND', 1024, 112);
    x.fillStyle = '#e8eef5'; x.font = '600 58px system-ui, sans-serif';
    x.fillText('T H E   I N T E L L I G E N C E   C I T Y', 1024, 198);
  });
}
function earthTexture() {
  return canvasTex(1024, 512, (x) => {
    const g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#2b7fd4'); g.addColorStop(0.5, '#1b5fae'); g.addColorStop(1, '#2b7fd4');
    x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
    x.fillStyle = '#3f9e57';
    // stylised continents
    const blob = (cx: number, cy: number, rx: number, ry: number) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, 0.4, 0, Math.PI * 2); x.fill(); };
    blob(210, 150, 105, 62); blob(285, 310, 58, 88); blob(545, 140, 72, 46); blob(565, 275, 66, 82);
    blob(730, 150, 130, 66); blob(835, 345, 62, 40); blob(660, 225, 40, 30);
    x.fillStyle = '#d9c98a'; blob(565, 235, 44, 34); blob(745, 190, 60, 30);
    x.fillStyle = 'rgba(255,255,255,.85)'; x.fillRect(0, 0, 1024, 26); x.fillRect(0, 486, 1024, 26);
    x.strokeStyle = 'rgba(160,220,255,.5)'; x.lineWidth = 1;
    for (let i = 0; i <= 12; i++) { x.beginPath(); x.moveTo(i * 85, 0); x.lineTo(i * 85, 512); x.stroke(); }
    for (let i = 0; i <= 6; i++) { x.beginPath(); x.moveTo(0, i * 85); x.lineTo(1024, i * 85); x.stroke(); }
  });
}
function waterfallTexture() {
  const t = canvasTex(256, 512, (x) => {
    x.clearRect(0, 0, 256, 512);
    for (let i = 0; i < 90; i++) {
      const px = (i * 37) % 256; x.strokeStyle = `rgba(220,245,255,${0.25 + (i % 5) * 0.13})`;
      x.lineWidth = 1 + (i % 3); x.beginPath(); x.moveTo(px, -10);
      x.bezierCurveTo(px + 6, 150, px - 6, 330, px + 3, 522); x.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

function palm(scale = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.MeshStandardMaterial({ color: '#8a6b4a', roughness: 0.9 });
  let px = 0;
  for (let i = 0; i < 6; i++) { const s = cyl(0.07, 0.1, 0.8, trunk, px, 0.4 + i * 0.72, 0, 7); s.rotation.z = -0.07; px += 0.06; g.add(s); }
  const top = new THREE.Group(); top.position.set(px + 0.2, 4.6, 0); top.name = 'palmTop';
  for (let i = 0; i < 12; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.14, 2.6, 5), i % 2 ? M.leaf : M.leafDark);
    leaf.scale.z = 0.16;
    leaf.position.set(Math.cos(i * 0.52) * 0.85, 0.28, Math.sin(i * 0.52) * 0.85);
    leaf.rotation.z = Math.cos(i * 0.52) * 1.12; leaf.rotation.x = -Math.sin(i * 0.52) * 1.12;
    top.add(leaf);
  }
  g.add(top); g.scale.setScalar(scale); return g;
}
function plant(scale = 1) {
  const g = new THREE.Group();
  g.add(cyl(0.34, 0.27, 0.5, M.white, 0, 0.25, 0));
  for (let i = 0; i < 9; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.15, 5), i % 2 ? M.leaf : M.leafDark);
    leaf.scale.z = 0.22;
    leaf.position.set(Math.cos(i * 0.7) * 0.2, 0.95, Math.sin(i * 0.7) * 0.2);
    leaf.rotation.z = Math.cos(i * 0.7) * 0.55; leaf.rotation.x = -Math.sin(i * 0.7) * 0.55;
    g.add(leaf);
  }
  g.scale.setScalar(scale); return g;
}
/** Curved balcony: ring-sector slab + white fascia + glass rail, photo style. */
function balcony(radius: number, width: number, y: number, start: number, length: number, cx: number, cz: number) {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.absarc(0, 0, radius + width, start, start + length, false);
  shape.absarc(0, 0, radius, start + length, start, true);
  const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.32, bevelEnabled: false, curveSegments: 40 }), M.white);
  slab.rotation.x = Math.PI / 2; slab.position.y = y; slab.castShadow = true; slab.receiveShadow = true; g.add(slab);
  const fascia = new THREE.Mesh(
    new THREE.CylinderGeometry(radius + width, radius + width, 0.55, 48, 1, true, -start - length, length),
    new THREE.MeshStandardMaterial({ color: '#f7f5ef', roughness: 0.35, side: THREE.DoubleSide }),
  );
  fascia.position.y = y - 0.12; g.add(fascia);
  const rail = new THREE.Mesh(
    new THREE.CylinderGeometry(radius + width - 0.06, radius + width - 0.06, 0.85, 48, 1, true, -start - length, length),
    M.glass,
  );
  rail.position.y = y + 0.45; g.add(rail);
  const hand = new THREE.Mesh(new THREE.TorusGeometry(radius + width - 0.06, 0.035, 8, 64, length), M.wood);
  hand.rotation.x = Math.PI / 2; hand.rotation.z = start; hand.position.y = y + 0.9; g.add(hand);
  g.position.set(cx, 0, cz);
  return g;
}
function curvedStairs(cx: number, cz: number, radius: number, y0: number, y1: number, start: number, sweep: number, steps = 16) {
  const g = new THREE.Group();
  for (let i = 0; i < steps; i++) {
    const a = start + (sweep * i) / (steps - 1);
    const step = box(1.7, 0.14, 0.62, M.whiteMatte, cx + Math.cos(a) * radius, y0 + ((y1 - y0) * i) / (steps - 1), cz + Math.sin(a) * radius);
    step.rotation.y = -a; g.add(step);
  }
  return g;
}
function escalator(x: number, z: number, rotY: number, rise: number, run: number) {
  const g = new THREE.Group();
  const ang = Math.atan2(rise, run); const len = Math.hypot(rise, run);
  const body = box(1.5, 0.35, len, M.steel, 0, rise / 2, 0); body.rotation.x = ang; g.add(body);
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    g.add(box(1.25, 0.09, 0.42, M.black, 0, 0.25 + rise * t, run / 2 - run * t));
  }
  [-0.82, 0.82].forEach((sx) => {
    const rail = box(0.09, 0.75, len, M.glass, sx, rise / 2 + 0.55, 0); rail.rotation.x = ang; g.add(rail);
    const hand = box(0.11, 0.07, len, M.black, sx, rise / 2 + 0.95, 0); hand.rotation.x = ang; g.add(hand);
  });
  g.position.set(x, 0, z); g.rotation.y = rotY; return g;
}
function glassPod(x: number, z: number, r: number, y = 0) {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.62), M.glass);
  dome.position.y = 0.15; g.add(dome);
  const base = cyl(r * 1.02, r * 1.06, 0.18, M.white, 0, 0.09, 0, 28); g.add(base);
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 6, 40, Math.PI * 0.62), M.steel);
    rib.rotation.y = (i * Math.PI) / 6; rib.rotation.z = Math.PI * 0.19; rib.position.y = 0.15; g.add(rib);
  }
  g.add(cyl(0.75, 0.75, 0.07, M.woodLight, 0, 0.78, 0));
  g.add(cyl(0.09, 0.14, 0.75, M.steel, 0, 0.4, 0));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const chair = box(0.46, 0.08, 0.46, M.whiteMatte, Math.cos(a) * 1.15, 0.5, Math.sin(a) * 1.15);
    chair.rotation.y = -a; g.add(chair);
    const back = box(0.46, 0.55, 0.07, M.whiteMatte, Math.cos(a) * 1.38, 0.82, Math.sin(a) * 1.38);
    back.rotation.y = -a + Math.PI / 2; g.add(back);
  }
  const p = plant(0.8); p.position.set(r * 0.55, 0.15, r * 0.4); g.add(p);
  g.position.set(x, y, z); return g;
}

export interface OwnerRig {
  group: THREE.Group;
  setWalk: (t: number, speed: number, stepDelta?: number) => void;
}
export function buildOwnerCharacter(): OwnerRig {
  const skin = new THREE.MeshStandardMaterial({ color: '#d9a184', roughness: 0.62 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#2e2119', roughness: 0.85 });
  const hoodie = new THREE.MeshStandardMaterial({ color: '#15161a', roughness: 0.82 });
  const pants = new THREE.MeshStandardMaterial({ color: '#23262d', roughness: 0.8 });
  const shoe = new THREE.MeshStandardMaterial({ color: '#f2f2f2', roughness: 0.45 });
  const g = new THREE.Group(); g.name = 'owner-berish';
  const body = new THREE.Group(); g.add(body);
  // legs (realistic ~7.5 head proportions, 1.78m)
  const mkLeg = (side: number) => {
    const hip = new THREE.Group(); hip.position.set(0.11 * side, 0.92, 0);
    const thigh = cyl(0.085, 0.07, 0.46, pants, 0, -0.23, 0, 12); hip.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -0.46; hip.add(knee);
    knee.add(cyl(0.062, 0.05, 0.42, pants, 0, -0.21, 0, 12));
    const foot = box(0.11, 0.07, 0.29, shoe, 0, -0.45, 0.06); knee.add(foot);
    body.add(hip); return { hip, knee };
  };
  const legL = mkLeg(-1), legR = mkLeg(1);
  // torso: black hoodie, slightly tapered, hood behind neck, zip + pocket
  const torso = new THREE.Group(); torso.position.y = 0.92; body.add(torso);
  const chest = cyl(0.205, 0.175, 0.58, hoodie, 0, 0.29, 0, 18); chest.scale.z = 0.72; torso.add(chest);
  const shoulders = sph(0.21, hoodie, 0, 0.55, 0, 1.18, 0.55, 0.78); torso.add(shoulders);
  torso.add(box(0.025, 0.5, 0.02, M.steel, 0, 0.3, 0.148));
  torso.add(box(0.24, 0.13, 0.03, hoodie, 0, 0.1, 0.145));
  const hood = sph(0.17, hoodie, 0, 0.58, -0.16, 1.05, 0.8, 0.65); torso.add(hood);
  [-0.05, 0.05].forEach((sx) => torso.add(cyl(0.012, 0.012, 0.16, M.whiteMatte, sx, 0.47, 0.15, 6)));
  // arms with hands/fingers; gold watch on left wrist (his photo)
  const mkArm = (side: number) => {
    const sh = new THREE.Group(); sh.position.set(0.245 * side, 0.52, 0); torso.add(sh);
    sh.add(cyl(0.068, 0.058, 0.34, hoodie, 0, -0.17, 0, 12));
    const el = new THREE.Group(); el.position.y = -0.34; sh.add(el);
    el.add(cyl(0.052, 0.045, 0.3, hoodie, 0, -0.15, 0, 12));
    if (side < 0) { const watch = cyl(0.058, 0.058, 0.045, M.gold, 0, -0.27, 0, 14); el.add(watch); }
    const hand = sph(0.055, skin, 0, -0.36, 0, 0.85, 1.25, 0.5); el.add(hand);
    for (let f = 0; f < 4; f++) el.add(cyl(0.011, 0.01, 0.075, skin, -0.033 + f * 0.022, -0.455, 0.005, 6));
    sh.rotation.z = 0.1 * side;
    return { sh, el };
  };
  const armL = mkArm(-1), armR = mkArm(1);
  // head: his features — thick wavy dark hair faded sides, thick brows,
  // brown eyes, nose, moustache + chin beard
  const head = new THREE.Group(); head.position.y = 1.56; body.add(head);
  head.add(cyl(0.055, 0.065, 0.12, skin, 0, -0.05, 0, 12));
  const skull = sph(0.125, skin, 0, 0.1, 0, 0.92, 1.12, 0.98); head.add(skull);
  const jaw = sph(0.105, skin, 0, 0.005, 0.018, 0.9, 0.82, 0.92); head.add(jaw);
  [-1, 1].forEach((s) => {
    head.add(sph(0.032, skin, 0.118 * s, 0.09, 0, 0.45, 0.8, 0.65)); // ears
    const eye = sph(0.016, new THREE.MeshStandardMaterial({ color: '#3a2417', roughness: 0.25 }), 0.045 * s, 0.125, 0.112, 1, 0.72, 0.5);
    head.add(eye);
    const brow = box(0.055, 0.013, 0.014, hairMat, 0.047 * s, 0.163, 0.115); brow.rotation.z = -0.08 * s; head.add(brow);
  });
  const nose = sph(0.026, skin, 0, 0.085, 0.125, 0.75, 1.25, 0.8); head.add(nose);
  // moustache + chin beard + jaw stubble
  const moustache = sph(0.045, hairMat, 0, 0.038, 0.108, 1.25, 0.38, 0.55); head.add(moustache);
  const chinBeard = sph(0.07, hairMat, 0, -0.045, 0.07, 0.95, 0.75, 0.8); head.add(chinBeard);
  const lips = sph(0.03, new THREE.MeshStandardMaterial({ color: '#b97a68', roughness: 0.6 }), 0, 0.018, 0.112, 1.15, 0.4, 0.5); head.add(lips);
  // wavy thick hair on top, faded short sides
  const hairTop = sph(0.132, hairMat, 0, 0.185, -0.012, 0.98, 0.78, 1.02); head.add(hairTop);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const clump = sph(0.045 + (i % 3) * 0.012, hairMat, Math.cos(a) * 0.085, 0.225 + Math.sin(i * 2.3) * 0.02, Math.sin(a) * 0.085 - 0.01, 1, 0.75, 1);
    head.add(clump);
  }
  [-1, 1].forEach((s) => head.add(sph(0.1, hairMat, 0.105 * s, 0.13, -0.01, 0.32, 0.85, 0.9)));
  head.add(sph(0.115, hairMat, 0, 0.14, -0.075, 0.95, 0.9, 0.55));
  // Andatura naturale: t = fase in radianti avanzata dalla DISTANZA percorsa
  // (un passo = pi greco), cosi piedi e suolo restano sincronizzati a ogni
  // velocita. Ginocchio piega solo in oscillazione, braccia opposte alle
  // gambe, bacino oscilla, testa stabile, corsa con fase di volo.
  const setWalk = (t: number, speed: number, stepDelta = 0) => {
    if (speed < 0.05) {
      const br = Math.sin(t * 1.6) * 0.008;
      body.position.y = br; body.rotation.z *= 0.85; torso.rotation.x = 0.02; torso.rotation.y *= 0.85;
      legL.hip.rotation.x *= 0.8; legR.hip.rotation.x *= 0.8;
      legL.knee.rotation.x *= 0.8; legR.knee.rotation.x *= 0.8;
      armL.sh.rotation.x = Math.sin(t * 1.6) * 0.04; armR.sh.rotation.x = -Math.sin(t * 1.6) * 0.04;
      armL.sh.rotation.z = -0.1; armR.sh.rotation.z = 0.1;
      armL.el.rotation.x = -0.18; armR.el.rotation.x = -0.18;
      head.rotation.y = Math.sin(t * 0.55) * 0.14; head.rotation.x = 0;
      return;
    }
    const run = speed > 4.5;
    const s = Math.sin(t), c = Math.cos(t);
    const hipAmp = run ? 0.82 : 0.48;
    legL.hip.rotation.x = s * hipAmp;
    legR.hip.rotation.x = -s * hipAmp;
    // ginocchio: piega quando la gamba avanza (oscillazione), dritto in appoggio
    legL.knee.rotation.x = Math.max(0, -c) * (run ? 1.55 : 0.85) + Math.max(0, s) * 0.12;
    legR.knee.rotation.x = Math.max(0, c) * (run ? 1.55 : 0.85) + Math.max(0, -s) * 0.12;
    // Foot IK: on stairs/slopes the stance shoe plants on the higher/lower
    // tread (two-bone solver), the swing shoe clears it. No floating shoes,
    // no shoe sinking into the step.
    const lift = footPlantLift(stepDelta);
    if (Math.abs(lift) > 0.01) {
      const ikKnee = twoBoneIK(0.46, 0.46, 0.92 - Math.abs(lift)).knee;
      if (s >= 0) { legL.knee.rotation.x += ikKnee * 0.8; legL.hip.rotation.x -= lift * 1.4; }
      else { legR.knee.rotation.x += ikKnee * 0.8; legR.hip.rotation.x -= lift * 1.4; }
      body.position.y += lift * 0.35;
    }
    // bacino: sale a ogni appoggio (2x frequenza), rollio laterale dolce
    body.position.y = Math.abs(c) * (run ? 0.075 : 0.032) - (run ? 0.02 : 0);
    body.rotation.z = s * (run ? 0.045 : 0.03);
    torso.rotation.y = s * 0.07;              // spalle contro-rotano al bacino
    torso.rotation.x = run ? 0.16 : 0.045;    // inclinazione corsa
    // braccia opposte alle gambe, gomito piegato naturale
    const armAmp = run ? 0.75 : 0.42;
    armL.sh.rotation.x = -s * armAmp;
    armR.sh.rotation.x = s * armAmp;
    armL.sh.rotation.z = -0.1 - Math.abs(c) * 0.03;
    armR.sh.rotation.z = 0.1 + Math.abs(c) * 0.03;
    armL.el.rotation.x = run ? -1.05 + s * 0.25 : -0.32 + Math.max(0, -s) * 0.22;
    armR.el.rotation.x = run ? -1.05 - s * 0.25 : -0.32 + Math.max(0, s) * 0.22;
    head.rotation.y = -s * 0.04; head.rotation.x = run ? -0.06 : 0.01; // sguardo avanti stabile
  };
  return { group: g, setWalk };
}

export interface OwnerWalkCityRefs {
  group: THREE.Group;
  owner: OwnerRig;
  update: (t: number, ownerSpeed: number) => void;
}
export function buildOwnerWalkCity(opts: { mobile: boolean }): OwnerWalkCityRefs {
  const g = new THREE.Group(); g.name = 'centramind-city';
  const animated: Array<(t: number) => void> = [];
  // ---- bright wood floor over the old dark slab + white plaza ----
  const floor = new THREE.Mesh(new THREE.BoxGeometry(66, 0.12, 46),
    new THREE.MeshPhysicalMaterial({ map: woodTexture(), roughness: 0.38, clearcoat: 0.55, clearcoatRoughness: 0.25 }));
  floor.position.set(0, 0.0, 2); floor.receiveShadow = true; g.add(floor);
  const plaza = cyl(6.4, 6.4, 0.09, M.whiteMatte, 4.5, 0.07, 7.5, 44); g.add(plaza);
  const plazaRing = new THREE.Mesh(new THREE.TorusGeometry(6.4, 0.05, 8, 64), M.gold);
  plazaRing.rotation.x = Math.PI / 2; plazaRing.position.set(4.5, 0.12, 7.5); g.add(plazaRing);
  // ---- ocean/beach backdrop + sand + animated sea east ----
  const oceanTex = oceanTexture(opts.mobile);
  const backdrop = new THREE.Mesh(
    new THREE.CylinderGeometry(58, 58, 34, 48, 1, true, Math.PI * 0.55, Math.PI * 1.15),
    new THREE.MeshBasicMaterial({ map: oceanTex, side: THREE.BackSide }),
  );
  backdrop.position.set(-6, 11, 6); g.add(backdrop);
  const seaMat = new THREE.MeshPhysicalMaterial({ color: '#1f9ec4', transparent: true, opacity: 0.88, roughness: 0.12, clearcoat: 1 });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(46, 70, 1, 1), seaMat);
  sea.rotation.x = -Math.PI / 2; sea.position.set(52, -0.25, 2); g.add(sea);
  const sand = box(10, 0.18, 66, M.sand, 31, -0.12, 2); g.add(sand);
  animated.push((t) => { sea.position.y = -0.25 + Math.sin(t * 0.7) * 0.05; oceanTex.offset.x = Math.sin(t * 0.01) * 0.004; });
  // ---- giant glass dome with white ribs ----
  const dome = new THREE.Mesh(new THREE.SphereGeometry(36, 40, 22, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshPhysicalMaterial({ color: '#dff3fc', transparent: true, opacity: 0.1, roughness: 0.04, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }));
  dome.scale.set(1.08, 0.62, 0.82); dome.position.set(2, 0, 2); g.add(dome);
  for (let i = 0; i < (opts.mobile ? 10 : 16); i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(36, 0.09, 6, 48, Math.PI * 0.52), M.white);
    rib.scale.set(1.08, 0.62, 0.82); rib.rotation.y = (i / (opts.mobile ? 10 : 16)) * Math.PI;
    rib.rotation.z = Math.PI * 0.48; rib.position.set(2, 0, 2); g.add(rib);
  }
  [4.5, 9, 13.5, 17.5].forEach((y) => {
    const r = 36 * Math.sqrt(Math.max(0.05, 1 - (y / (36 * 0.62)) ** 2));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 6, 64), M.white);
    ring.rotation.x = Math.PI / 2; ring.scale.set(1.08, 0.82, 1); ring.position.set(2, y, 2); g.add(ring);
  });
  // white columns
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    g.add(cyl(0.32, 0.38, 13, M.white, 2 + Math.cos(a) * 27, 6.5, 2 + Math.sin(a) * 19, 14));
  }
  // ---- curved multi-level balconies west/north + stairs/escalators ----
  g.add(balcony(13.5, 4.6, 3.3, Math.PI * 0.55, Math.PI * 0.95, -4, 3));
  g.add(balcony(12.5, 4.2, 6.4, Math.PI * 0.6, Math.PI * 0.9, -4, 3));
  g.add(balcony(11.5, 3.8, 9.4, Math.PI * 0.65, Math.PI * 0.82, -4, 3));
  g.add(balcony(15, 4.4, 4.6, -Math.PI * 0.42, Math.PI * 0.72, 7, -4));
  g.add(curvedStairs(-4, 3, 15.6, 0.2, 3.3, Math.PI * 1.42, 0.85));
  g.add(curvedStairs(-4, 3, 14.6, 3.5, 6.4, Math.PI * 0.62, 0.8));
  g.add(escalator(1.5, 12.5, Math.PI, 3.3, 7.5));
  g.add(escalator(12.5, -6.5, Math.PI * 0.72, 4.6, 8.5));
  // balcony lounge furniture silhouettes
  [[-16, 3.65, -3], [-15, 6.75, 4], [-13, 9.75, -5], [16, 4.95, -10]].forEach(([x, y, z]) => {
    const sofa = box(2.6, 0.55, 1, M.whiteMatte, x, y, z); sofa.rotation.y = 0.5; g.add(sofa);
    const p = plant(1.1); p.position.set(x + 1.8, y - 0.3, z + 0.6); g.add(p);
  });
  // ---- waterfalls + rock wall + koi ponds ----
  const fallTex = waterfallTexture();
  const fallMat = new THREE.MeshBasicMaterial({ map: fallTex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
  const rockWall = new THREE.Group();
  for (let i = 0; i < 26; i++) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 + (i % 4) * 0.22, 0), M.rock);
    rock.position.set(-7.6 + (i % 6) * 0.95, 0.5 + Math.floor(i / 6) * 1.05, 1.4 + Math.sin(i * 1.7) * 0.35);
    rock.rotation.set(i, i * 1.3, i * 0.7); rock.castShadow = true; rockWall.add(rock);
  }
  g.add(rockWall);
  [[-6.4, 3.4, 2.15, 5.4], [-4.9, 3.0, 2.3, 4.6], [-3.6, 2.5, 2.45, 3.6]].forEach(([x, y, z, h]) => {
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(1.25, h, 1, 1), fallMat);
    fall.position.set(x, y, z); fall.rotation.x = 0.1; g.add(fall);
  });
  animated.push((t) => { fallTex.offset.y = -t * 0.55; });
  const pondMat = new THREE.MeshPhysicalMaterial({ color: '#1d7f9e', transparent: true, opacity: 0.82, roughness: 0.08, clearcoat: 1 });
  const ponds: Array<[number, number, number, number]> = [[-5, 4.6, 3.1, 1.9], [-2.6, 6.6, 2.3, 1.5], [-1.2, 9.2, 2.7, 1.7]];
  const koi: THREE.Mesh[] = [];
  ponds.forEach(([x, z, rx, rz], pi) => {
    const pond = cyl(1, 1, 0.1, pondMat, x, 0.1, z, 36); pond.scale.set(rx, 1, rz); g.add(pond);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3 + (i % 3) * 0.1, 0), M.rock);
      stone.position.set(x + Math.cos(a) * rx, 0.18, z + Math.sin(a) * rz); g.add(stone);
    }
    for (let i = 0; i < (opts.mobile ? 4 : 7); i++) {
      const fish = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.34, 8),
        new THREE.MeshStandardMaterial({ color: i % 3 ? '#f07830' : '#ffffff', roughness: 0.5 }));
      fish.rotation.z = Math.PI / 2; fish.userData = { cx: x, cz: z, rx: rx * 0.62, rz: rz * 0.62, ph: i * 1.3 + pi * 2, sp: 0.35 + (i % 3) * 0.12 };
      g.add(fish); koi.push(fish);
    }
    const p = plant(1.25); p.position.set(x - rx - 0.4, 0.05, z + rz * 0.5); g.add(p);
  });
  animated.push((t) => koi.forEach((f) => {
    const u = f.userData as { cx: number; cz: number; rx: number; rz: number; ph: number; sp: number };
    const a = t * u.sp + u.ph;
    f.position.set(u.cx + Math.cos(a) * u.rx, 0.17, u.cz + Math.sin(a) * u.rz);
    f.rotation.y = -a;
  }));
  // stepping stones across pond
  for (let i = 0; i < 5; i++) g.add(cyl(0.42, 0.48, 0.12, M.whiteMatte, -3.4 + i * 0.75, 0.16, 7.6 - i * 0.28, 10));
  // ---- central holographic Earth + circular desks ----
  const globe = new THREE.Group(); globe.position.set(4.5, 0, 7.5);
  globe.add(cyl(1.5, 1.85, 0.55, M.black, 0, 0.3, 0, 36));
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1.85, 40, 28),
    new THREE.MeshPhysicalMaterial({ map: earthTexture(), roughness: 0.35, clearcoat: 0.7, emissive: '#124a7d', emissiveIntensity: 0.35 }));
  earth.position.y = 2.75; globe.add(earth);
  const holo = new THREE.Mesh(new THREE.SphereGeometry(2.02, 28, 18),
    new THREE.MeshBasicMaterial({ color: '#5fc9ff', transparent: true, opacity: 0.1, wireframe: true }));
  holo.position.y = 2.75; globe.add(holo);
  [0, Math.PI / 3, -Math.PI / 3].forEach((rz) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.025, 6, 56),
      new THREE.MeshBasicMaterial({ color: '#7dd7ff', transparent: true, opacity: 0.75 }));
    ring.position.y = 2.75; ring.rotation.x = Math.PI / 2.4; ring.rotation.z = rz; globe.add(ring);
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const desk = box(1.7, 0.09, 0.62, M.white, Math.cos(a) * 3.6, 0.78, Math.sin(a) * 3.6);
    desk.rotation.y = -a + Math.PI / 2; globe.add(desk);
    globe.add(cyl(0.06, 0.09, 0.74, M.steel, Math.cos(a) * 3.6, 0.4, Math.sin(a) * 3.6, 10));
    const screen = box(0.85, 0.52, 0.04, new THREE.MeshBasicMaterial({ color: '#123a5e' }), Math.cos(a) * 3.42, 1.18, Math.sin(a) * 3.42);
    screen.rotation.y = -a - Math.PI / 2; globe.add(screen);
    const chair = box(0.5, 0.08, 0.5, M.whiteMatte, Math.cos(a) * 4.35, 0.52, Math.sin(a) * 4.35);
    chair.rotation.y = -a; globe.add(chair);
  }
  g.add(globe);
  animated.push((t) => { earth.rotation.y = t * 0.12; holo.rotation.y = -t * 0.07; });
  // ---- CENTRAMIND sign band (photo) ----
  const sign = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 9.5, 1.15, 40, 1, true, Math.PI * 1.08, Math.PI * 0.62),
    new THREE.MeshBasicMaterial({ map: signTexture(), side: THREE.DoubleSide }));
  sign.position.set(7.5, 3.1, 3.5); g.add(sign);
  // ---- glass meeting pods ----
  g.add(glassPod(9, -1.5, 2.0, 0.05));
  g.add(glassPod(13.5, 1.5, 2.25, 0.05));
  g.add(glassPod(11.5, -8.5, 1.8, 4.75));
  g.add(glassPod(-13.5, -8, 1.9, 3.45));
  // ---- pool lounge east ----
  const poolDeck = box(7.6, 0.22, 5.2, M.woodLight, 15.5, 0.12, 8.5); g.add(poolDeck);
  const poolWater = box(6.6, 0.16, 4.1, new THREE.MeshPhysicalMaterial({ color: '#35c4e8', transparent: true, opacity: 0.9, roughness: 0.05, clearcoat: 1 }), 15.5, 0.28, 8.5);
  g.add(poolWater);
  animated.push((t) => { poolWater.position.y = 0.28 + Math.sin(t * 1.3) * 0.015; });
  [[12.6, 5.6], [15.5, 5.5], [18.4, 5.6], [13.2, 11.6], [17.8, 11.6]].forEach(([x, z]) => {
    const sofa = box(1.9, 0.45, 0.85, M.whiteMatte, x, 0.35, z); sofa.rotation.y = z > 9 ? Math.PI : 0; g.add(sofa);
    g.add(box(1.9, 0.55, 0.18, M.whiteMatte, x, 0.72, z + (z > 9 ? 0.42 : -0.42)));
  });
  const bar = cyl(1.15, 1.3, 1.05, M.wood, 20.5, 0.55, 8.5, 20); g.add(bar);
  // ---- palms + plants inside/outside ----
  const palmTops: THREE.Object3D[] = [];
  [[24, -8, 1.15], [25, 3, 1.3], [24, 14, 1.1], [-22, 14, 1], [-23, -6, 1.2], [19, -12, 1.05], [-19, -12, 1], [28, -14, 1.35], [29, 9, 1.25]].forEach(([x, z, s]) => {
    const p = palm(s); p.position.set(x, 0, z); g.add(p);
    const top = p.getObjectByName('palmTop'); if (top) palmTops.push(top);
  });
  animated.push((t) => palmTops.forEach((top, i) => { top.rotation.z = Math.sin(t * 0.8 + i * 1.7) * 0.035; }));
  [[-11, 12], [0, 15], [11, 14], [-15, 6], [20, -3], [-9, -12], [7, -12.5]].forEach(([x, z]) => {
    const p = plant(1.35); p.position.set(x, 0.05, z); g.add(p);
  });
  // bright daylight inside the dome
  const sun = new THREE.DirectionalLight('#fff3dd', opts.mobile ? 1.5 : 1.9);
  sun.position.set(26, 30, -14); sun.target.position.set(-4, 0, 8); g.add(sun, sun.target);
  const fill = new THREE.HemisphereLight('#dff2ff', '#c9a876', opts.mobile ? 0.75 : 0.6); g.add(fill);
  // ---- photo extras: curved reception, lounge sofas, signs, glass bridges ----
  const reception = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 1.05, 32, 1, false, Math.PI * 0.9, Math.PI * 0.85), M.white);
  reception.position.set(-18.5, 0.55, 11); reception.castShadow = true; g.add(reception);
  const recTop = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.75, 0.09, 32, 1, false, Math.PI * 0.9, Math.PI * 0.85), M.woodLight);
  recTop.position.set(-18.5, 1.12, 11); g.add(recTop);
  [[19.5, 13.5, 0.4], [21, 11, 0.9], [18, 15.5, -0.2]].forEach(([x, z, r]) => {
    const sofa = box(2.4, 0.5, 0.95, M.whiteMatte, x, 0.35, z); sofa.rotation.y = r; g.add(sofa);
    const back = box(2.4, 0.6, 0.18, M.whiteMatte, x, 0.75, z - 0.45); back.rotation.y = r; g.add(back);
    g.add(cyl(0.55, 0.55, 0.06, M.woodLight, x, 0.42, z + 1.05, 20));
  });
  const algoSign = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.5, 0.85, 36, 1, true, Math.PI * 1.25, Math.PI * 0.5),
    new THREE.MeshBasicMaterial({ map: canvasTex(1600, 200, (x) => {
      x.fillStyle = '#10151d'; x.fillRect(0, 0, 1600, 200); x.textAlign = 'center';
      x.fillStyle = '#f3d27a'; x.font = '700 64px Georgia, serif';
      x.fillText('ALGORITHMIC INNOVATION LINE', 800, 92);
      x.fillStyle = '#e8eef5'; x.font = '600 42px system-ui, sans-serif';
      x.fillText('MT5 · FOREX · STRATEGIE · BACKTEST', 800, 160);
    }), side: THREE.DoubleSide }));
  algoSign.position.set(-2, 2.2, 6); g.add(algoSign);
  // glass bridges between balconies (photo walkways)
  [[-10, 3.45, 8, 0.6], [-8, 6.55, -2, -0.5], [8, 4.75, -9, 0.9]].forEach(([x, y, z, r]) => {
    const bridge = box(7, 0.16, 1.7, M.white, x, y, z); bridge.rotation.y = r; g.add(bridge);
    [-0.8, 0.8].forEach((off) => {
      const rail = box(7, 0.8, 0.06, M.glass, x + Math.sin(r) * off, y + 0.48, z + Math.cos(r) * off);
      rail.rotation.y = r; g.add(rail);
    });
  });
  // upper-level office desks behind glass (photo top floors)
  [[-17, 6.7, -7], [-15, 9.7, 2], [14, 5.0, -12]].forEach(([x, y, z]) => {
    g.add(box(3.4, 0.1, 1.1, M.white, x, y + 0.75, z));
    [-1.1, 0, 1.1].forEach((off) => g.add(box(0.8, 0.5, 0.05, new THREE.MeshBasicMaterial({ color: '#123a5e' }), x + off, y + 1.15, z)));
  });

  // ---- photo-clean zones: signs, billiard/bar, pond bridge, curved PC rows ----
  const zoneSign = (text: string, sub: string, x: number, y: number, z: number, ry: number, w = 6.4) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.19), new THREE.MeshBasicMaterial({ map: canvasTex(1400, 270, (c) => {
      c.fillStyle = '#10151d'; c.fillRect(0, 0, 1400, 270); c.strokeStyle = '#c9a23b'; c.lineWidth = 5; c.strokeRect(12, 12, 1376, 246);
      c.textAlign = 'center'; c.fillStyle = '#f3d27a'; c.font = '700 72px Georgia, serif'; c.fillText(text, 700, 118);
      c.fillStyle = '#e8eef5'; c.font = '600 46px system-ui, sans-serif'; c.fillText(sub, 700, 205);
    }), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.rotation.y = ry; g.add(m);
  };
  zoneSign('EXECUTIVE & ALGORITHMIC', 'TRADING SUITES', -13.5, 5.1, -6.5, Math.PI * 0.32, 7.2);
  zoneSign('THE PROFIT LOUNGE', 'PRIVATE REWARD CLUB', 15.5, 5.6, -3.5, -Math.PI * 0.38, 7.2);
  zoneSign('RISK & COMPLIANCE', 'DATA ANALYSIS', 14.5, 2.6, 2.5, -Math.PI * 0.42, 6.2);
  zoneSign('♛ CENTRAMIND', 'THE INTELLIGENCE CITY', -6.5, 2.4, -4.5, Math.PI * 0.18, 6.2);
  zoneSign('MT5', 'DEMO · NON COLLEGATO', -1.5, 2.7, -6.8, Math.PI * 0.05, 5.2);
  // billiard + bar in Profit Lounge (photo top-right)
  const billiard = new THREE.Group(); billiard.position.set(17.5, 4.85, -7.5); billiard.rotation.y = 0.35;
  billiard.add(box(2.9, 0.18, 1.55, new THREE.MeshStandardMaterial({ color: '#1d7a4a', roughness: 0.7 }), 0, 0.82, 0));
  billiard.add(box(3.1, 0.22, 1.75, M.wood, 0, 0.68, 0));
  [[-1.35,-0.7],[1.35,-0.7],[-1.35,0.7],[1.35,0.7]].forEach(([lx,lz]) => billiard.add(box(0.16, 0.68, 0.16, M.wood, lx, 0.34, lz)));
  for (let i = 0; i < 7; i++) billiard.add(sph(0.055, new THREE.MeshStandardMaterial({ color: ['#ffffff','#e33','#36c','#fc3','#222'][i % 5], roughness: 0.3 }), -0.7 + (i % 4) * 0.22, 0.96, -0.25 + Math.floor(i / 4) * 0.24));
  g.add(billiard);
  const loungeBar = cyl(1.5, 1.65, 1.05, M.wood, 12.5, 5.35, -9.5, 24); g.add(loungeBar);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.add(cyl(0.24, 0.24, 0.08, M.whiteMatte, 12.5 + Math.cos(a) * 2.05, 5.55, -9.5 + Math.sin(a) * 2.05, 14)); }
  // wooden bridge over koi pond (photo centre-right)
  const bridge = new THREE.Group(); bridge.position.set(1.8, 0.28, 10.8); bridge.rotation.y = -0.5;
  for (let i = 0; i < 9; i++) { const plank = box(0.42, 0.09, 1.7, M.woodLight, -1.7 + i * 0.43, Math.sin(i / 8 * Math.PI) * 0.32, 0); plank.rotation.z = Math.cos(i / 8 * Math.PI) * 0.28; bridge.add(plank); }
  [-0.82, 0.82].forEach((off) => { const rail = box(3.9, 0.07, 0.07, M.wood, 0, 0.78, off); bridge.add(rail); });
  g.add(bridge);
  // curved white PC rows west/south (photo arcs), clean screens
  const arcRow = (cx: number, cz: number, radius: number, start: number, count: number, y = 0) => {
    for (let i = 0; i < count; i++) {
      const a = start + i * 0.16; const x = cx + Math.cos(a) * radius, z = cz + Math.sin(a) * radius;
      const desk = box(1.55, 0.09, 0.66, M.white, x, y + 0.76, z); desk.rotation.y = -a + Math.PI / 2; g.add(desk);
      g.add(box(0.09, 0.72, 0.55, M.whiteMatte, x, y + 0.38, z));
      const scr = box(0.92, 0.54, 0.04, new THREE.MeshBasicMaterial({ color: '#16406e' }), x - Math.cos(a) * 0.18, y + 1.18, z - Math.sin(a) * 0.18);
      scr.rotation.y = -a - Math.PI / 2; g.add(scr);
      const chair = box(0.5, 0.08, 0.5, M.whiteMatte, x + Math.cos(a) * 0.62, y + 0.5, z + Math.sin(a) * 0.62);
      chair.rotation.y = -a; g.add(chair);
    }
  };
  arcRow(-4, 3, 17.6, Math.PI * 0.72, 9);
  arcRow(-4, 3, 16.2, Math.PI * 0.78, 8, 3.35);
  arcRow(4.5, 7.5, 10.8, Math.PI * 0.95, 8);
  // ---- owner character ----
  const owner = buildOwnerCharacter();
  owner.group.position.set(0, 0.06, 13.5); owner.group.rotation.y = Math.PI;
  g.add(owner.group);
  return {
    group: g,
    owner,
    update: (t, ownerSpeed) => { animated.forEach((fn) => fn(t)); owner.setWalk(t, ownerSpeed); },
  };
}
