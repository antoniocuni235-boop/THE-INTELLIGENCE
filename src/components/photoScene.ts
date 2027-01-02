import * as THREE from 'three';
import type { Agent, AgentWorkTask, MarketSnapshot, PaperTrade, StudyRecord } from '../shared/types';
import { STAIR_FLIGHTS, WALKWAYS, STEP_TREAD, STEP_RISE, nexusAssignment } from '../shared/nexusAurelia';
import { makeWaterMaterial, waterClock } from './waterShader';

// Centramind photo scene inside the 90x100x36 m shell. Procedural Three.js,
// shared geometries/materials + instancing for repeated items, LOD on mobile.
export interface PhotoSceneRefs {
  group: THREE.Group;
  colliders: Array<{ x: number; z: number; r: number; y?: number }>;
  update: (t: number, camPos?: THREE.Vector3) => void;
  clickTargets: THREE.Object3D[];
  agentPositions: Map<string, { x: number; y: number; z: number }>;
  setData: (d: { agents: Agent[]; markets?: MarketSnapshot[]; workTasks?: AgentWorkTask[]; studies?: StudyRecord[]; mt5Label?: string }) => void;
  counts: { agents: number; desks: number; balconies: number; pods: number; waterfalls: number; stairs: number; rooms: number };
}

const M = {
  white: new THREE.MeshStandardMaterial({ color: 0xf7f4ee, roughness: 0.42, metalness: 0.04 }),
  whiteMatte: new THREE.MeshStandardMaterial({ color: 0xefe9df, roughness: 0.72 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.58 }),
  woodLight: new THREE.MeshStandardMaterial({ color: 0xb07a45, roughness: 0.55 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xc9a45c, roughness: 0.3, metalness: 0.78 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x9fb2bd, roughness: 0.28, metalness: 0.8 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1c2733, roughness: 0.45, metalness: 0.35 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xbfe8f5, transparent: true, opacity: 0.10, roughness: 0.04, metalness: 0.1, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false }),
  glassRail: new THREE.MeshStandardMaterial({ color: 0xcfeef7, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.1, envMapIntensity: 1.4, side: THREE.DoubleSide, depthWrite: false }),
  rock: new THREE.MeshStandardMaterial({ color: 0x8d867c, roughness: 0.95, flatShading: true }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x1f6b38, roughness: 0.9 }),
  leaf2: new THREE.MeshStandardMaterial({ color: 0x4da35e, roughness: 0.85 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x7a5c40, roughness: 0.9 }),
  sofa: new THREE.MeshStandardMaterial({ color: 0xe8e0d2, roughness: 0.85 }),
  sofaBlue: new THREE.MeshStandardMaterial({ color: 0x33506e, roughness: 0.85 }),
  // Scale leggibili da lontano: pedata legno chiaro, alzata pietra scura,
  // profilo LED sul bordo, corrimano metallo scuro (mai fuse col pavimento).
  stairTread: new THREE.MeshStandardMaterial({ color: 0xc99a63, roughness: 0.62 }),
  stairRiser: new THREE.MeshStandardMaterial({ color: 0x5d5148, roughness: 0.85 }),
  stairLed: new THREE.MeshBasicMaterial({ color: 0x7fe7ff }),
  darkMetal: new THREE.MeshStandardMaterial({ color: 0x2b3a46, roughness: 0.35, metalness: 0.75 }),
};
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
const sphGeo = new THREE.SphereGeometry(0.5, 12, 9);
function box(mat: THREE.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0) {
  const m = new THREE.Mesh(boxGeo, mat); m.scale.set(w, h, d); m.position.set(x, y, z); m.rotation.y = ry;
  m.castShadow = Math.max(w,h,d) >= 0.3; m.receiveShadow = Math.max(w,h,d) >= 0.3; return m;
}
function cyl(mat: THREE.Material, r: number, h: number, x = 0, y = 0, z = 0, seg = 14) {
  const m = new THREE.Mesh(seg === 14 ? cylGeo : new THREE.CylinderGeometry(0.5, 0.5, 1, seg), mat);
  m.scale.set(r * 2, h, r * 2); m.position.set(x, y, z); m.castShadow = h >= 0.3 && r >= 0.06; m.receiveShadow = h >= 0.3; return m;
}
function sph(mat: THREE.Material, r: number, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(sphGeo, mat); m.scale.set(r * 2 * sx, r * 2 * sy, r * 2 * sz); m.position.set(x, y, z);
  m.castShadow = r >= 0.09; return m;
}
function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return t;
}
function earthTexture() {
  return canvasTex(512, 256, (x) => {
    const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#2a8fd0'); g.addColorStop(1, '#0d4d8a');
    x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    x.fillStyle = '#3f9e57';
    const blob = (cx: number, cy: number, r: number) => { x.beginPath(); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; const rr = r * (0.65 + ((i * 37) % 10) / 18); const px = cx + Math.cos(a) * rr * 1.5, py = cy + Math.sin(a) * rr; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.closePath(); x.fill(); };
    blob(105, 82, 42); blob(145, 165, 30); blob(275, 78, 48); blob(292, 150, 34); blob(405, 95, 52); blob(430, 180, 24);
    x.fillStyle = 'rgba(255,255,255,.38)';
    for (let i = 0; i < 46; i++) { x.beginPath(); x.ellipse((i * 83) % 512, (i * 47) % 256, 18 + (i % 5) * 7, 5 + (i % 3) * 3, 0.3, 0, 7); x.fill(); }
  });
}
function signTexture() {
  return canvasTex(1024, 128, (x) => {
    x.fillStyle = '#10233c'; x.fillRect(0, 0, 1024, 128);
    x.fillStyle = '#f3d27a'; x.font = 'bold 52px Georgia,serif'; x.textAlign = 'center';
    x.fillText('♛ NEXUS AURELIA', 512, 56);
    x.fillStyle = '#ffffff'; x.font = 'bold 34px sans-serif';
    x.fillText('CENTRAMIND · THE INTELLIGENCE CITY', 512, 104);
  });
}
function fallsTexture() {
  const t = canvasTex(128, 256, (x) => {
    x.clearRect(0, 0, 128, 256);
    for (let i = 0; i < 70; i++) {
      x.strokeStyle = `rgba(210,240,255,${0.25 + (i % 5) * 0.12})`; x.lineWidth = 1 + (i % 3);
      const px = (i * 37) % 128; x.beginPath(); x.moveTo(px, (i * 53) % 80); x.lineTo(px + 3, 150 + (i * 29) % 106); x.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

function woodTexture() {
  const t = canvasTex(512, 512, (x) => {
    x.fillStyle = '#9a683c'; x.fillRect(0,0,512,512);
    for (let r=0;r<8;r++){ x.fillStyle = r%2?'#a57142':'#8f5f34'; x.fillRect(0,r*64,512,62);
      for(let i=0;i<26;i++){ x.strokeStyle=`rgba(70,42,18,${0.10+(i%4)*0.05})`; x.beginPath();
        const y=r*64+6+((i*37)%52); x.moveTo(0,y); x.bezierCurveTo(150,y+3,340,y-3,512,y+2); x.stroke(); }
      x.fillStyle='rgba(60,36,16,.55)'; x.fillRect(0,r*64+62,512,2); x.fillRect((r*197)%512,r*64,2,64); }
  });
  t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(10,10); return t;
}
const SKIN = [0xd9a184, 0xb97a56, 0x8a5a3b, 0xe8bfa3, 0x6f4630];
const CLOTH = [0x22344d, 0x3b3f4a, 0x5b2d3a, 0x274e43, 0x6b5636, 0x2d3a67, 0x713f2a, 0x39424e];
const HAIR = [0x2e2119, 0x14100d, 0x5a4028, 0x8a8d90, 0x3a2a1c];

// ---------------------------------------------------------------------------
// PERSONE + PC VERI (solo questo blocco; scale/pavimento non toccati).
// - Agenti seduti che digitano: spalle/gomiti/polsi articolati, 5 dita per
//   mano che battono sui tasti, testa che segue i monitor (sguardo sx/centro/dx),
//   bob della testa, respiro del torso, una mano sul mouse per alcuni.
// - Alcuni agenti camminano (giro ellittico intorno al globo), leggono un
//   libro/tablet, parlano tra loro o guardano il globo: sono gli stessi 30
//   agenti veri, la loro postazione resta accesa col loro task.
// - Monitor vicino leggibili: canvas 1024x576 (768 mobile) con il CODICE VERO
//   del task dell'agente (artifact se presente, altrimenti task/log/output/
//   decisioni reali dal server), typing carattere per carattere, cursore
//   lampeggiante, scroll automatico. LOD: ridisegno frequente solo vicino
//   alla camera, lontano resta l'ultimo frame reale.
// - Monitor laterali: mercato reale assegnato (candele/prezzi veri) e
//   log/output reali. Niente dati inventati: manca il dato = NON PROVATO.
// ---------------------------------------------------------------------------
const limbGeo = new THREE.CylinderGeometry(0.42, 0.5, 1, 12); // arto affusolato, asse Y
function limb(mat: THREE.Material, r: number, len: number) {
  const m = new THREE.Mesh(limbGeo, mat);
  m.scale.set(r * 2, len, r * 2); m.position.y = -len / 2;
  m.castShadow = true; return m;
}
interface PersonRig {
  group: THREE.Group; hips: THREE.Group; torso: THREE.Group; head: THREE.Group;
  shoulder: [THREE.Group, THREE.Group]; elbow: [THREE.Group, THREE.Group];
  wrist: [THREE.Group, THREE.Group]; fingers: [THREE.Group[], THREE.Group[]];
  thigh: [THREE.Group, THREE.Group]; knee: [THREE.Group, THREE.Group];
}
function buildPerson(i: number): PersonRig {
  const cloth = new THREE.MeshStandardMaterial({ color: CLOTH[i % CLOTH.length], roughness: 0.82 });
  const pants = new THREE.MeshStandardMaterial({ color: [0x2a2f38, 0x3a3f4a, 0x232a35, 0x4a4038][i % 4], roughness: 0.88 });
  const skin = new THREE.MeshStandardMaterial({ color: SKIN[i % SKIN.length], roughness: 0.58 });
  const hairMat = new THREE.MeshStandardMaterial({ color: HAIR[i % HAIR.length], roughness: 0.92 });
  const shirt = new THREE.MeshStandardMaterial({ color: [0xf2ede2, 0xdfe8f2, 0xe8e2d4, 0xcfd8e4][i % 4], roughness: 0.85 });
  const group = new THREE.Group(); group.userData.dynamic = true;
  const hips = new THREE.Group(); hips.position.y = 0.9; group.add(hips);
  const pelvis = sph(pants, 0.19, 0, 0.02, 0, 1.05, 0.72, 0.78); hips.add(pelvis);
  const torso = new THREE.Group(); torso.position.y = 0.05; hips.add(torso);
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.16, 0.56, 16), cloth);
  chest.scale.set(1.12, 1, 0.74); chest.position.y = 0.28; chest.castShadow = true; torso.add(chest);
  torso.add(sph(cloth, 0.2, 0, 0.52, 0, 1.22, 0.52, 0.76)); // spalle
  const shirtFront = box(shirt, 0.15, 0.4, 0.03, 0, 0.34, -0.135); shirtFront.rotation.x = 0.1; torso.add(shirtFront);
  if (i % 3 === 0) { const tie = box(new THREE.MeshStandardMaterial({ color: 0x7a2436, roughness: 0.7 }), 0.055, 0.34, 0.015, 0, 0.32, -0.155); tie.rotation.x = 0.1; torso.add(tie); }
  const collar = cyl(shirt, 0.085, 0.07, 0, 0.585, 0, 12); torso.add(collar);
  torso.add(cyl(skin, 0.052, 0.12, 0, 0.62, 0, 10)); // collo
  // testa con faccia, capelli veri attaccati alla testa (girano insieme)
  const head = new THREE.Group(); head.position.y = 0.68; torso.add(head);
  head.add(sph(skin, 0.132, 0, 0.1, 0, 0.92, 1.12, 0.98));
  head.add(sph(skin, 0.105, 0, 0.015, -0.03, 0.82, 0.8, 0.85)); // mascella
  for (const s of [-1, 1]) {
    const eye = sph(M.dark, 0.013, 0.047 * s, 0.125, -0.118); eye.castShadow = false; head.add(eye);
    head.add(sph(skin, 0.032, 0.122 * s, 0.1, 0, 0.45, 0.8, 0.65)); // orecchie
  }
  const nose = sph(skin, 0.026, 0, 0.085, -0.132, 0.7, 1.15, 0.9); nose.castShadow = false; head.add(nose);
  const mouth = box(new THREE.MeshStandardMaterial({ color: 0x8a5548, roughness: 0.7 }), 0.05, 0.011, 0.012, 0, 0.028, -0.115);
  mouth.castShadow = false; head.add(mouth);
  if (i % 4 === 1) { // occhiali
    for (const s of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.TorusGeometry(0.037, 0.006, 6, 20), M.dark);
      lens.position.set(0.05 * s, 0.125, -0.125); head.add(lens);
      head.add(box(M.dark, 0.008, 0.008, 0.13, 0.092 * s, 0.14, -0.06));
    }
    head.add(box(M.dark, 0.035, 0.008, 0.008, 0, 0.135, -0.128));
  }
  const hairStyle = i % 5;
  if (hairStyle !== 3) { // 3 = calvo
    const cap = sph(hairMat, 0.14, 0, 0.145, 0.028, 0.97, 0.88, 1.02); head.add(cap);
    if (hairStyle === 0) head.add(box(hairMat, 0.21, 0.4, 0.07, 0, -0.08, 0.115)); // capelli lunghi dietro
    if (hairStyle === 1) head.add(sph(hairMat, 0.075, 0, 0.27, 0.09)); // chignon
    if (hairStyle === 2) for (let c = 0; c < 7; c++) head.add(sph(hairMat, 0.055, Math.sin(c * 2.4) * 0.09, 0.22 + (c % 3) * 0.03, Math.cos(c * 2.4) * 0.09)); // ricci
    if (hairStyle === 4) for (const s of [-1, 1]) head.add(box(hairMat, 0.035, 0.22, 0.16, 0.125 * s, 0.02, 0.03)); // lunghi ai lati
  } else {
    for (const s of [-1, 1]) head.add(sph(hairMat, 0.07, 0.105 * s, 0.14, 0.04, 0.5, 0.7, 1)); // ciuffi laterali
    if (i % 6 === 3) { const beard = sph(hairMat, 0.105, 0, 0.0, -0.055, 0.88, 0.95, 0.8); head.add(beard); }
  }
  // braccia articolate: spalla -> gomito -> polso -> palmo + 5 dita
  const shoulder: PersonRig['shoulder'] = [new THREE.Group(), new THREE.Group()];
  const elbow: PersonRig['elbow'] = [new THREE.Group(), new THREE.Group()];
  const wrist: PersonRig['wrist'] = [new THREE.Group(), new THREE.Group()];
  const fingers: PersonRig['fingers'] = [[], []];
  const shortSleeve = i % 4 === 2;
  for (const [ai, s] of [[0, -1], [1, 1]] as const) {
    shoulder[ai].position.set(0.24 * s, 0.5, 0); torso.add(shoulder[ai]);
    shoulder[ai].add(sph(cloth, 0.082, 0, 0, 0)); // deltoide
    shoulder[ai].add(limb(cloth, 0.062, 0.3));
    elbow[ai].position.y = -0.3; shoulder[ai].add(elbow[ai]);
    elbow[ai].add(sph(shortSleeve ? skin : cloth, 0.052, 0, 0, 0));
    elbow[ai].add(limb(shortSleeve ? skin : cloth, 0.05, 0.27));
    if (ai === 0 && i % 5 === 0) { const watch = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.014, 6, 16), M.gold); watch.rotation.x = Math.PI / 2; watch.position.y = -0.22; elbow[ai].add(watch); }
    wrist[ai].position.y = -0.27; elbow[ai].add(wrist[ai]);
    const palm = sph(skin, 0.052, 0, -0.012, -0.042, 0.85, 0.42, 1.15); wrist[ai].add(palm);
    const fingerLens = [0.052, 0.064, 0.06, 0.046];
    for (let f = 0; f < 4; f++) {
      const fp = new THREE.Group(); fp.position.set(-0.033 + f * 0.022, -0.018, -0.088); wrist[ai].add(fp);
      const seg = box(skin, 0.015, 0.015, fingerLens[f], 0, 0, -fingerLens[f] / 2); seg.castShadow = false; fp.add(seg);
      fingers[ai].push(fp);
    }
    const thumb = new THREE.Group(); thumb.position.set(-0.045 * s, -0.014, -0.045); thumb.rotation.y = 0.65 * s; wrist[ai].add(thumb);
    const tSeg = box(skin, 0.017, 0.017, 0.05, 0, 0, -0.025); tSeg.castShadow = false; thumb.add(tSeg);
    fingers[ai].push(thumb);
  }
  // gambe articolate: anca -> ginocchio -> scarpa
  const thigh: PersonRig['thigh'] = [new THREE.Group(), new THREE.Group()];
  const knee: PersonRig['knee'] = [new THREE.Group(), new THREE.Group()];
  for (const [li, s] of [[0, -1], [1, 1]] as const) {
    thigh[li].position.set(0.11 * s, -0.03, 0); hips.add(thigh[li]);
    thigh[li].add(limb(pants, 0.082, 0.42));
    knee[li].position.y = -0.42; thigh[li].add(knee[li]);
    knee[li].add(sph(pants, 0.062, 0, 0, 0));
    knee[li].add(limb(pants, 0.058, 0.42));
    const shoe = box(M.dark, 0.105, 0.07, 0.28, 0, -0.45, -0.055); knee[li].add(shoe);
    knee[li].add(box(M.whiteMatte, 0.11, 0.03, 0.29, 0, -0.495, -0.055)); // suola
  }
  return { group, hips, torso, head, shoulder, elbow, wrist, fingers, thigh, knee };
}
function poseSeated(r: PersonRig, mouseHand: boolean) {
  r.hips.position.y = 0.52;
  r.torso.rotation.x = -0.08;
  for (const li of [0, 1] as const) { r.thigh[li].rotation.x = 1.42; r.knee[li].rotation.x = -1.38; }
  for (const ai of [0, 1] as const) {
    const s = ai === 0 ? -1 : 1;
    r.shoulder[ai].rotation.set(0.85, 0, -s * 0.14);
    r.elbow[ai].rotation.x = 0.72;
    r.wrist[ai].rotation.x = -1.34;
    r.fingers[ai].forEach((f) => { f.rotation.x = -0.3; });
  }
  if (mouseHand) { // mano destra sul mouse, dita drappeggiate
    r.shoulder[1].rotation.set(0.78, 0, 0.4);
    r.elbow[1].rotation.x = 0.8;
    r.wrist[1].rotation.x = -1.25;
    r.fingers[1].forEach((f) => { f.rotation.x = -0.62; });
  }
}
function poseStanding(r: PersonRig) {
  r.hips.position.y = 0.9; r.torso.rotation.x = 0;
  for (const li of [0, 1] as const) { r.thigh[li].rotation.x = 0; r.knee[li].rotation.x = -0.04; }
  for (const ai of [0, 1] as const) {
    const s = ai === 0 ? -1 : 1;
    r.shoulder[ai].rotation.set(0.06, 0, -s * 0.1);
    r.elbow[ai].rotation.x = 0.28; r.wrist[ai].rotation.x = -0.15;
    r.fingers[ai].forEach((f) => { f.rotation.x = -0.22; });
  }
}
function buildChair(): THREE.Group {
  const c = new THREE.Group();
  const fabric = new THREE.MeshStandardMaterial({ color: 0x2b3442, roughness: 0.9 });
  const seat = box(fabric, 0.56, 0.09, 0.54, 0, 0.46, 0); c.add(seat);
  const backLow = box(fabric, 0.52, 0.42, 0.08, 0, 0.78, 0.3); backLow.rotation.x = 0.1; c.add(backLow);
  const backHigh = box(fabric, 0.5, 0.46, 0.08, 0, 1.18, 0.36); backHigh.rotation.x = 0.16; c.add(backHigh);
  c.add(box(M.dark, 0.3, 0.09, 0.07, 0, 1.46, 0.42)); // poggiatesta
  c.add(box(M.steel, 0.07, 0.55, 0.05, 0, 0.82, 0.34));
  for (const s of [-1, 1]) { // braccioli
    c.add(box(M.dark, 0.06, 0.3, 0.06, 0.31 * s, 0.6, 0.1));
    c.add(box(fabric, 0.09, 0.045, 0.34, 0.31 * s, 0.77, 0.02));
  }
  c.add(cyl(M.steel, 0.035, 0.42, 0, 0.22, 0, 10)); // pistone
  c.add(cyl(M.dark, 0.34, 0.045, 0, 0.075, 0, 20)); // base a disco
  for (let k = 0; k < 5; k++) {
    const a = k / 5 * Math.PI * 2;
    c.add(sph(M.dark, 0.045, Math.cos(a) * 0.35, 0.045, Math.sin(a) * 0.35)); // rotelle
  }
  return c;
}

function wrapText(text: string, width: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = []; let cur = '';
  for (const w of words) {
    if (cur && (cur + ' ' + w).length > width) { lines.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w;
    while (cur.length > width) { lines.push(cur.slice(0, width)); cur = cur.slice(width); }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}
type CodeLine = { text: string; kind: 'comment' | 'code' | 'log' };
function agentCodeLines(agent: Agent | undefined, idx: number, task: AgentWorkTask | undefined, market: MarketSnapshot | undefined, studyCount: number, mt5Label: string): CodeLine[] {
  const asg = nexusAssignment(idx);
  const lines: CodeLine[] = [];
  const comment = (t: string) => wrapText(t, 66).forEach((l) => lines.push({ text: `// ${l}`, kind: 'comment' }));
  comment(`${agent?.name ?? `Agente ${idx + 1}`} — ${asg.role}`);
  comment(`modello ${asg.modelLabel} · studi ${studyCount} · PnL misurato ${agent ? agent.measuredPnl.toFixed(2) : '0.00'} EUR (${agent?.measuredTrades ?? 0} trade chiusi) · MT5 ${mt5Label}`);
  const artifact = task?.artifact?.content?.trim();
  if (artifact && artifact.length > 40) {
    comment(`artifact vero del task: ${task?.artifact?.title ?? task?.title ?? ''} (${task?.artifact?.kind ?? task?.kind ?? ''})`);
    for (const raw of artifact.split('\n').slice(0, 110)) {
      const text = raw.replace(/\t/g, '  ').slice(0, 74);
      lines.push({ text, kind: text.trim().startsWith('//') || text.trim().startsWith('#') ? 'comment' : 'code' });
    }
  } else {
    const title = task?.title ?? agent?.currentTask ?? 'In attesa di task';
    lines.push({ text: 'const task = {', kind: 'code' });
    lines.push({ text: `  kind: "${task?.kind ?? '—'}", status: "${task?.status ?? agent?.status ?? 'in attesa'}",`, kind: 'code' });
    wrapText(title, 52).forEach((l, i, a) => lines.push({ text: `  ${i === 0 ? 'title: "' : '        "'}${l.replace(/"/g, "'")}${i === a.length - 1 ? '",' : ''}`, kind: 'code' }));
    if (task?.phase || task?.progressPct !== undefined) lines.push({ text: `  phase: "${task?.phase ?? '—'}", progressPct: ${task?.progressPct ?? 0},`, kind: 'code' });
    lines.push({ text: '};', kind: 'code' });
    if (market && market.price !== null) {
      lines.push({ text: `const market = { symbol: "${market.symbol}", price: ${market.price},`, kind: 'code' });
      lines.push({ text: `  change24hPct: ${(market.change24hPct ?? 0).toFixed(2)}, source: "${market.source}" };`, kind: 'code' });
    } else comment('mercato: DATA UNAVAILABLE, nessun prezzo inventato');
    const log = task?.log ?? [];
    if (log.length) { comment('log reale del task'); for (const e of log.slice(-10)) wrapText(`[${e.timestamp.slice(11, 19)}] ${e.event} ${e.detail}`, 68).forEach((l) => lines.push({ text: l, kind: 'log' })); }
    const out = task?.output ?? agent?.lastDecision;
    if (out) { comment('output / ultima decisione reale'); wrapText(out, 68).slice(0, 14).forEach((l) => lines.push({ text: l, kind: 'log' })); }
    else comment('output: NON PROVATO, nessun risultato ancora');
    if (agent?.lastStudy) { comment('ultimo studio'); wrapText(agent.lastStudy, 68).slice(0, 6).forEach((l) => lines.push({ text: l, kind: 'log' })); }
    for (const p of (task?.proof ?? []).slice(0, 5)) wrapText(`proof: ${p}`, 68).forEach((l) => lines.push({ text: l, kind: 'log' }));
    for (const s of (task?.sources ?? []).slice(0, 4)) wrapText(`fonte: ${s.title}`, 68).forEach((l) => lines.push({ text: l, kind: 'log' }));
    if (task?.error) { comment('errore reale'); wrapText(task.error, 68).slice(0, 5).forEach((l) => lines.push({ text: l, kind: 'log' })); }
  }
  lines.push({ text: '// — fine file, continua a lavorare —', kind: 'comment' });
  return lines;
}
interface LiveScreen { pos: THREE.Vector3; nextDraw: number; draw: (t: number) => void; interval: number; idx: number; update: (a: Agent|undefined, t: AgentWorkTask|undefined, m: MarketSnapshot|undefined, sc: number, mt5: string) => void; }
function makeLiveScreen(agent: Agent | undefined, idx: number, task: AgentWorkTask | undefined, market: MarketSnapshot | undefined, studyCount: number, mt5Label: string, mobile: boolean, pos: THREE.Vector3): { material: THREE.MeshBasicMaterial; screen: LiveScreen } {
  const W = mobile ? 768 : 1024, H = mobile ? 432 : 576;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const x = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 2; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
  let lines = agentCodeLines(agent, idx, task, market, studyCount, mt5Label);
  let cum: number[] = []; let total = 0;
  const rebuildCum = () => { cum = []; total = 0; for (const l of lines) { total += l.text.length + 1; cum.push(total); } };
  rebuildCum();
  let working = task?.status === 'IN_CORSO' || agent?.status === 'attivo';
  let speed = working ? 30 : 9; // caratteri al secondo digitati a schermo
  let progress = total * (0.35 + ((idx * 37) % 50) / 100); // fasi diverse, schermo mai vuoto
  let lastT = -1;
  const asg = nexusAssignment(idx);
  let fileName = task?.artifact ? `${(task.artifact.title || 'artifact').slice(0, 30)}` : `${(agent?.name ?? `agente-${idx + 1}`).toLowerCase().replace(/\s+/g, '-')}-task.ts`;
  const drawCode = (text: string, px: number, py: number, kind: CodeLine['kind']) => {
    if (kind === 'comment') { x.fillStyle = '#6f9e7a'; x.fillText(text, px, py); return; }
    if (kind === 'log') { x.fillStyle = '#a8c8e8'; x.fillText(text, px, py); return; }
    const re = /("(?:[^"\\]|\\.)*")|\b(const|let|var|function|return|if|else|await|async|new|true|false|null|import|from|export)\b|(\b\d+(?:\.\d+)?\b)/g;
    let last = 0, cx = px, m: RegExpExecArray | null;
    const put = (seg: string, color: string) => { if (!seg) return; x.fillStyle = color; x.fillText(seg, cx, py); cx += x.measureText(seg).width; };
    while ((m = re.exec(text))) { put(text.slice(last, m.index), '#d7e6f7'); put(m[0], m[1] ? '#e8b26a' : m[2] ? '#7ab8ff' : '#5fe3c0'); last = m.index + m[0].length; }
    put(text.slice(last), '#d7e6f7');
  };
  const draw = (t: number) => {
    if (lastT >= 0) progress = working ? (progress + Math.min(0.5, t - lastT) * speed) % total : total * 0.985;
    lastT = t;
    // riga corrente + colonna dal progresso di digitazione (stream ciclico, scroll)
    let li = cum.findIndex((c) => progress < c); if (li < 0) li = lines.length - 1;
    const lineStart = li === 0 ? 0 : cum[li - 1];
    const col = Math.floor(progress - lineStart);
    x.fillStyle = '#0a1424'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#101f38'; x.fillRect(0, 0, W, 52);
    x.fillStyle = '#39d5ff'; x.font = `bold ${mobile ? 19 : 23}px sans-serif`;
    x.fillText((agent?.name ?? `Agente ${idx + 1}`).slice(0, 24), 16, 34);
    x.fillStyle = '#8fb8d8'; x.font = `${mobile ? 15 : 18}px monospace`;
    x.fillText(fileName.slice(0, 34), mobile ? 250 : 330, 34);
    x.fillStyle = task?.status === 'IN_CORSO' ? '#2ecc71' : task?.status === 'FALLITO' ? '#e74c3c' : '#f39c12';
    x.beginPath(); x.arc(W - 150, 27, 8, 0, 7); x.fill();
    x.fillStyle = '#ffffff'; x.font = `bold ${mobile ? 15 : 18}px sans-serif`;
    x.fillText(task?.status ?? agent?.status ?? 'in attesa', W - 134, 34);
    const fontPx = mobile ? 19 : 22, lineH = mobile ? 27 : 31;
    x.font = `${fontPx}px ui-monospace, Menlo, Consolas, monospace`;
    const rows = Math.floor((H - 52 - 44) / lineH);
    const first = li - rows + 1;
    for (let r = 0; r < rows; r++) {
      const gi = first + r; const wrapped = ((gi % lines.length) + lines.length) % lines.length;
      const line = lines[wrapped];
      const py = 52 + (r + 1) * lineH - 7;
      if (r === rows - 1) { x.fillStyle = 'rgba(57,213,255,.10)'; x.fillRect(0, py - fontPx - 3, W, lineH); }
      x.fillStyle = '#47617f'; x.textAlign = 'right'; x.fillText(String(wrapped + 1), 52, py); x.textAlign = 'left';
      const shown = r === rows - 1 ? line.text.slice(0, col) : line.text;
      drawCode(shown, 66, py, line.kind);
      if (r === rows - 1 && Math.floor(t * 1.9) % 2 === 0) { // cursore lampeggiante
        const cw = x.measureText(shown).width;
        x.fillStyle = '#39d5ff'; x.fillRect(66 + cw + 2, py - fontPx + 3, mobile ? 9 : 11, fontPx + 3);
      }
    }
    x.fillStyle = '#0e2c52'; x.fillRect(0, H - 42, W, 42);
    x.fillStyle = '#cfe8ff'; x.font = `bold ${mobile ? 15 : 18}px sans-serif`;
    const foot = market && market.price !== null
      ? `${market.symbol} ${market.price}  ${(market.change24hPct ?? 0) >= 0 ? '+' : ''}${(market.change24hPct ?? 0).toFixed(2)}% 24h · ${market.source} ${market.timestamp.slice(11, 19)} UTC · MT5 ${mt5Label} · ${asg.modelLabel}`
      : `MERCATO DATA UNAVAILABLE · MT5 ${mt5Label} · ${asg.modelLabel}`;
    x.fillText(foot.slice(0, mobile ? 62 : 84), 16, H - 15);
    tex.needsUpdate = true;
  };
  draw(0); lastT = -1;
  const screen: LiveScreen = { pos, nextDraw: Math.random() * 0.4, draw, interval: working ? 0.16 : 0.4, idx,
    update: (a, tk, mk, sc, mt5) => {
      agent = a; task = tk; market = mk; mt5Label = mt5;
      lines = agentCodeLines(agent, idx, task, market, sc, mt5Label); rebuildCum();
      working = task?.status === 'IN_CORSO' || agent?.status === 'attivo';
      speed = working ? 30 : 9; screen.interval = working ? 0.16 : 0.4;
      fileName = task?.artifact ? `${(task.artifact.title || 'artifact').slice(0, 30)}` : `${(agent?.name ?? `agente-${idx + 1}`).toLowerCase().replace(/\s+/g, '-')}-task.ts`;
      progress = Math.min(progress, Math.max(0, total - 1)); screen.nextDraw = 0;
    } };
  return { material: new THREE.MeshBasicMaterial({ map: tex }), screen };
}
const marketTexCache = new Map<string, THREE.CanvasTexture>();
function marketScreenTexture(market: MarketSnapshot | undefined, mt5Label: string): THREE.CanvasTexture {
  const key = market ? `${market.symbol}|${market.timestamp}|${market.price}` : 'none';
  const hit = marketTexCache.get(key); if (hit) return hit;
  const tex = canvasTex(512, 320, (x) => {
    x.fillStyle = '#081426'; x.fillRect(0, 0, 512, 320);
    if (!market || market.price === null) {
      x.fillStyle = '#f39c12'; x.font = 'bold 26px sans-serif'; x.fillText('DATA UNAVAILABLE', 24, 70);
      x.fillStyle = '#8fb8d8'; x.font = '17px sans-serif';
      x.fillText(`nessun prezzo inventato · MT5 ${mt5Label}`, 24, 104); return;
    }
    x.fillStyle = '#10294d'; x.fillRect(0, 0, 512, 56);
    x.fillStyle = '#ffffff'; x.font = 'bold 27px sans-serif'; x.fillText(`${market.symbol} ${market.price}`, 18, 38);
    x.fillStyle = (market.change24hPct ?? 0) >= 0 ? '#2ecc71' : '#e74c3c'; x.font = 'bold 22px sans-serif'; x.textAlign = 'right';
    x.fillText(`${(market.change24hPct ?? 0) >= 0 ? '+' : ''}${(market.change24hPct ?? 0).toFixed(2)}%`, 494, 38); x.textAlign = 'left';
    const candles = (market.candles ?? []).slice(-42);
    if (candles.length > 2) {
      const mn = Math.min(...candles.map((c) => c.low)), mx = Math.max(...candles.map((c) => c.high)), rg = mx - mn || 1;
      const bw = 468 / candles.length;
      candles.forEach((c, i) => {
        const px = 22 + i * bw, up = c.close >= c.open;
        const yO = 292 - ((c.open - mn) / rg) * 208, yC = 292 - ((c.close - mn) / rg) * 208;
        const yH = 292 - ((c.high - mn) / rg) * 208, yL = 292 - ((c.low - mn) / rg) * 208;
        x.strokeStyle = x.fillStyle = up ? '#2ecc71' : '#e74c3c';
        x.beginPath(); x.moveTo(px + bw / 2, yH); x.lineTo(px + bw / 2, yL); x.stroke();
        x.fillRect(px + 1, Math.min(yO, yC), bw - 2, Math.max(2, Math.abs(yC - yO)));
      });
    } else {
      const pts = (market.recentPrices ?? []).slice(-60);
      if (pts.length > 2) {
        const mn = Math.min(...pts), mx = Math.max(...pts), rg = mx - mn || 1;
        x.strokeStyle = '#f3d27a'; x.lineWidth = 2.5; x.beginPath();
        pts.forEach((v, i) => { const px = 22 + i * (468 / (pts.length - 1)), py = 292 - ((v - mn) / rg) * 208; i ? x.lineTo(px, py) : x.moveTo(px, py); });
        x.stroke();
      } else { x.fillStyle = '#f39c12'; x.font = 'bold 20px sans-serif'; x.fillText('SERIE PREZZI NON DISPONIBILE', 24, 120); }
    }
    x.fillStyle = '#8fb8d8'; x.font = '15px sans-serif';
    x.fillText(`fonte ${market.source} · ${market.timestamp.slice(11, 19)} UTC · MT5 ${mt5Label}`, 18, 314);
  });
  if (marketTexCache.size > 40) { const old = marketTexCache.keys().next().value; if (old) { marketTexCache.get(old)?.dispose(); marketTexCache.delete(old); } }
  marketTexCache.set(key, tex);
  return tex;
}
function logScreenTexture(agent: Agent | undefined, task: AgentWorkTask | undefined): THREE.CanvasTexture {
  return canvasTex(512, 320, (x) => {
    x.fillStyle = '#0a101c'; x.fillRect(0, 0, 512, 320);
    x.fillStyle = '#13273f'; x.fillRect(0, 0, 512, 44);
    x.fillStyle = '#39d5ff'; x.font = 'bold 19px monospace';
    x.fillText(`OUTPUT · ${(agent?.name ?? 'NESSUN AGENTE').slice(0, 22)}`, 16, 29);
    x.font = '16px monospace';
    const rows: Array<[string, string]> = [];
    if (!agent) rows.push(['NESSUN AGENTE ASSEGNATO', '#f39c12'], ['postazione libera, nessun dato', '#8fb8d8']);
    else {
      rows.push([`stato ${task?.status ?? agent.status} · ${task?.kind ?? agent.department}`, '#ffffff']);
      for (const e of (task?.log ?? []).slice(-5)) wrapText(`[${e.timestamp.slice(11, 19)}] ${e.event} ${e.detail}`, 46).forEach((l) => rows.push([l, '#7fd8a8']));
      const out = task?.output ?? agent.lastDecision;
      if (out) wrapText(out, 46).slice(0, 6).forEach((l) => rows.push([l, '#a8c8e8']));
      else rows.push(['output NON PROVATO', '#f39c12']);
      for (const p of (task?.proof ?? []).slice(0, 3)) wrapText(`proof: ${p}`, 46).forEach((l) => rows.push([l, '#f3d27a']));
    }
    rows.slice(0, 11).forEach(([l, c], i) => { x.fillStyle = c; x.fillText(l.slice(0, 48), 16, 74 + i * 23); });
  });
}
let keyboardTex: THREE.CanvasTexture | null = null;
function keyboardTexture(): THREE.CanvasTexture {
  if (keyboardTex) return keyboardTex;
  keyboardTex = canvasTex(1024, 384, (x) => {
    x.fillStyle = '#161c26'; x.fillRect(0, 0, 1024, 384);
    const rows = ['`1234567890-=', 'QWERTYUIOP[]', "ASDFGHJKL;'", 'ZXCVBNM,./', ''];
    rows.forEach((row, r) => {
      const y = 18 + r * 72, indent = r * 26;
      if (r === 4) { // barra spazio + tasti funzione
        const keys: Array<[string, number]> = [['CTRL', 110], ['ALT', 90], ['', 430], ['ALT', 90], ['CTRL', 110]];
        let kx = 18;
        for (const [label, kw] of keys) {
          x.fillStyle = '#242e3e'; x.beginPath(); x.roundRect(kx, y, kw, 58, 9); x.fill();
          x.fillStyle = '#cfe0f2'; x.font = 'bold 24px sans-serif'; x.textAlign = 'center'; x.fillText(label, kx + kw / 2, y + 38); kx += kw + 14;
        }
        x.textAlign = 'left'; return;
      }
      [...row].forEach((ch, i) => {
        const kx = 18 + indent + i * 74;
        x.fillStyle = (r === 2 && 'ASDFJKL'.includes(ch)) ? '#2c3a50' : '#242e3e';
        x.beginPath(); x.roundRect(kx, y, 62, 58, 9); x.fill();
        x.fillStyle = '#e6f0fa'; x.font = 'bold 27px sans-serif'; x.textAlign = 'center'; x.fillText(ch, kx + 31, y + 39);
      });
      x.textAlign = 'left';
    });
    x.fillStyle = '#39d5ff'; x.beginPath(); x.arc(982, 34, 7, 0, 7); x.fill();
  });
  keyboardTex.anisotropy = 4;
  return keyboardTex;
}

export function buildPhotoScene(opts: { mobile: boolean; agents: Agent[]; markets?: MarketSnapshot[]; workTasks?: AgentWorkTask[]; studies?: StudyRecord[]; paperTrades?: PaperTrade[]; mt5Label?: string }): PhotoSceneRefs {
  const { mobile, agents } = opts;
  const markets = opts.markets ?? []; const workTasks = opts.workTasks ?? [];
  const studies = opts.studies ?? []; void (opts.paperTrades ?? []);
  const g = new THREE.Group(); g.name = 'centramind-photo-scene';
  const plantLods: Array<{ pos: THREE.Vector3; leaves: THREE.Object3D[] }> = [];
  const colliders: PhotoSceneRefs['colliders'] = [];
  const anim: Array<(t: number, camPos?: THREE.Vector3) => void> = [];

  // --- Glass dome over the front half (sea/sky backdrop, NO pasted photo) ---
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(46, mobile ? 28 : 44, mobile ? 16 : 24, 0, Math.PI * 2, 0, Math.PI * 0.52),
    M.glass,
  );
  dome.scale.set(0.98, 0.72, 0.92); dome.position.set(0, 2.5, -12); g.add(dome);
  for (let i = 0; i < (mobile ? 9 : 15); i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(45.2, 0.045, 6, mobile ? 28 : 44, Math.PI * 0.54), new THREE.MeshStandardMaterial({ color: 0x2b3a46, transparent: true, opacity: 0.55, roughness: 0.35, metalness: 0.6 }));
    rib.scale.set(0.98, 0.72, 1); rib.position.set(0, 2.5, -12);
    rib.rotation.y = (i / (mobile ? 8 : 14)) * Math.PI; rib.rotation.z = Math.PI * 0.48;
    // orient arc over the top: rotate so arc spans front-back / side-side
    rib.rotation.set(0, (i / (mobile ? 8 : 14)) * Math.PI, 0);
    rib.geometry = new THREE.TorusGeometry(45.2, 0.07, 6, mobile ? 28 : 44, Math.PI);
    rib.scale.set(0.98, 0.72, 0.92);
    g.add(rib);
  }
  for (const [r, y] of [[38, 16], [29, 23], [17, 28.5]] as const) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 6, mobile ? 36 : 56), new THREE.MeshStandardMaterial({ color: 0x2b3a46, transparent: true, opacity: 0.5, roughness: 0.35, metalness: 0.6 }));
    ring.rotation.x = Math.PI / 2; ring.scale.set(0.98, 0.92, 1); ring.position.set(0, y, -12); g.add(ring);
  }

  // --- Curved balcony levels (left + back), glass rails, desks on levels ---
  let balconyCount = 0;
  const balcony = (cx: number, cz: number, r: number, y: number, start: number, len: number) => {
    balconyCount++;
    // Balcone vero ad anello (fascia calpestabile 8,5 m), non disco pieno:
    // settore anulare estruso, fascia bianca + pavimento legno come foto.
    const band = (rOut: number, depth: number, mat: THREE.Material, yOff: number) => {
      const shape = new THREE.Shape(); const seg = mobile ? 24 : 40; const rIn = rOut - 8.5;
      for (let i = 0; i <= seg; i++) { const a = start + (i / seg) * len; const px = Math.sin(a) * rOut, py = Math.cos(a) * rOut; i ? shape.lineTo(px, py) : shape.moveTo(px, py); }
      for (let i = seg; i >= 0; i--) { const a = start + (i / seg) * len; shape.lineTo(Math.sin(a) * rIn, Math.cos(a) * rIn); }
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = Math.PI / 2; mesh.position.set(cx, y + yOff, cz);
      mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); return mesh;
    };
    band(r, 1.7, M.white, 0.55);
    band(r - 0.12, 0.1, M.woodLight, 0.35);
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(r - 8.35, r - 8.35, 1.05, mobile ? 28 : 44, 1, true, start, len), M.glassRail);
    rail.position.set(cx, y + 1.1, cz); g.add(rail);
    const hand = new THREE.Mesh(new THREE.TorusGeometry(r - 8.35, 0.05, 6, mobile ? 32 : 52, len), M.gold);
    hand.rotation.x = Math.PI / 2; hand.rotation.z = -start; hand.position.set(cx, y + 1.65, cz); g.add(hand);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(r - 8.5, 0.09, 6, mobile ? 32 : 52, len), M.gold);
    edge.rotation.x = Math.PI / 2; edge.rotation.z = -start; edge.position.set(cx, y - 0.1, cz); g.add(edge);
    // Profilo LED sottile sul bordo anello: livelli distinti da lontano.
    const ledEdge = new THREE.Mesh(new THREE.TorusGeometry(r - 8.42, 0.035, 5, mobile ? 32 : 52, len), M.stairLed);
    ledEdge.rotation.x = Math.PI / 2; ledEdge.rotation.z = -start; ledEdge.position.set(cx, y + 0.38, cz); g.add(ledEdge);
  };
  // left sweeping levels
  balcony(-58, 6, 34, 7, -0.5, 2.05);
  balcony(-60, 4, 36, 14, -0.45, 2.25);
  balcony(-62, 2, 40, 21, -0.4, 2.5);
  // back-right levels
  balcony(58, 34, 36, 7.5, 2.2, 2.9);
  balcony(60, 36, 38, 15, 2.25, 2.9);
  balcony(62, 38, 40, 22.5, 2.3, 2.9);
  for (const [cx2, cz2, r2, y2, st2, ln2] of [[-58,6,34,7,-0.5,2.05],[-60,4,36,14,-0.45,2.25],[58,34,36,7.5,2.2,2.9],[60,36,38,15,2.25,2.9]] as const) {
    for (let i = 0; i <= 5; i++) { const a = st2 + (i / 5) * ln2; const px = cx2 + Math.sin(a) * (r2 - 4), pz = cz2 + Math.cos(a) * (r2 - 4);
      if (Math.abs(px) < 44 && Math.abs(pz) < 49) { g.add(cyl(M.white, 0.42, y2, px, y2 / 2, pz, 12)); } }
  }
  // columns under balconies
  for (const [x, z, h] of [[-38, -16, 21], [-40, 8, 21], [-36, 28, 14], [38, 22, 22.5], [34, 40, 15], [-20, -30, 14], [24, -34, 7.5]] as const) {
    g.add(cyl(M.white, 0.55, h, x, h / 2, z, 16));
    colliders.push({ x, z, r: 1 });
  }

  // --- Scale dritte allineate SALIBILI + scale mobili (geometria nexusAurelia:
  // stessi numeri della superficie camminabile, alzata 0,175 pedata 0,30) ---
  const totalSteps = STAIR_FLIGHTS.reduce((n, f) => n + f.steps, 0);
  // Pedata chiara / alzata scura / LED bordo: 3 istanze, stessi numeri camminabili.
  const stepInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M.stairTread, totalSteps);
  const riserInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M.stairRiser, totalSteps);
  const ledInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M.stairLed, totalSteps);
  const dummy = new THREE.Object3D(); let si = 0;
  for (const f of STAIR_FLIGHTS) {
    const dir = Math.sign(f.zEnd - f.zStart);
    for (let i = 0; i < f.steps; i++) {
      const t = (i + 0.5) / f.steps;
      const topY = f.yStart + (f.yEnd - f.yStart) * ((i + 1) / f.steps);
      const cz2 = f.zStart + (f.zEnd - f.zStart) * t;
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(f.x, topY - 0.045, cz2);
      dummy.scale.set(f.width, 0.09, STEP_TREAD + 0.04);
      dummy.updateMatrix(); stepInst.setMatrixAt(si, dummy.matrix);
      // Alzata verticale scura sul fronte del gradino (contrasto immediato).
      dummy.position.set(f.x, topY - STEP_RISE / 2, cz2 - dir * (STEP_TREAD / 2));
      dummy.scale.set(f.width, STEP_RISE, 0.035);
      dummy.updateMatrix(); riserInst.setMatrixAt(si, dummy.matrix);
      // Profilo LED sottile sul bordo pedata.
      dummy.position.set(f.x, topY + 0.012, cz2 - dir * (STEP_TREAD / 2 - 0.02));
      dummy.scale.set(f.width, 0.025, 0.04);
      dummy.updateMatrix(); ledInst.setMatrixAt(si, dummy.matrix);
      si++;
    }
    dummy.scale.set(1, 1, 1);
    // Piano inclinato invisibile di collisione: stessa rampa dei gradini e
    // della superficie camminabile nexusAurelia (niente salti/affondamenti).
    {
      const run0 = Math.abs(f.zEnd - f.zStart), rise0 = f.yEnd - f.yStart;
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(f.width, 0.05, Math.hypot(run0, rise0)),
        new THREE.MeshBasicMaterial({ visible: false }));
      ramp.name = `rampa-collisione-${f.id}`;
      ramp.position.set(f.x, (f.yStart + f.yEnd) / 2, (f.zStart + f.zEnd) / 2);
      ramp.rotation.x = Math.atan2(rise0, run0) * dir;
      g.add(ramp);
    }
    // cosciali + parapetti vetro + corrimano oro lungo la rampa
    const run = Math.abs(f.zEnd - f.zStart), rise = f.yEnd - f.yStart;
    const len = Math.hypot(run, rise), ang = Math.atan2(rise, run) * dir;
    for (const side of [-1, 1]) {
      const stringer = box(M.white, 0.18, 0.55, len, f.x + side * (f.width / 2 + 0.09), (f.yStart + f.yEnd) / 2 - 0.32, (f.zStart + f.zEnd) / 2);
      stringer.rotation.x = ang; g.add(stringer);
      const railGlass = box(M.glassRail, 0.06, 0.95, len, f.x + side * (f.width / 2 + 0.05), (f.yStart + f.yEnd) / 2 + 0.5, (f.zStart + f.zEnd) / 2);
      railGlass.rotation.x = ang; g.add(railGlass);
      const hand = box(M.darkMetal, 0.09, 0.07, len, f.x + side * (f.width / 2 + 0.05), (f.yStart + f.yEnd) / 2 + 1.0, (f.zStart + f.zEnd) / 2);
      hand.rotation.x = ang; g.add(hand);
      // Montanti metallo del corrimano, ancorati ai gradini veri.
      for (let pi = 0; pi <= 4; pi++) {
        const pt = pi / 4;
        g.add(box(M.darkMetal, 0.055, 1.0, 0.055,
          f.x + side * (f.width / 2 + 0.05),
          f.yStart + (f.yEnd - f.yStart) * pt + 0.5,
          f.zStart + (f.zEnd - f.zStart) * pt));
      }
    }
    // pianerottoli piatti alle estremità, a filo dei piani balcone
    g.add(box(M.woodLight, f.width + 0.6, 0.22, 1.6, f.x, f.yStart - 0.11, f.zStart - dir * 0.8));
    g.add(box(M.woodLight, f.width + 0.6, 0.22, 1.6, f.x, f.yEnd - 0.11, f.zEnd + dir * 0.8));
    if (f.escalator) { // gradini mobili: striscia luminosa animata sul corrimano
      const strip = box(new THREE.MeshBasicMaterial({ color: 0x39d5ff }), 0.08, 0.05, len, f.x, (f.yStart + f.yEnd) / 2 + 0.06, (f.zStart + f.zEnd) / 2);
      strip.rotation.x = ang; g.add(strip);
    }
  }
  stepInst.count = riserInst.count = ledInst.count = si;
  stepInst.castShadow = stepInst.receiveShadow = true; riserInst.receiveShadow = true;
  g.add(stepInst); g.add(riserInst); g.add(ledInst);
  for (const w of WALKWAYS) { // passerelle piatte scala mobile -> balcone
    g.add(box(M.woodLight, w.x1 - w.x0, 0.24, w.z1 - w.z0, (w.x0 + w.x1) / 2, w.y - 0.12, (w.z0 + w.z1) / 2));
    g.add(box(M.glassRail, w.x1 - w.x0, 0.95, 0.06, (w.x0 + w.x1) / 2, w.y + 0.48, w.z0));
    g.add(box(M.glassRail, w.x1 - w.x0, 0.95, 0.06, (w.x0 + w.x1) / 2, w.y + 0.48, w.z1));
  }

  // --- Waterfalls, rock walls, koi ponds, bridge ---
  const fallsTex = fallsTexture();
  const fallsMat = new THREE.MeshBasicMaterial({ map: fallsTex, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false, color: 0xeaf7ff });
  let waterfallCount = 0;
  const waterfall = (x: number, z: number, w: number, h: number, ry: number) => {
    waterfallCount++;
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMats = [0x6e6252, 0x7d7160, 0x5d5346].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, flatShading: true }));
    for (let ri2 = 0; ri2 < 26; ri2++) {
      const col = (ri2 % 5) - 2, row = Math.floor(ri2 / 5);
      const rw = new THREE.Mesh(rockGeo, rockMats[ri2 % 3]);
      const rs = 0.9 + ((ri2 * 37) % 10) / 9;
      rw.scale.set(rs * 1.35, rs * 0.95, rs);
      rw.position.set(
        x + Math.cos(ry) * col * w * 0.19 + Math.sin(ry) * (((ri2 * 29) % 7) - 3) * 0.22,
        0.7 + row * h * 0.19,
        z - Math.sin(ry) * col * w * 0.19 + Math.cos(ry) * (((ri2 * 29) % 7) - 3) * 0.22);
      rw.rotation.set(ri2 * 1.7, ri2 * 2.3, ri2 * 0.9); rw.castShadow = rw.receiveShadow = true; g.add(rw);
    }
    for (let gi = 0; gi < 22; gi++) { const side = gi % 2 ? 1 : -1; const gr = sph(M.leaf, 0.30 + (gi % 3) * 0.10, x + Math.cos(ry) * side * w * (0.34 + (gi % 3) * 0.05), 0.8 + (gi % 5) * h * 0.20, z - Math.sin(ry) * side * w * 0.38 + 0.8, 1.25, 0.55, 0.65); g.add(gr); }
    const foam = cyl(new THREE.MeshBasicMaterial({ color: 0xeafcff, transparent: true, opacity: 0.75 }), w * 0.42, 0.08, x + Math.sin(ry) * 2.2, 0.32, z + Math.cos(ry) * 2.2, 22); foam.scale.z *= 0.55; g.add(foam);
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.82, h), fallsMat);
    fall.position.set(x + Math.sin(ry) * 2.1, h / 2 + 0.4, z + Math.cos(ry) * 2.1); fall.rotation.y = ry; g.add(fall);
    const fall2 = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.5, h * 0.92), fallsMat);
    fall2.position.set(x + Math.sin(ry) * 2.45, h / 2 + 0.3, z + Math.cos(ry) * 2.45); fall2.rotation.y = ry + 0.12; g.add(fall2);
    // Particelle soft SOLO vicino al salto: schizzi leggeri, LOD distanza.
    {
      const N = mobile ? 60 : 120;
      const pos = new Float32Array(N * 3); const seed = new Float32Array(N);
      for (let i = 0; i < N; i++) seed[i] = (i * 0.618) % 1;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({
        color: 0xeafcff, size: 0.14, transparent: true, opacity: 0.55,
        depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
      }));
      pts.position.set(x + Math.sin(ry) * 2.3, 0, z + Math.cos(ry) * 2.3);
      pts.rotation.y = ry; g.add(pts);
      const base = new THREE.Vector3(pts.position.x, 0.4, pts.position.z);
      anim.push((t, camPos) => {
        pts.visible = !camPos || camPos.distanceTo(base) < 38;
        if (!pts.visible) return;
        for (let i = 0; i < N; i++) {
          const ph = (seed[i] + t * 0.9) % 1;
          pos[i * 3] = (seed[(i + 7) % N] - 0.5) * w * 0.7;
          pos[i * 3 + 1] = 0.35 + Math.sin(ph * Math.PI) * (0.5 + seed[i] * 0.9);
          pos[i * 3 + 2] = ph * 1.1;
        }
        geo.attributes.position.needsUpdate = true;
      });
    }
    const pond = cyl(makeWaterMaterial(0.5, 0.5), w * 0.95, 0.22, x + Math.sin(ry) * 5.2, 0.12, z + Math.cos(ry) * 5.2, 26);
    pond.scale.z *= 0.62; g.add(pond);
    colliders.push({ x: pond.position.x, z: pond.position.z, r: w * 0.72 });
    // koi
    for (let i = 0; i < (mobile ? 4 : 8); i++) {
      const koi = sph(new THREE.MeshStandardMaterial({ color: i % 2 ? 0xff7b33 : 0xffffff, roughness: 0.5 }), 0.16,
        pond.position.x + Math.sin(i * 2.4) * w * 0.45, 0.26, pond.position.z + Math.cos(i * 1.9) * w * 0.24, 1.9, 0.45, 0.7);
      g.add(koi);
      anim.push((t) => { koi.position.x = pond.position.x + Math.sin(t * 0.35 + i * 2.4) * w * 0.48; koi.rotation.y = Math.cos(t * 0.35 + i * 2.4) * 1.2; });
    }
  };
  waterfall(15, -22, 7, 10, 0.25);
  waterfall(20, -8, 6, 8, 0.35);
  waterfall(24, 6, 5.5, 6, 0.45);
  anim.push((t) => { fallsTex.offset.y = -(t * 0.55 % 1); });
  // wooden bridge over central pond
  const bridge = new THREE.Group();
  for (let i = 0; i < 9; i++) bridge.add(box(M.wood, 2.4, 0.16, 0.95, 0, Math.sin(i / 8 * Math.PI) * 0.75, -4 + i));
  for (const s of [-1, 1]) bridge.add(box(M.wood, 0.12, 0.12, 8.6, 1.15 * s, 1.05, 0));
  bridge.position.set(18, 0.25, 20); bridge.rotation.y = 0.9; g.add(bridge);
  // rocks + tropical plants (instanced)
  const rockInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.7, 0), M.rock, mobile ? 36 : 70);
  for (let i = 0; i < rockInst.count; i++) {
    const a = i * 2.399; const zone = i % 3;
    const cx = zone === 0 ? 14 : zone === 1 ? 20 : 26; const cz = zone === 0 ? -16 : zone === 1 ? 2 : 18;
    dummy.position.set(cx + Math.cos(a) * (4 + (i % 7)), 0.3, cz + Math.sin(a) * (3 + (i % 5)));
    dummy.rotation.set(i, i * 1.7, i * 0.6); const s = 0.32 + (i % 5) * 0.22; dummy.scale.set(s, s * 0.75, s);
    dummy.updateMatrix(); rockInst.setMatrixAt(i, dummy.matrix);
  }
  dummy.scale.set(1, 1, 1); rockInst.castShadow = true; g.add(rockInst);
  const plant = (x: number, z: number, s = 1) => {
    const p = new THREE.Group();
    // palma vera: tronco segmentato inclinato + fronde lunghe cadenti
    let px = 0; const lean = 0.16 * s;
    for (let i = 0; i < 5; i++) { const seg = cyl(M.trunk, (0.13 - i * 0.014) * s, 0.85 * s, px, (0.42 + i * 0.8) * s, 0, 8); seg.rotation.z = -0.1; p.add(seg); px += lean * 0.55; }
    const topY = 4.35 * s;
    for (let i = 0; i < (mobile ? 7 : 11); i++) {
      const a = i / (mobile ? 7 : 11) * Math.PI * 2;
      for (let j = 0; j < 3; j++) {
        const d = (0.55 + j * 0.75) * s;
        const leaf = sph(j % 2 ? M.leaf : M.leaf2, 0.5 * s, px + Math.cos(a) * d, topY + (0.42 - j * j * 0.22) * s, Math.sin(a) * d, 1.9 - j * 0.35, 0.1, 0.34);
        leaf.rotation.y = -a; leaf.rotation.z = Math.cos(a) * (0.25 + j * 0.3); leaf.rotation.x = -Math.sin(a) * (0.25 + j * 0.3);
        p.add(leaf);
      }
    }
    p.add(sph(M.trunk, 0.16 * s, px, topY - 0.12 * s, 0));
    p.position.set(x, 0, z); g.add(p);
    plantLods.push({ pos: new THREE.Vector3(x, 2, z), leaves: p.children.filter((c) => c !== p.children[0]) });
  };
  const plantSpots: Array<[number, number, number]> = [[-34, -24, 1.2], [-32, 10, 1.0], [-24, 30, 0.9], [30, 30, 0.9], [28, 2, 1.1], [36, -14, 1.2], [38, 24, 1.0], [-38, 32, 1.0], [12, -36, 1.1], [-14, -34, 1.1], [40, -30, 1.0], [-40, -34, 1.0]];
  plantSpots.slice(0, mobile ? 8 : 12).forEach(([x, z, s]) => plant(x, z, s));

  // --- Glass pods ---
  let podCount = 0;
  const pod = (x: number, y: number, z: number, r: number) => {
    podCount++;
    const domePod = new THREE.Mesh(new THREE.CylinderGeometry(r, r, r * 0.95, mobile ? 20 : 30, 1, true), M.glass);
    domePod.position.set(x, y + r * 0.48, z); g.add(domePod);
    for (let mi = 0; mi < 8; mi++) { const ma = mi / 8 * Math.PI * 2; g.add(box(M.darkMetal, 0.07, r * 0.95, 0.07, x + Math.cos(ma) * r, y + r * 0.48, z + Math.sin(ma) * r)); }
    const podTop = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 6, 36), M.white);
    podTop.rotation.x = Math.PI / 2; podTop.position.set(x, y + r * 0.96, z); g.add(podTop);
    g.add(cyl(M.white, r * 0.96, 0.3, x, y + 0.05, z, 26));
    g.add(cyl(M.woodLight, r * 0.42, 0.12, x, y + 0.85, z, 20));
    g.add(cyl(M.steel, 0.09, 0.8, x, y + 0.45, z, 10));
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      g.add(box(M.sofa, 0.62, 0.85, 0.62, x + Math.cos(a) * r * 0.66, y + 0.62, z + Math.sin(a) * r * 0.66, -a));
    }
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.99, 0.06, 6, 36), M.gold);
    rim.rotation.x = Math.PI / 2; rim.position.set(x, y + 0.22, z); g.add(rim);
    if (y < 1) colliders.push({ x, z, r: r * 0.95 });
  };
  pod(-11, 0.15, 7, 3.8); pod(-17, 0.15, -6, 3.3); pod(7, 0.15, 11, 3.1); pod(-24, 14.4, 18, 3.2);

  // --- Pool + lounge right side ---
  const poolDeck = box(M.woodLight, 20, 0.5, 11, 31, 0.25, -30); g.add(poolDeck);
  const poolWater = box(makeWaterMaterial(0.5, 0.5, 0x0a6d8f, 0x3fc3d4), 17.5, 0.32, 8.4, 31, 0.56, -30);
  poolWater.castShadow = false;
  g.add(poolWater);
  colliders.push({ x: 31, z: -30, r: 7.5 });
  for (let i = 0; i < 4; i++) {
    g.add(box(M.sofa, 2.1, 0.35, 0.85, 23.5 + i * 4.6, 0.72, -37.2));
    const back = box(M.sofa, 2.1, 0.8, 0.22, 23.5 + i * 4.6, 1.05, -37.65); back.rotation.x = -0.35; g.add(back);
  }
  // lounge sofas + bar back-right
  const sofaSet = (x: number, z: number, ry: number) => {
    const s = new THREE.Group();
    s.add(box(M.sofa, 4.6, 0.65, 1.5, 0, 0.5, 0)); s.add(box(M.sofa, 4.6, 1, 0.35, 0, 1.05, 0.62));
    s.add(box(M.sofaBlue, 1.5, 0.65, 3.2, -2.9, 0.5, -0.8)); s.add(box(M.sofaBlue, 0.35, 1, 3.2, -3.6, 1.05, -0.8));
    s.add(cyl(M.wood, 0.85, 0.14, -0.6, 0.48, -1.9, 20)); s.add(cyl(M.dark, 0.09, 0.45, -0.6, 0.22, -1.9, 10));
    s.position.set(x, 0, z); s.rotation.y = ry; g.add(s); colliders.push({ x, z, r: 3 });
  };
  sofaSet(28, 38, Math.PI); sofaSet(-32, 42, 0.4); sofaSet(38, 16, -Math.PI / 2);
  g.add(box(M.wood, 9, 1.15, 1.4, 36, 0.58, 44));
  g.add(box(M.gold, 9.3, 0.12, 1.7, 36, 1.22, 44));
  for (let i = 0; i < 5; i++) g.add(cyl(M.dark, 0.34, 0.85, 32.6 + i * 1.8, 0.43, 42.4, 12));

  // --- Central holographic Earth globe + plaza ring + sign ---
  const plaza = cyl(M.whiteMatte, 15.5, 0.24, 0, 0.12, -2, 48); plaza.scale.z = 15.5 * 2 * 0.78; g.add(plaza);
  const woodOval = cyl(new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.55 }), 37, 0.14, 0, 0.07, 4, 56); woodOval.scale.z = 37 * 2 * 0.72; woodOval.receiveShadow = true; g.add(woodOval);
  const creamOval = cyl(M.whiteMatte, 18, 0.1, 0, 0.09, 0, 52); creamOval.scale.z = 18 * 2 * 0.74; creamOval.receiveShadow = true; g.add(creamOval);
  for (const rr of [19, 35]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.09, 6, 72), M.gold); ring.rotation.x = Math.PI / 2; ring.scale.set(1, 0.74, 1); ring.position.set(0, 0.16, rr === 34 ? 4 : 0); g.add(ring); }
  const goldRing = new THREE.Mesh(new THREE.TorusGeometry(15.5, 0.14, 8, 64), M.gold);
  goldRing.rotation.x = Math.PI / 2; goldRing.scale.set(1, 0.78, 1); goldRing.position.set(0, 0.28, -2); g.add(goldRing);
  const globe = new THREE.Group(); globe.position.set(2, 3.6, -2);
  const earth = new THREE.Mesh(new THREE.SphereGeometry(2.15, mobile ? 32 : 48, mobile ? 22 : 32),
    new THREE.MeshStandardMaterial({ map: earthTexture(), roughness: 0.35, emissive: 0x1a5f9e, emissiveIntensity: 0.42, transparent: true, opacity: 0.92 }));
  globe.add(earth);
  const wire = new THREE.Mesh(new THREE.SphereGeometry(2.32, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x6fd3ff, wireframe: true, transparent: true, opacity: 0.07 }));
  globe.add(wire);
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.04, 6, 64),
    new THREE.MeshBasicMaterial({ color: 0xf3d27a, transparent: true, opacity: 0.8 }));
  orbit.rotation.x = Math.PI / 2.35; globe.add(orbit);
  // Anello luminoso esterno + glow additive controllato (non brucia il bianco).
  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.035, 6, 72),
    new THREE.MeshBasicMaterial({ color: 0x6fd3ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  glowRing.rotation.x = Math.PI / 2; globe.add(glowRing);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(2.42, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x3fa9e0, transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide }));
  globe.add(halo);
  g.add(globe);
  g.add(cyl(M.whiteMatte, 2.5, 0.55, 2, 0.45, -2, 30));
  g.add(cyl(M.gold, 2.7, 0.16, 2, 0.8, -2, 30));
  colliders.push({ x: 2, z: -2, r: 3.2 });
  anim.push((t) => { earth.rotation.y = t * 0.12; wire.rotation.y = -t * 0.05; glowRing.rotation.z = t * 0.25; globe.position.y = 3.6 + Math.sin(t * 0.8) * 0.12; });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(15, 1.9), new THREE.MeshBasicMaterial({ map: signTexture() }));
  sign.position.set(-13, 5.2, -25.8); sign.rotation.y = 0.18; g.add(sign);
  const signBack = box(M.dark, 15.4, 2.2, 0.25, -13, 5.2, -26.05); signBack.rotation.y = 0.18; g.add(signBack);

  // --- Postazioni PC vere + 30 agenti veri (niente file extra con persone finte) ---
  let deskCount = 0;
  const liveScreens: LiveScreen[] = [];
  const clickTargets: THREE.Object3D[] = [];
  const agentPositions = new Map<string, { x: number; y: number; z: number }>();
  const sideScreenSets: Array<{ idx: number; mats: THREE.MeshBasicMaterial[] }> = [];
  type Activity = 'seated' | 'walk' | 'read' | 'talk' | 'look';
  const absent: Array<{ idx: number; agent: Agent; activity: Activity }> = [];
  const activityFor = (idx: number, agent?: Agent, task?: AgentWorkTask): Activity => {
    if (!agent) return 'seated';
    if (task?.status === 'IN_CORSO') return 'seated'; // chi lavora resta al PC vero
    if ([4, 13, 21].includes(idx)) return 'walk';
    if ([16, 24].includes(idx)) return 'read';
    if ([8, 9].includes(idx)) return 'talk';
    if (idx === 2) return 'look';
    if (agent.status === 'pausa' || agent.status === 'riunione' || task?.kind === 'COLLABORAZIONE') return 'look';
    return 'seated';
  };
  const kbSide = new THREE.MeshStandardMaterial({ color: 0x161c26, roughness: 0.6 });
  const kbTop = new THREE.MeshStandardMaterial({ map: keyboardTexture(), roughness: 0.55 });
  const workstation = (x: number, y: number, z: number, ry: number, idx: number, agent?: Agent) => {
    deskCount++;
    const w = new THREE.Group();
    // Zone ordinate: anello trading / isole vetro / lounge superiore.
    w.userData.zone = idx < 10 ? 'trading-ring' : idx < 23 ? 'glass-islands' : 'upper-lounge';
    w.name = `postazione-${w.userData.zone}-${idx}`;
    w.add(box(M.white, 3.1, 0.14, 1.25, 0, 0.78, 0));
    w.add(box(M.woodLight, 3.1, 0.72, 0.1, 0, 0.4, -0.55));
    for (const s of [-1, 1]) w.add(box(M.white, 0.1, 0.74, 1.15, 1.48 * s, 0.39, 0));
    const task = agent ? workTasks.find((t) => t.agentId === agent.id && (t.status === 'IN_CORSO' || t.status === 'IN_CODA')) ?? workTasks.find((t) => t.agentId === agent.id) : undefined;
    const market = markets.length ? markets[idx % markets.length] : undefined;
    const studyCount = agent ? studies.filter((st) => st.agentId === agent.id).length : 0;
    const live = makeLiveScreen(agent, idx, task, market, studyCount, opts.mt5Label ?? 'NON COLLEGATO', mobile, new THREE.Vector3(x, y + 1.4, z));
    liveScreens.push(live.screen); sideScreenSets.push({ idx, mats: [] });
    const sideMats = [
      new THREE.MeshBasicMaterial({ map: marketScreenTexture(market, opts.mt5Label ?? 'NON COLLEGATO') }),
      live.material,
      new THREE.MeshBasicMaterial({ map: logScreenTexture(agent, task) }),
    ];
    sideScreenSets[sideScreenSets.length - 1].mats = sideMats;
    const monCount = mobile ? 2 : 3;
    for (let i = 0; i < monCount; i++) {
      const slot = mobile ? i + 1 : i; // mobile: centro codice + destra log; desktop: mercato|codice|log
      const mx = mobile ? (i === 0 ? -0.58 : 0.62) : (i - 1) * 1.2;
      const center = slot === 1;
      const mw = center ? 1.24 : 0.94, mh = center ? 0.78 : 0.6;
      const mon = new THREE.Group();
      mon.add(box(M.dark, mw, mh, 0.045, 0, 0, 0));
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(mw - 0.07, mh - 0.07), sideMats[slot]);
      scr.position.z = 0.026; mon.add(scr);
      mon.add(sph(new THREE.MeshBasicMaterial({ color: 0x2ecc71 }), 0.012, mw / 2 - 0.05, -mh / 2 + 0.035, 0.03)); // LED
      mon.add(box(M.dark, 0.09, 0.2, 0.07, 0, -mh / 2 - 0.08, -0.05)); // collo stand
      const base = cyl(M.dark, 0.21, 0.035, 0, -mh / 2 - 0.19, -0.02, 18); base.scale.z *= 0.72; mon.add(base);
      mon.position.set(mx, center ? 1.46 : 1.37, -0.4); mon.rotation.y = -mx * 0.26; mon.rotation.x = -0.04; w.add(mon);
    }
    // tastiera vera con tasti + poggiapolsi, mouse con rotella e cavo
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.035, 0.35), [kbSide, kbSide, kbTop, kbSide, kbSide, kbSide]);
    kb.position.set(-0.05, 0.865, 0.12); kb.rotation.x = -0.055; kb.castShadow = true; w.add(kb);
    w.add(box(new THREE.MeshStandardMaterial({ color: 0x39424e, roughness: 0.95 }), 0.92, 0.03, 0.11, -0.05, 0.855, 0.36));
    const mouse = sph(M.dark, 0.055, 0.5, 0.87, 0.14, 0.82, 0.5, 1.3); w.add(mouse);
    const wheel = box(new THREE.MeshStandardMaterial({ color: 0x39d5ff, roughness: 0.4 }), 0.014, 0.02, 0.045, 0.5, 0.9, 0.085); w.add(wheel);
    if (!mobile) {
      const cable = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.58, 0.87, 0.06), new THREE.Vector3(0.66, 0.86, -0.12),
          new THREE.Vector3(0.5, 0.85, -0.3), new THREE.Vector3(0.34, 0.84, -0.44),
        ]), 16, 0.008, 5), M.dark);
      w.add(cable);
    }
    w.add(box(M.whiteMatte, 0.34, 0.02, 0.46, -0.88, 0.86, 0.14)); // documenti
    const pen = cyl(new THREE.MeshStandardMaterial({ color: 0x2244aa, roughness: 0.4 }), 0.012, 0.17, -0.8, 0.885, 0.1, 8);
    pen.rotation.z = Math.PI / 2; pen.rotation.y = 0.5; w.add(pen);
    const phone = box(M.dark, 0.09, 0.018, 0.19, 0.95, 0.86, -0.14); phone.rotation.y = 0.4; w.add(phone);
    const phoneScr = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.17), new THREE.MeshBasicMaterial({ color: 0x1d4e6e }));
    phoneScr.rotation.x = -Math.PI / 2; phoneScr.rotation.z = -0.4; phoneScr.position.set(0.95, 0.871, -0.14); w.add(phoneScr);
    const mug = cyl(new THREE.MeshStandardMaterial({ color: CLOTH[idx % CLOTH.length], roughness: 0.35 }), 0.05, 0.11, -1.18, 0.91, -0.18, 14); w.add(mug);
    const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.009, 6, 14, Math.PI), mug.material as THREE.Material);
    mugHandle.position.set(-1.235, 0.91, -0.18); mugHandle.rotation.z = Math.PI / 2; w.add(mugHandle);
    // torre PC con vetro, ventole e luce di stato reale del task
    w.add(box(M.dark, 0.42, 0.78, 0.85, 1.32, 0.4, -0.05));
    for (let f = 0; f < 2; f++) {
      const fan = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.016, 6, 20), new THREE.MeshBasicMaterial({ color: 0x39d5ff }));
      fan.position.set(1.32, 0.3 + f * 0.3, 0.385); w.add(fan);
    }
    const working = task?.status === 'IN_CORSO' || agent?.status === 'attivo';
    const statusLight = sph(new THREE.MeshBasicMaterial({ color: task?.status === 'IN_CORSO' ? 0x2ecc71 : task?.status === 'FALLITO' ? 0xe74c3c : 0xf39c12 }), 0.04, 1.32, 0.85, -0.05);
    w.add(statusLight);
    const activity = activityFor(idx, agent, task);
    const chair = buildChair();
    if (agent && activity !== 'seated') {
      absent.push({ idx, agent, activity });
      chair.position.set(0.25, 0, 1.12); chair.rotation.y = 0.55; // sedia vuota scostata: agente in giro
      w.add(chair);
    } else if (agent) {
      chair.position.set(0, 0, 0.72); w.add(chair);
      const mouseHand = idx % 3 === 1;
      const rig = buildPerson(idx);
      poseSeated(rig, mouseHand);
      rig.group.position.set(0, 0, 0.62);
      w.add(rig.group);
      const phase = idx * 1.73;
      let lastDetailCheck = 0;
      anim.push((t, camPos) => {
        if (camPos && t - lastDetailCheck > 0.6) {
          lastDetailCheck = t;
          const far = camPos.distanceTo(new THREE.Vector3(x, y + 1, z)) > 26;
          // LOD agente: lontano sagoma pulita testa/spalle/colore ruolo;
          // vicino/selezionato dettaglio pieno (dita, faccia, capelli).
          for (const ai of [0, 1] as const) rig.fingers[ai].forEach((f) => { f.visible = !far; });
          rig.head.children.forEach((c, ci) => { if (ci > 1) c.visible = !far; });
        }
        // digitazione a raffiche: intensita che sale/scende, pause per leggere
        const burst = working ? 0.35 + 0.65 * Math.max(0, Math.sin(t * 0.45 + phase)) : 0.18;
        const speed = working ? 11 : 4;
        for (const ai of [0, 1] as const) {
          if (mouseHand && ai === 1) { // mano sul mouse: piccoli movimenti + click
            rig.shoulder[1].rotation.x = 0.78 + Math.sin(t * 1.7 + phase) * 0.035;
            rig.shoulder[1].rotation.z = 0.4 + Math.cos(t * 1.3 + phase) * 0.045;
            rig.elbow[1].rotation.x = 0.8 + Math.sin(t * 2.3 + phase) * 0.03;
            rig.fingers[1][0].rotation.x = -0.62 - Math.pow(Math.max(0, Math.sin(t * 2.1 + phase)), 6) * 0.4;
            continue;
          }
          const tapPhase = t * speed + phase + ai * 2.4;
          rig.elbow[ai].rotation.x = 0.72 + Math.sin(tapPhase * 0.5) * 0.028 * burst;
          rig.wrist[ai].rotation.x = -1.34 + Math.sin(tapPhase) * 0.05 * burst;
          rig.shoulder[ai].rotation.x = 0.85 + Math.sin(tapPhase * 0.5 + 1) * 0.018 * burst;
          rig.fingers[ai].forEach((f, fi) => {
            const tap = Math.pow(Math.max(0, Math.sin(tapPhase * 1.7 + fi * 2.1 + ai * 1.3)), 3);
            f.rotation.x = -0.3 - tap * 0.5 * burst;
          });
        }
        // sguardo che segue i monitor: sinistra -> centro -> destra, con pause
        const cycle = (t * 0.14 + phase * 0.1) % 1;
        const targets = [-0.42, 0, 0.42, 0];
        const seg = Math.floor(cycle * 4), frac = cycle * 4 - seg;
        const smooth = frac < 0.25 ? (frac / 0.25) * (frac / 0.25) * (3 - 2 * frac / 0.25) : 1;
        const from = targets[(seg + 3) % 4], to = targets[seg];
        rig.head.rotation.y = from + (to - from) * smooth;
        const lookKeys = Math.pow(Math.max(0, Math.sin(t * 0.35 + phase * 2)), 8); // occhiata alla tastiera
        rig.head.rotation.x = -0.06 - lookKeys * 0.22 + Math.sin(t * 2.2 + phase) * 0.018; // head bob
        rig.head.rotation.z = Math.sin(t * 0.5 + phase) * 0.03;
        rig.torso.rotation.x = -0.08 + Math.sin(t * 1.1 + phase) * 0.012; // respiro
        rig.torso.rotation.y = Math.sin(t * 0.23 + phase) * 0.04;
        rig.knee[1].rotation.x = -1.38 + Math.pow(Math.max(0, Math.sin(t * 3.4 + phase)), 4) * 0.09 * burst; // piede che batte
        statusLight.scale.setScalar(0.08 * (1 + Math.sin(t * 3 + idx) * 0.25));
      });
    } else {
      chair.position.set(0.2, 0, 1.05); chair.rotation.y = 0.4; w.add(chair);
      anim.push((t) => { statusLight.scale.setScalar(0.08 * (1 + Math.sin(t * 3 + idx) * 0.25)); });
    }
    if (agent) {
      const proxy = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 2.2), new THREE.MeshBasicMaterial({ visible: false }));
      proxy.position.set(0, 1.0, 0.2); proxy.userData.agentId = agent.id; w.add(proxy); clickTargets.push(proxy);
      agentPositions.set(agent.id, { x, y, z });
    }
    w.position.set(x, y, z); w.rotation.y = ry; w.scale.setScalar(1.08); g.add(w);
    colliders.push({ x, z, r: 1.7, y });
  };
  const active = agents.filter((a) => !a.fired && !a.poweredOff).slice(0, 30);
  let idx = 0;
  const arcRow = (cx: number, cz: number, r: number, a0: number, a1: number, n: number, y = 0, faceCenter = true) => {
    for (let i = 0; i < n && idx < 30; i++, idx++) {
      const a = n === 1 ? (a0 + a1) / 2 : a0 + (a1 - a0) * (i / (n - 1));
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      // desk front (-Z local) faces centre/globe; agent sits behind desk
      const ry = faceCenter ? Math.atan2(cx - x, cz - z) + Math.PI : -a + Math.PI / 2;
      workstation(x, y, z, ry, idx, active[idx]);
    }
  };
  arcRow(0, -4, 28, Math.PI * 0.20, Math.PI * 0.80, 10);           // foreground curved desks like photo bottom
  arcRow(-16, 0, 20, Math.PI * 0.62, Math.PI * 1.28, 7);           // left inner tier
  arcRow(-13, 2, 25, Math.PI * 0.66, Math.PI * 1.22, 6);           // left outer tier, dentro struttura
  arcRow(30, -6, 18, Math.PI * 1.15, Math.PI * 1.55, 3);           // right desks under lounge
  // postazioni balcone sul piano vero del balcone, dentro struttura
  workstation(-34.5, 7.35, 24.6, 2.2, idx, active[idx]); idx++;
  workstation(-31.3, 7.35, 19.6, 2.0, idx, active[idx]); idx++;
  workstation(44, 7.85, 5.3, -2.2, idx, active[idx]); idx++;
  workstation(36, 7.85, 11, -2.0, idx, active[idx]); idx++;
  while (idx < 30) { workstation(-18 + (idx % 5) * 7, 0, 40 - Math.floor(idx / 5) * 2, Math.PI, idx, active[idx]); idx++; }
  // Bancone curvo continuo primo piano come foto (sotto file PC)
  const counterShape = new THREE.Shape();
  for (let i = 0; i <= 40; i++) { const a = Math.PI * 0.18 + (i / 40) * Math.PI * 0.64; const px = Math.cos(a) * 29.6, py = -4 + Math.sin(a) * 29.6; i ? counterShape.lineTo(px, py) : counterShape.moveTo(px, py); }
  for (let i = 40; i >= 0; i--) { const a = Math.PI * 0.18 + (i / 40) * Math.PI * 0.64; counterShape.lineTo(Math.cos(a) * 27.2, -4 + Math.sin(a) * 27.2); }
  counterShape.closePath();
  const counter = new THREE.Mesh(new THREE.ExtrudeGeometry(counterShape, { depth: 0.55, bevelEnabled: false }), M.woodLight);
  counter.rotation.x = Math.PI / 2; counter.position.y = 0.55; counter.castShadow = counter.receiveShadow = true; g.add(counter);
  // bookshelves / academy back wall
  for (let i = 0; i < (mobile ? 4 : 7); i++) {
    const shelf = new THREE.Group();
    shelf.add(box(M.wood, 3.4, 4.6, 0.5, 0, 2.3, 0));
    for (let r = 0; r < 4; r++) for (let b = 0; b < 8; b++) {
      shelf.add(box(new THREE.MeshStandardMaterial({ color: CLOTH[(i + r + b) % CLOTH.length], roughness: 0.8 }),
        0.24, 0.72, 0.34, -1.35 + b * 0.38, 0.75 + r * 1.05, -0.32));
    }
    shelf.position.set(-24 + i * 8, 0, 47.5); shelf.rotation.y = Math.PI; g.add(shelf);
  }

  // --- Sale funzionali firmate: Academy, Biblioteca, MT5, Quant, Server,
  // Cinema, Bar/Ristorante, Directors, Research. Ambienti aperti navigabili,
  // arredi reali semplici e insegne leggibili, non stanze decorative chiuse.
  const roomSign = (text: string, x: number, y: number, z: number, ry = 0) => {
    const tex = canvasTex(768, 96, (c) => { c.fillStyle = '#f7f3ea'; c.fillRect(0,0,768,96); c.fillStyle = '#1c2733'; c.font = `bold ${Math.min(40, Math.floor(730 / Math.max(10, text.length * 0.60)))}px sans-serif`; c.textAlign='center'; c.fillText(text,384,62); });
    const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(12, 1.5), new THREE.MeshBasicMaterial({ map: tex }));
    signMesh.position.set(x,y,z); signMesh.rotation.y = ry; g.add(signMesh);
    const back = box(M.white, 12.2, 1.7, 0.18, x - Math.sin(ry) * 0.12, y, z - Math.cos(ry) * 0.12, ry); g.add(back);
  };
  const roomFrame = (label: string, x: number, z: number, w: number, d: number, ry = 0) => {
    const room = new THREE.Group();
    room.add(box(M.woodLight, w, 0.18, d, 0, 0.09, 0));
    room.add(box(M.glassRail, w, 3.1, 0.08, 0, 1.65, d/2));
    room.add(box(M.glassRail, 0.08, 3.1, d, -w/2, 1.65, 0));
    room.add(box(M.glassRail, 0.08, 3.1, d, w/2, 1.65, 0));
    room.add(box(M.gold, w, 0.12, 0.12, 0, 3.25, d/2));
    room.position.set(x,0,z); room.rotation.y = ry; g.add(room);
    roomSign(label, x, 3.9, z + Math.cos(ry)*(d/2+0.15), ry);
    colliders.push({ x: x-w/2, z, r: 0.7 }, { x: x+w/2, z, r: 0.7 });
  };
  roomFrame('AI RESEARCH ACADEMY', -30, 43, 17, 9);
  roomFrame('KNOWLEDGE LIBRARY', -8, 44, 15, 8);
  roomFrame('MT5 OPERATIONS CENTER', 14, 44, 16, 8);
  roomFrame('QUANTITATIVE LAB', 34, 42, 15, 9);
  roomFrame('AI DIRECTORS ROOM', -38, -38, 14, 8, 0.25);
  roomFrame('SERVER & TECHNOLOGY', 38, 34, 13, 8, -0.2);
  roomFrame('EXECUTIVE CINEMA', -38, 24, 13, 8, 0.35);
  roomFrame('BAR · RISTORANTE · LOUNGE', 34, -42, 17, 8, -0.15);
  // server racks with real status lights, cinema screen, academy tables
  for (let i=0;i<6;i++){ g.add(box(M.dark,1.1,2.6,0.8,33+i*1.7,1.3,36.5)); for(let r=0;r<5;r++) g.add(sph(new THREE.MeshBasicMaterial({color:r%2?0x2ecc71:0x39d5ff}),0.035,33+i*1.7,0.65+r*0.42,36.05)); }
  const cinema = new THREE.Mesh(new THREE.PlaneGeometry(9,4.4), new THREE.MeshBasicMaterial({ map: signTexture() })); cinema.position.set(-38,2.6,27.6); cinema.rotation.y=Math.PI+0.35; g.add(cinema);
  for (let i=0;i<4;i++){ g.add(cyl(M.white,1.15,0.12,-36+i*4.2,0.78,43,20)); g.add(cyl(M.steel,0.09,0.75,-36+i*4.2,0.38,43,10)); }
  // Exterior 3D sea/beach/palms beyond front glass (NO pasted photo;
  // but water/land are navigable-depth geometry, animated shader-like opacity).
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(170, 70, mobile?24:48, mobile?10:20),
    new THREE.MeshStandardMaterial({ color: 0x2e9db8, transparent: true, opacity: 0.85, roughness: 0.15 }));
  sea.rotation.x = -Math.PI/2; sea.position.set(0, -0.25, -82); g.add(sea);
  const beach = box(new THREE.MeshStandardMaterial({ color: 0xe8d3a2, roughness: 0.9 }), 170, 0.35, 16, 0, -0.05, -58); g.add(beach);
  anim.push((t)=>{ sea.position.y=-0.25+Math.sin(t*0.7)*0.08; (sea.material as THREE.MeshPhysicalMaterial).opacity=0.86+Math.sin(t*1.3)*0.05; });
  for (let i=0;i<(mobile?6:11);i++){ const x=-64+i*12.5; plant(x,-57-(i%3)*3,2.0); }

  // Insegne foto padrone + lounge biliardo/bar (MT5 onesto NON COLLEGATO)
  roomSign('EXECUTIVE & ALGORITHMIC TRADING SUITES', -19, 12.6, 1, 0.35);
  roomSign('THE PROFIT LOUNGE - PRIVATE REWARD CLUB', 19, 13.4, 8, -0.3);
  roomSign('RISK & COMPLIANCE', 21, 7.6, 15, -0.35);
  roomSign('DATA ANALYSIS', 23, 3.6, 23, -0.4);
  roomSign(`MT5 ${opts.mt5Label ?? 'NON COLLEGATO'}`, 4, 4.6, -24.5, 0.1);
  const poolTable = new THREE.Group();
  poolTable.add(box(M.wood, 3.4, 0.25, 1.8, 0, 0.85, 0));
  poolTable.add(box(new THREE.MeshStandardMaterial({ color: 0x0b7a4b, roughness: 0.9 }), 3.1, 0.08, 1.5, 0, 1.0, 0));
  for (const [lx,lz] of [[-1.5,-0.7],[1.5,-0.7],[-1.5,0.7],[1.5,0.7]] as const) poolTable.add(box(M.dark,0.14,0.85,0.14,lx,0.42,lz));
  for (let i=0;i<7;i++) poolTable.add(sph(new THREE.MeshStandardMaterial({color:CLOTH[i%CLOTH.length],roughness:0.25}),0.07,-1+i*0.32,1.1,(i%3-1)*0.3));
  poolTable.position.set(34, 7.85, 8); poolTable.rotation.y = 0.4; g.add(poolTable);
  const barCounter = cyl(M.wood, 3.2, 1.15, 30, 0.58, -2, 28); g.add(barCounter);
  for (let i=0;i<8;i++){ const a=i/8*Math.PI*2; g.add(cyl(M.dark,0.32,0.75,30+Math.cos(a)*4.1,0.38,-2+Math.sin(a)*4.1,12)); }

  // Agenti veri fuori postazione: camminano, leggono, parlano, guardano.
  // Sono gli stessi agenti delle postazioni accese qui sopra, niente comparse.
  let walkN = 0, readN = 0, talkN = 0, lookN = 0;
  const lookSpots: Array<[number, number, number]> = [[-3.6, -6.8, 2.6], [6.4, -7.6, -2.4], [-7.8, 3.4, 1.9], [9.2, 5.2, -1.8], [-5.2, 16.5, 0.3], [13.5, -3.5, -1.2]];
  for (const { idx, agent, activity } of absent) {
    const rig = buildPerson(idx);
    poseStanding(rig);
    rig.group.scale.setScalar(0.97);
    const phase = idx * 2.31;
    if (activity === 'walk') {
      const slot = walkN++;
      anim.push((t) => {
        const a = phase + t * 0.14; // giro ellittico intorno al globo, ~1.25 m/s come i passi
        const px = Math.cos(a) * 8.6, pz = -2.5 + Math.sin(a) * 9.6;
        rig.group.position.set(px, Math.abs(Math.sin(t * 4.6 + phase)) * 0.035, pz);
        rig.group.rotation.y = Math.atan2(-Math.sin(a) * 8.6, Math.cos(a) * 9.6) + Math.PI;
        const swing = Math.sin(t * 4.6 + phase);
        rig.thigh[0].rotation.x = swing * 0.52; rig.thigh[1].rotation.x = -swing * 0.52;
        rig.knee[0].rotation.x = -0.08 - Math.max(0, -Math.cos(t * 4.6 + phase)) * 0.75;
        rig.knee[1].rotation.x = -0.08 - Math.max(0, Math.cos(t * 4.6 + phase)) * 0.75;
        if (slot === 1) { // cammina leggendo il tablet
          rig.shoulder[0].rotation.x = 0.72; rig.elbow[0].rotation.x = 0.62; rig.wrist[0].rotation.x = -1.1;
          rig.shoulder[1].rotation.x = -swing * 0.4; rig.elbow[1].rotation.x = 0.35;
          rig.head.rotation.x = -0.38; rig.head.rotation.y = Math.sin(t * 0.7 + phase) * 0.12;
        } else {
          rig.shoulder[0].rotation.x = -swing * 0.42; rig.shoulder[1].rotation.x = swing * 0.42;
          rig.elbow[0].rotation.x = 0.32 + Math.max(0, swing) * 0.25;
          rig.elbow[1].rotation.x = 0.32 + Math.max(0, -swing) * 0.25;
          rig.head.rotation.x = -0.03 + Math.sin(t * 9.2 + phase) * 0.02;
          rig.head.rotation.y = Math.sin(t * 0.4 + phase) * 0.3; // guarda in giro / il globo
        }
        rig.torso.rotation.y = swing * 0.07;
      });
      if (slot === 1) { // tablet in mano
        const tablet = box(M.dark, 0.3, 0.42, 0.025, -0.14, 1.16, -0.44); tablet.rotation.x = -0.55; rig.group.add(tablet);
        const tabScr = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.37), new THREE.MeshBasicMaterial({ map: logScreenTexture(agent, workTasks.find((tt) => tt.agentId === agent.id)) }));
        tabScr.position.set(-0.14, 1.175, -0.426); tabScr.rotation.x = -0.55; rig.group.add(tabScr);
      }
    } else if (activity === 'read') {
      const slot = readN++;
      const spots: Array<[number, number, number]> = [[-8, 41.5, Math.PI], [-6.8, -9.5, 2.35]];
      const [px, pz, ry] = spots[slot % spots.length];
      rig.group.position.set(px, 0, pz); rig.group.rotation.y = ry;
      // libro aperto vero in mano: copertina, due pagine, pagina che gira
      const book = new THREE.Group(); book.position.set(0, 1.17, -0.43); book.rotation.x = -0.52; rig.group.add(book);
      const cover = box(new THREE.MeshStandardMaterial({ color: CLOTH[idx % CLOTH.length], roughness: 0.6 }), 0.46, 0.32, 0.025, 0, 0, -0.014); book.add(cover);
      for (const s of [-1, 1]) {
        const page = box(M.whiteMatte, 0.21, 0.3, 0.012, 0.108 * s, 0, 0); page.rotation.y = -s * 0.1; book.add(page);
        for (let ln = 0; ln < 6; ln++) book.add(box(M.dark, 0.16, 0.008, 0.004, 0.108 * s, 0.1 - ln * 0.038, 0.008));
      }
      const flip = new THREE.Group(); flip.position.set(0, 0, 0.008); book.add(flip);
      const flipPage = box(M.whiteMatte, 0.21, 0.3, 0.006, 0.105, 0, 0); flip.add(flipPage);
      anim.push((t) => {
        for (const ai of [0, 1] as const) {
          rig.shoulder[ai].rotation.x = 0.74; rig.elbow[ai].rotation.x = 0.6; rig.wrist[ai].rotation.x = -1.12;
        }
        rig.head.rotation.x = -0.44 + Math.sin(t * 1.3 + phase) * 0.02;
        rig.head.rotation.y = Math.sin(t * 0.55 + phase) * 0.16; // segue le righe
        rig.torso.rotation.x = -0.05 + Math.sin(t * 1.05 + phase) * 0.012;
        const flipCycle = (t * 0.11 + phase * 0.07) % 1; // volta pagina ogni ~9 s
        flip.rotation.y = flipCycle < 0.12 ? -Math.sin(flipCycle / 0.12 * Math.PI) * 2.6 : 0;
        rig.elbow[1].rotation.x = 0.6 + (flipCycle < 0.12 ? Math.sin(flipCycle / 0.12 * Math.PI) * 0.35 : 0);
      });
    } else if (activity === 'talk') {
      const slot = talkN++;
      const spots: Array<[number, number, number]> = [[5.6, 4.6, -0.785], [6.9, 3.3, 2.356]]; // si guardano in faccia
      const [px, pz, ry] = spots[slot % spots.length];
      rig.group.position.set(px, 0, pz); rig.group.rotation.y = ry;
      anim.push((t) => {
        const gest = Math.sin(t * 2.4 + phase) * 0.5 + Math.sin(t * 5.1 + phase) * 0.18;
        rig.shoulder[1].rotation.x = 0.55 + gest * 0.35;
        rig.elbow[1].rotation.x = 0.7 + Math.cos(t * 3.2 + phase) * 0.3;
        rig.wrist[1].rotation.x = -0.5 + Math.sin(t * 4.4 + phase) * 0.25;
        rig.fingers[1].forEach((f, fi) => { f.rotation.x = -0.25 + Math.sin(t * 5 + fi + phase) * 0.18; });
        rig.shoulder[0].rotation.x = 0.18 + Math.sin(t * 1.8 + phase) * 0.1;
        rig.elbow[0].rotation.x = 0.85;
        rig.head.rotation.y = Math.sin(t * 0.9 + phase) * 0.14;
        rig.head.rotation.x = -0.04 + Math.pow(Math.max(0, Math.sin(t * 2.8 + phase)), 3) * 0.09; // annuisce
        rig.torso.rotation.y = Math.sin(t * 1.1 + phase) * 0.06;
        rig.group.position.y = Math.abs(Math.sin(t * 2.2 + phase)) * 0.012;
      });
    } else { // look: braccia conserte, guarda globo/schermi, sposta il peso
      const [px, pz, ry] = lookSpots[lookN++ % lookSpots.length];
      rig.group.position.set(px, 0, pz); rig.group.rotation.y = ry;
      anim.push((t) => {
        rig.shoulder[0].rotation.set(0.48, 0, 0.72); rig.elbow[0].rotation.x = 1.28; rig.wrist[0].rotation.x = -0.4;
        rig.shoulder[1].rotation.set(0.52, 0, -0.72); rig.elbow[1].rotation.x = 1.34; rig.wrist[1].rotation.x = -0.4;
        rig.head.rotation.y = Math.sin(t * 0.32 + phase) * 0.42;
        rig.head.rotation.x = 0.05 + Math.sin(t * 0.5 + phase) * 0.07; // sguardo in alto al globo
        rig.torso.rotation.z = Math.sin(t * 0.45 + phase) * 0.025;
        rig.hips.position.x = Math.sin(t * 0.45 + phase) * 0.03;
        rig.knee[0].rotation.x = -0.06 + Math.max(0, Math.sin(t * 0.45 + phase)) * 0.1;
      });
    }
    rig.group.traverse((o) => { o.userData.agentId = agent.id; });
    g.add(rig.group);
  }
  for (let i = 0; i < 18; i++) { const a = -0.4 + i * 0.11; const px = -58 + Math.cos(a) * 33, pz = 6 + Math.sin(a) * 33; g.add(sph(i % 2 ? M.leaf : M.leaf2, 0.42, px, 15.15, pz, 1.35, 0.8, 1)); }
  const stream = box(makeWaterMaterial(0.5, 0.5), 5.5, 0.14, 42, 20, 0.1, 2); stream.castShadow = false; stream.rotation.y = 0.22; g.add(stream);
  sofaSet(29, 2, -0.7);
  // Collisioni arredi veri: scaffali, sale vetro (lati), server, bar, biliardo, bancone curvo
  for (let i = 0; i < (mobile ? 4 : 7); i++) colliders.push({ x: -24 + i * 8, z: 47.5, r: 2.0 });
  for (const [rx, rz, rw] of [[-30,43,17],[-8,44,15],[14,44,16],[34,42,15],[-38,-38,14],[38,34,13],[-38,24,13],[34,-42,17]] as const) {
    colliders.push({ x: rx - rw / 2, z: rz, r: 1.1 }, { x: rx + rw / 2, z: rz, r: 1.1 }, { x: rx, z: rz + 4.5, r: 1.4 });
  }
  for (let i = 0; i < 6; i++) colliders.push({ x: 33 + i * 1.7, z: 36.5, r: 0.9 });
  colliders.push({ x: 30, z: -2, r: 3.6 }, { x: 34, z: 8, r: 2.0, y: 7.85 });
  for (let i = 0; i <= 10; i++) { const a = Math.PI * 0.2 + (i / 10) * Math.PI * 0.6; colliders.push({ x: Math.cos(a) * 28.4, z: -4 + Math.sin(a) * 28.4, r: 1.5 }); }
  // LOD consumo: dettagli piccoli (libri, penne, tazze, rotelle, tasti...) 
  // invisibili da lontano, veri da vicino. Taglia draw call senza perdere PC/persone.
  g.updateMatrixWorld(true);
  const detailLods: Array<{ obj: THREE.Object3D; pos: THREE.Vector3 }> = [];
  g.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.agentId) return;
    let anc: THREE.Object3D | null = o; let dynamic = false;
    while (anc) { if (anc.userData?.dynamic) { dynamic = true; break; } anc = anc.parent; }
    if (dynamic) return;
    const mat = mesh.material as THREE.Material;
    if (mat instanceof THREE.MeshBasicMaterial) return; // schermi/insegne sempre visibili
    const sc = new THREE.Vector3(); mesh.getWorldScale(sc);
    if (Math.max(sc.x, sc.y, sc.z) < 0.5) {
      const pos = new THREE.Vector3(); mesh.getWorldPosition(pos);
      detailLods.push({ obj: mesh, pos });
    }
  });
  let lastLodCheck = 0;
  return {
    group: g, colliders,
    clickTargets, agentPositions,
    setData: (d) => {
      const ags = d.agents.filter((a) => !a.fired && !a.poweredOff).slice(0, 30);
      const mkts = d.markets ?? []; const tasks = d.workTasks ?? []; const studs = d.studies ?? [];
      for (const sc of liveScreens) {
        const agent = ags[sc.idx];
        const task = agent ? tasks.find((t) => t.agentId === agent.id && (t.status === 'IN_CORSO' || t.status === 'IN_CODA')) ?? tasks.find((t) => t.agentId === agent.id) : undefined;
        const market = mkts.length ? mkts[sc.idx % mkts.length] : undefined;
        const studyCount = agent ? studs.filter((st) => st.agentId === agent.id).length : 0;
        sc.update(agent, task, market, studyCount, d.mt5Label ?? 'NON COLLEGATO');
        const set = sideScreenSets.find((x) => x.idx === sc.idx);
        if (set && set.mats.length === 3) {
          set.mats[0].map = marketScreenTexture(market, d.mt5Label ?? 'NON COLLEGATO'); set.mats[0].needsUpdate = true;
          const oldLog = set.mats[2].map; set.mats[2].map = logScreenTexture(agent, task); set.mats[2].needsUpdate = true; oldLog?.dispose();
        }
      }
    },
    update: (t, camPos) => {
      waterClock.value = t; // one clock for pool/ponds/stream shader
      for (const fn of anim) fn(t, camPos);
      if (camPos && t - lastLodCheck > 0.6) {
        lastLodCheck = t;
        for (const d of detailLods) d.obj.visible = camPos.distanceTo(d.pos) < 30;
        for (const pl of plantLods) { const vis = camPos.distanceTo(pl.pos) < 42; for (const leaf of pl.leaves) leaf.visible = vis; }
      }
      // Monitor live: typing/cursore/scroll ridisegnati spesso solo vicino
      // alla camera (leggibili), lontano LOD lento. Max 3 canvas per frame.
      const due = liveScreens
        .filter((sc) => t >= sc.nextDraw)
        .map((sc) => ({ sc, d: camPos ? camPos.distanceTo(sc.pos) : 0 }))
        .sort((a, b) => a.d - b.d);
      let drawn = 0;
      for (const { sc, d } of due) {
        if (d > 24) { sc.nextDraw = t + 4 + (sc.pos.x % 1); continue; }
        if (drawn >= (mobile ? 1 : 2)) { sc.nextDraw = t + 0.03; continue; }
        sc.draw(t); drawn++;
        sc.nextDraw = t + sc.interval * (d > 13 ? 3.5 : 1);
      }
    },
    counts: { agents: Math.min(30, active.length), desks: deskCount, balconies: balconyCount, pods: podCount, waterfalls: waterfallCount, stairs: STAIR_FLIGHTS.length, rooms: 8 },
  };
}
