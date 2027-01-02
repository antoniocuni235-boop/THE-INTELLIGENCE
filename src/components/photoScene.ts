import * as THREE from 'three';
import type { Agent, AgentWorkTask, MarketSnapshot, PaperTrade, StudyRecord } from '../shared/types';
import { nexusAssignment } from '../shared/nexusAurelia';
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
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
function earthTexture() {
  // Equirettangolare 1024x512 ad alto contrasto: oceani navy pieni,
  // continenti definiti con costa chiara, griglia sottile. Niente macchie
  // sfocate ne' nuvole bianche che sbiancano il bordo.
  return canvasTex(1024, 512, (x) => {
    const g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#123a63'); g.addColorStop(0.5, '#0b2c52'); g.addColorStop(1, '#123a63');
    x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
    const land: Array<Array<[number, number]>> = [
      // Nord America
      [[70,120],[120,80],[210,70],[270,95],[300,130],[275,165],[240,180],[225,215],[190,225],[165,200],[130,205],[105,175],[75,160]],
      // Sud America
      [[235,255],[285,250],[310,290],[295,360],[265,430],[240,445],[230,370],[215,300]],
      // Europa
      [[470,105],[520,80],[575,85],[600,115],[565,145],[520,150],[495,135],[465,135]],
      // Africa
      [[480,185],[560,175],[610,215],[600,300],[555,380],[520,395],[495,320],[470,250]],
      // Asia
      [[600,90],[720,65],[850,80],[910,125],[880,180],[800,200],[760,250],[720,215],[665,225],[630,175],[600,140]],
      // Sud-est asiatico / Indonesia
      [[745,270],[800,260],[845,285],[820,315],[765,310]],
      // Australia
      [[815,340],[900,330],[935,370],[900,410],[830,405],[805,375]],
      // Groenlandia
      [[320,70],[375,60],[390,95],[345,115],[315,100]],
    ];
    for (const poly of land) {
      x.beginPath();
      poly.forEach(([px, py], i) => { if (i) x.lineTo(px, py); else x.moveTo(px, py); });
      x.closePath();
      x.fillStyle = '#2e7d5b'; x.fill();
      x.strokeStyle = 'rgba(180,240,220,0.85)'; x.lineWidth = 2.5; x.stroke();
    }
    x.strokeStyle = 'rgba(140,210,255,0.16)'; x.lineWidth = 1;
    for (let i = 1; i < 12; i++) { x.beginPath(); x.moveTo(i * 1024 / 12, 0); x.lineTo(i * 1024 / 12, 512); x.stroke(); }
    for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo(0, i * 512 / 6); x.lineTo(1024, i * 512 / 6); x.stroke(); }
    x.fillStyle = 'rgba(240,248,255,0.9)'; x.fillRect(0, 0, 1024, 14); x.fillRect(0, 498, 1024, 14);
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
const matCache = new Map<string, THREE.MeshStandardMaterial>();
function sharedMat(color: number, roughness: number): THREE.MeshStandardMaterial {
  const key = `${color}|${roughness}`;
  let m = matCache.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness }); matCache.set(key, m); }
  return m;
}
const basicCache = new Map<number, THREE.MeshBasicMaterial>();
function sharedBasic(color: number): THREE.MeshBasicMaterial {
  let m = basicCache.get(color);
  if (!m) { m = new THREE.MeshBasicMaterial({ color }); basicCache.set(color, m); }
  return m;
}
const CLOTH = [0x22344d, 0x3b3f4a, 0x5b2d3a, 0x274e43, 0x6b5636, 0x2d3a67, 0x713f2a, 0x39424e];
const HAIR = [0x2e2119, 0x14100d, 0x5a4028, 0x8a8d90, 0x3a2a1c];

// ---------------------------------------------------------------------------
// PERSONE + PC VERI (tutti al piano terra, niente posto di sopra).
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
// Busto rastremato in un solo profilo Lathe (vita stretta -> petto ->
// pendenza spalle -> collo): silhouette pulita, niente cilindro + sfera
// spalle incollati. Geometrie condivise da tutti gli agenti (draw bassi
// con l'instancing dell'optimizer), rig/animazioni/LOD invariati.
const bustGeo = new THREE.LatheGeometry([
  [0.001, -0.02], [0.138, -0.02], [0.146, 0.04], [0.152, 0.14],
  [0.168, 0.26], [0.184, 0.37], [0.19, 0.45], [0.178, 0.51],
  [0.142, 0.555], [0.096, 0.585], [0.072, 0.6], [0.001, 0.605],
].map(([r, y]) => new THREE.Vector2(r, y)), 20);
// Camicia/cravatta: gusci curvi aderenti al petto (fronte = -Z, theta PI),
// niente scatole piatte staccate dal busto.
const shirtGeo = new THREE.CylinderGeometry(0.186, 0.158, 0.36, 12, 1, true, Math.PI - 0.46, 0.92);
const tieGeo = new THREE.CylinderGeometry(0.192, 0.166, 0.3, 6, 1, true, Math.PI - 0.085, 0.17);
const collarGeo = new THREE.TorusGeometry(0.08, 0.023, 8, 20);
interface PersonRig {
  group: THREE.Group; hips: THREE.Group; torso: THREE.Group; head: THREE.Group;
  shoulder: [THREE.Group, THREE.Group]; elbow: [THREE.Group, THREE.Group];
  wrist: [THREE.Group, THREE.Group]; fingers: [THREE.Group[], THREE.Group[]];
  thigh: [THREE.Group, THREE.Group]; knee: [THREE.Group, THREE.Group];
}
function buildPerson(i: number): PersonRig {
  const cloth = sharedMat(CLOTH[i % CLOTH.length], 0.82);
  const pants = sharedMat([0x2a2f38, 0x3a3f4a, 0x232a35, 0x4a4038][i % 4], 0.88);
  const skin = sharedMat(SKIN[i % SKIN.length], 0.58);
  const hairMat = sharedMat(HAIR[i % HAIR.length], 0.92);
  const shirt = sharedMat([0xf2ede2, 0xdfe8f2, 0xe8e2d4, 0xcfd8e4][i % 4], 0.85);
  const group = new THREE.Group(); group.userData.dynamic = true;
  const hips = new THREE.Group(); hips.position.y = 0.9; group.add(hips);
  const pelvis = sph(pants, 0.185, 0, 0.02, 0, 0.98, 0.7, 0.74); hips.add(pelvis);
  const torso = new THREE.Group(); torso.position.y = 0.05; hips.add(torso);
  // Busto ellittico (largo x, piatto z): spalle nel profilo, niente blob.
  const bust = new THREE.Mesh(bustGeo, cloth);
  bust.scale.set(1.18, 1, 0.72); bust.castShadow = true; torso.add(bust);
  const shirtFront = new THREE.Mesh(shirtGeo, shirt);
  shirtFront.scale.set(1.18, 1, 0.72); shirtFront.position.y = 0.32; torso.add(shirtFront);
  if (i % 3 === 0) {
    const tie = new THREE.Mesh(tieGeo, sharedMat(0x7a2436, 0.7));
    tie.scale.set(1.18, 1, 0.72); tie.position.y = 0.33; torso.add(tie);
  }
  // Colletto camicia: anello schiacciato intorno al collo, leggero tilt.
  const collar = new THREE.Mesh(collarGeo, shirt);
  collar.scale.set(1.12, 0.82, 0.72); collar.position.y = 0.588;
  collar.rotation.x = Math.PI / 2 - 0.14; torso.add(collar);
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
  const mouth = box(sharedMat(0x8a5548, 0.7), 0.05, 0.011, 0.012, 0, 0.028, -0.115);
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
    shoulder[ai].add(sph(cloth, 0.082, 0, 0, 0, 0.92, 1.18, 0.92)); // deltoide allungato, si salda alla pendenza spalle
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
  const fabric = sharedMat(0x2b3442, 0.9);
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
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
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
    const scanY = 52 + ((t * 90 + idx * 37) % Math.max(1, H - 94));
    x.fillStyle = 'rgba(57,213,255,0.07)'; x.fillRect(0, scanY, W, 3); // scansione viva, LOD vicino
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
// Monitor A (sinistra): book/watchlist VERO dal server, 3 varianti condivise
// tra le 30 postazioni (materiale condiviso = fusione statica, draw bassi).
// Bid/ask derivati dallo spread DICHIARATO dal server, niente ordini finti.
function marketScreenTexture(allMarkets: MarketSnapshot[], variant: number, mt5Label: string): THREE.CanvasTexture {
  const live = allMarkets.filter((m) => typeof m.price === 'number' && m.price > 0);
  const rows = live.length ? Array.from({ length: Math.min(8, live.length) }, (_, i) => live[(variant * 8 + i) % live.length]) : [];
  const key = `${variant}|${mt5Label}|${rows.map((m) => `${m.symbol}:${m.price}:${m.timestamp}`).join(',')}`;
  const hit = marketTexCache.get(key); if (hit) return hit;
  const tex = canvasTex(640, 400, (x) => {
    x.fillStyle = '#081426'; x.fillRect(0, 0, 640, 400);
    x.fillStyle = '#10294d'; x.fillRect(0, 0, 640, 52);
    x.fillStyle = '#39d5ff'; x.font = 'bold 25px sans-serif';
    x.fillText('BOOK / WATCHLIST', 18, 35);
    x.fillStyle = '#8fb8d8'; x.font = 'bold 18px monospace'; x.textAlign = 'right';
    x.fillText(`MT5 ${mt5Label}`, 622, 35); x.textAlign = 'left';
    x.fillStyle = '#8fb8d8'; x.font = 'bold 17px sans-serif';
    x.fillText('TICKER', 18, 82); x.fillText('BID', 190, 82); x.fillText('ASK', 330, 82); x.fillText('24H %', 480, 82);
    if (!rows.length) {
      x.fillStyle = '#f39c12'; x.font = 'bold 27px sans-serif'; x.fillText('DATA UNAVAILABLE', 18, 140);
      x.fillStyle = '#8fb8d8'; x.font = '19px sans-serif';
      x.fillText('nessun prezzo inventato', 18, 178);
    }
    x.font = 'bold 23px monospace';
    rows.forEach((m, i) => {
      const ry = 118 + i * 34;
      if (i % 2 === 0) { x.fillStyle = 'rgba(57,213,255,0.06)'; x.fillRect(10, ry - 25, 620, 32); }
      const half = (m.price! * (m.spreadPctDeclared ?? 0)) / 200;
      const bid = m.price! - half, ask = m.price! + half;
      const fmt = (v: number) => v.toLocaleString('it-IT', { maximumFractionDigits: v < 10 ? 4 : 2 });
      x.fillStyle = '#dfeaf2'; x.fillText(m.symbol, 18, ry);
      x.fillStyle = '#e74c3c'; x.fillText(fmt(bid), 190, ry);
      x.fillStyle = '#2ecc71'; x.fillText(fmt(ask), 330, ry);
      const chg = typeof m.change24hPct === 'number' ? m.change24hPct : null;
      x.fillStyle = chg === null ? '#8aa5b8' : chg >= 0 ? '#7fd8a8' : '#e74c3c';
      x.fillText(chg === null ? 'n/d' : `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%`, 480, ry);
    });
    x.fillStyle = '#8fb8d8'; x.font = '16px sans-serif';
    x.fillText('bid/ask da spread dichiarato server · prezzi veri', 18, 386);
  });
  if (marketTexCache.size > 24) { const old = marketTexCache.keys().next().value; if (old) { marketTexCache.get(old)?.dispose(); marketTexCache.delete(old); } }
  marketTexCache.set(key, tex);
  return tex;
}
const marketMatCache = new Map<string, THREE.MeshBasicMaterial>();
function marketScreenMaterial(allMarkets: MarketSnapshot[], variant: number, mt5Label: string): THREE.MeshBasicMaterial {
  const tex = marketScreenTexture(allMarkets, variant, mt5Label);
  let mat = marketMatCache.get(tex.uuid);
  if (!mat) { mat = new THREE.MeshBasicMaterial({ map: tex }); marketMatCache.set(tex.uuid, mat); }
  return mat;
}
function logScreenTexture(agent: Agent | undefined, task: AgentWorkTask | undefined): THREE.CanvasTexture {
  return canvasTex(640, 400, (x) => {
    x.fillStyle = '#0a101c'; x.fillRect(0, 0, 640, 400);
    x.fillStyle = '#13273f'; x.fillRect(0, 0, 640, 50);
    x.fillStyle = '#39d5ff'; x.font = 'bold 23px monospace';
    x.fillText(`METRICHE / LOG · ${(agent?.name ?? 'NESSUN AGENTE').slice(0, 20)}`, 16, 34);
    if (!agent) {
      x.fillStyle = '#f39c12'; x.font = 'bold 24px sans-serif';
      x.fillText('NESSUN AGENTE ASSEGNATO', 16, 100);
      x.fillStyle = '#8fb8d8'; x.font = '19px sans-serif';
      x.fillText('postazione libera, nessun dato', 16, 136);
      return;
    }
    // Metriche misurate vere dell'agente, score null = NON PROVATO onesto.
    const metrics: Array<[string, string, string]> = [
      ['PnL misurato', `${agent.measuredPnl >= 0 ? '+' : ''}${agent.measuredPnl.toFixed(2)} EUR`, agent.measuredPnl >= 0 ? '#7fd8a8' : '#e74c3c'],
      ['Trade misurati', String(agent.measuredTrades), '#ffffff'],
      ['Score', agent.score === null ? 'NON PROVATO' : agent.score.toFixed(1), agent.score === null ? '#f39c12' : '#ffffff'],
      ['Studi', String(agent.studyCount), '#ffffff'],
    ];
    metrics.forEach(([label, value, color], i) => {
      const mx = 16 + (i % 2) * 312, my = 66 + Math.floor(i / 2) * 74;
      x.fillStyle = 'rgba(57,213,255,0.07)'; x.fillRect(mx, my, 296, 64);
      x.fillStyle = '#8fb8d8'; x.font = 'bold 17px sans-serif'; x.fillText(label.toUpperCase(), mx + 14, my + 24);
      x.fillStyle = color; x.font = 'bold 27px monospace'; x.fillText(value, mx + 14, my + 54);
    });
    const pct = Math.max(0, Math.min(100, task?.progressPct ?? (task?.status === 'COMPLETATO' ? 100 : 0)));
    x.fillStyle = '#8fb8d8'; x.font = 'bold 17px sans-serif';
    x.fillText(`TASK ${task?.status ?? agent.status} · ${pct.toFixed(0)}%`, 16, 238);
    x.fillStyle = '#1b2c44'; x.fillRect(16, 248, 608, 14);
    x.fillStyle = task?.status === 'FALLITO' ? '#e74c3c' : '#39d5ff'; x.fillRect(16, 248, 608 * pct / 100, 14);
    x.font = '18px monospace';
    const rows: Array<[string, string]> = [];
    for (const e of (task?.log ?? []).slice(-3)) wrapText(`[${e.timestamp.slice(11, 19)}] ${e.event} ${e.detail}`, 54).forEach((l) => rows.push([l, '#7fd8a8']));
    const out = task?.output ?? agent.lastDecision;
    if (out) wrapText(out, 54).slice(0, 3).forEach((l) => rows.push([l, '#a8c8e8']));
    else rows.push(['output NON PROVATO', '#f39c12']);
    rows.slice(0, 5).forEach(([l, c], i) => { x.fillStyle = c; x.fillText(l.slice(0, 56), 16, 292 + i * 24); });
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

  // PULIZIA padrone 2027-01-02: niente vetri dietro, niente cupola.
  // --- SOLO PIANO TERRA (ordine padrone 2027-01-02) ---
  // Tolti: 6 balconi/livelli sopra, colonne dei balconi, 9 rampe scale e
  // scale mobili, passerelle/pianerottoli. Resta solo il posto sotto.
  const dummy = new THREE.Object3D();

  // PULIZIA: via cascate, rocce, palme, pod vetro, piscina, lounge, bar.
  // Resta solo: pavimento pulito + globo in mezzo + computer con agenti.
  // --- Central holographic Earth globe + plaza ring + sign ---
  // Pavimento legno ovale pulito, niente ovali bianchi/anelli a terra.
  const woodOval = cyl(new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xa87c50, roughness: 0.72, envMapIntensity: 0.25 }), 34, 0.14, 0, 0.07, -2, 56);
  woodOval.scale.z = 34 * 2 * 0.78; // cyl() scala gia r*2: ovale vero
  woodOval.receiveShadow = true; g.add(woodOval);
  const globe = new THREE.Group(); globe.position.set(0, 3.6, -2); globe.userData.dynamic = true;
  // Globo originale a strati: Terra opaca nitida 64x48, griglia sottile
  // r*1.006, Fresnel solo sul bordo, 2 anelli Torus puliti, base scura
  // a gradini con glow solo sotto il polo sud. Niente alone che sbianca.
  const GLOBE_R = 2.15;
  const earth = new THREE.Mesh(new THREE.SphereGeometry(GLOBE_R, 64, 48),
    new THREE.MeshStandardMaterial({ map: earthTexture(), roughness: 0.55, emissive: 0x0d3a5e, emissiveIntensity: 0.22 }));
  globe.add(earth);
  const wire = new THREE.Mesh(new THREE.SphereGeometry(GLOBE_R * 1.006, 48, 32),
    new THREE.MeshBasicMaterial({ color: 0x9fe8ff, wireframe: true, transparent: true, opacity: 0.22, depthWrite: false }));
  globe.add(wire);
  const fresnel = new THREE.Mesh(new THREE.SphereGeometry(GLOBE_R * 1.035, 64, 48), new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 3.0); gl_FragColor = vec4(vec3(0.35,0.75,1.0) * f, f * 0.9); }',
  }));
  globe.add(fresnel);
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(GLOBE_R * 1.28, 0.014, 12, 160),
    new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.85 }));
  orbit.rotation.x = Math.PI / 2 - 0.31; orbit.rotation.y = 0.35; globe.add(orbit);
  const orbit2 = new THREE.Mesh(new THREE.TorusGeometry(GLOBE_R * 1.38, 0.01, 12, 160),
    new THREE.MeshBasicMaterial({ color: 0xf3d27a, transparent: true, opacity: 0.7 }));
  orbit2.rotation.x = Math.PI / 2 + 0.42; orbit2.rotation.y = -0.5; globe.add(orbit2);
  g.add(globe);
  // Base a gradini: anello metallico scuro con tacche + glow sotto il globo.
  g.add(cyl(sharedMat(0x1a2432, 0.45), 2.75, 0.22, 0, 0.25, -2, 48));
  g.add(cyl(sharedMat(0x232f42, 0.4), 2.45, 0.3, 0, 0.5, -2, 48));
  g.add(cyl(M.gold, 2.5, 0.07, 0, 0.68, -2, 48));
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2;
    g.add(box(sharedMat(0x3d4c63, 0.4), 0.09, 0.16, 0.22, Math.cos(a) * 2.62, 0.42, -2 + Math.sin(a) * 2.62, -a));
  }
  const southGlow = new THREE.Mesh(new THREE.CircleGeometry(1.25, 40),
    new THREE.MeshBasicMaterial({ color: 0x3fa9e0, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  southGlow.rotation.x = -Math.PI / 2; southGlow.position.set(0, 0.73, -2); g.add(southGlow);
  colliders.push({ x: 0, z: -2, r: 3.2 });
  anim.push((t) => { earth.rotation.y = t * 0.12; wire.rotation.y = -t * 0.04; orbit.rotation.z = t * 0.1; orbit2.rotation.z = -t * 0.07; globe.position.y = 3.6 + Math.sin(t * 0.8) * 0.12; });
  // PULIZIA: via insegna grande dietro.
  // --- Postazioni PC vere + 30 agenti veri (niente file extra con persone finte) ---
  let deskCount = 0;
  const liveScreens: LiveScreen[] = [];
  // Dischi ombra morbida a terra, uno per agente: raccolti qui, disegnati
  // con UNA InstancedMesh (1 draw totale, l'optimizer la lascia stare).
  const agentShadows: Array<{ x: number; z: number; ry: number }> = [];
  const clickTargets: THREE.Object3D[] = [];
  const agentPositions = new Map<string, { x: number; y: number; z: number }>();
  const sideScreenSets: Array<{ idx: number; mats: THREE.MeshBasicMaterial[] }> = [];
  type Activity = 'seated' | 'walk' | 'read' | 'talk' | 'look';
  const absent: Array<{ idx: number; agent: Agent; activity: Activity }> = [];
  // PULIZIA padrone: tutti seduti al computer, mani su tastiera/mouse.
  // Niente persone in piedi con mani strane (parlano/leggono/guardano).
  const activityFor = (_idx: number, _agent?: Agent, _task?: AgentWorkTask): Activity => 'seated';
  const kbTop = new THREE.MeshStandardMaterial({ map: keyboardTexture(), roughness: 0.55 });
  const workstation = (x: number, y: number, z: number, ry: number, idx: number, agent?: Agent) => {
    deskCount++;
    const w = new THREE.Group();
    // Zone ordinate, tutte piano terra: anello trading / isole vetro / fila dietro.
    w.userData.zone = idx < 8 ? 'arco-interno' : idx < 18 ? 'arco-medio' : 'arco-esterno';
    w.name = `postazione-${w.userData.zone}-${idx}`;
    // Scrivania bianca con bordo scuro continuo (foto Hub).
    w.add(box(M.dark, 3.22, 0.07, 1.37, 0, 0.735, 0)); // bordo scuro sotto il piano
    w.add(box(M.white, 3.1, 0.14, 1.25, 0, 0.78, 0));
    w.add(box(M.dark, 3.14, 0.05, 0.06, 0, 0.83, -0.64)); // profilo scuro fronte
    w.add(box(M.woodLight, 3.1, 0.72, 0.1, 0, 0.4, -0.55));
    for (const s of [-1, 1]) w.add(box(M.white, 0.1, 0.74, 1.15, 1.48 * s, 0.39, 0));
    const task = agent ? workTasks.find((t) => t.agentId === agent.id && (t.status === 'IN_CORSO' || t.status === 'IN_CODA')) ?? workTasks.find((t) => t.agentId === agent.id) : undefined;
    const market = markets.length ? markets[idx % markets.length] : undefined;
    const studyCount = agent ? studies.filter((st) => st.agentId === agent.id).length : 0;
    const live = makeLiveScreen(agent, idx, task, market, studyCount, opts.mt5Label ?? 'NON COLLEGATO', mobile, new THREE.Vector3(x, y + 1.4, z));
    liveScreens.push(live.screen); sideScreenSets.push({ idx, mats: [] });
    const sideMats = [
      marketScreenMaterial(markets, idx % 3, opts.mt5Label ?? 'NON COLLEGATO'),
      live.material,
      new THREE.MeshBasicMaterial({ map: logScreenTexture(agent, task) }),
    ];
    sideScreenSets[sideScreenSets.length - 1].mats = sideMats;
    // SEMPRE 3 monitor (anche telefono): mercato | codice live | log,
    // centrale dritto, laterali inclinati verso l'agente. Niente LED
    // pallino verde flottante.
    // Braccio monitor unico scuro + colonna centrale (statico fuso, 0 draw extra).
    const frameMat = sharedMat(0x111827, 0.45);
    w.add(box(frameMat, 2.5, 0.07, 0.07, 0, 1.42, -0.52));
    w.add(box(frameMat, 0.09, 0.62, 0.09, 0, 1.12, -0.52));
    const armBase = cyl(frameMat, 0.24, 0.04, 0, 0.87, -0.46, 18); armBase.scale.z *= 0.72; w.add(armBase);
    for (let slot = 0; slot < 3; slot++) {
      const mx = (slot - 1) * 1.18;
      const center = slot === 1;
      const mw = center ? 1.24 : 0.96, mh = center ? 0.78 : 0.62;
      const mon = new THREE.Group();
      mon.name = `monitor-${slot}`;
      mon.add(box(frameMat, mw, mh, 0.045, 0, 0, 0)); // cornice sottile #111827
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(mw - 0.06, mh - 0.06), sideMats[slot]);
      scr.position.z = 0.026; mon.add(scr);
      mon.position.set(mx, center ? 1.46 : 1.38, center ? -0.42 : -0.34);
      mon.rotation.y = (1 - slot) * 0.22; // laterali +-0.22 rad verso l'agente
      mon.rotation.x = -0.04; w.add(mon);
    }
    w.add(box(sharedMat(0x161c26, 0.95), 1.7, 0.018, 0.62, 0.12, 0.855, 0.16)); // tappetino scuro tastiera+mouse
    // tastiera vera con tasti + poggiapolsi, mouse con rotella e cavo
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.035, 0.35), kbTop); // 1 materiale: fusione statica 1 draw
    kb.position.set(-0.05, 0.865, 0.12); kb.rotation.x = -0.055; kb.castShadow = true; w.add(kb);
    w.add(box(sharedMat(0x39424e, 0.95), 0.92, 0.03, 0.11, -0.05, 0.855, 0.36));
    const mouse = sph(M.dark, 0.055, 0.5, 0.87, 0.14, 0.82, 0.5, 1.3); w.add(mouse);
    const wheel = box(sharedMat(0x39d5ff, 0.4), 0.014, 0.02, 0.045, 0.5, 0.9, 0.085); w.add(wheel);
    if (!mobile) {
      const cable = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.58, 0.87, 0.06), new THREE.Vector3(0.66, 0.86, -0.12),
          new THREE.Vector3(0.5, 0.85, -0.3), new THREE.Vector3(0.34, 0.84, -0.44),
        ]), 16, 0.008, 5), M.dark);
      w.add(cable);
    }
    w.add(box(M.whiteMatte, 0.34, 0.02, 0.46, -0.88, 0.86, 0.14)); // documenti
    const pen = cyl(sharedMat(0x2244aa, 0.4), 0.012, 0.17, -0.8, 0.885, 0.1, 8);
    pen.rotation.z = Math.PI / 2; pen.rotation.y = 0.5; w.add(pen);
    const phone = box(M.dark, 0.09, 0.018, 0.19, 0.95, 0.86, -0.14); phone.rotation.y = 0.4; w.add(phone);
    const phoneScr = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.17), sharedBasic(0x1d4e6e));
    phoneScr.rotation.x = -Math.PI / 2; phoneScr.rotation.z = -0.4; phoneScr.position.set(0.95, 0.871, -0.14); w.add(phoneScr);
    const mug = cyl(sharedMat(CLOTH[idx % CLOTH.length], 0.35), 0.05, 0.11, -1.18, 0.91, -0.18, 14); w.add(mug);
    const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.009, 6, 14, Math.PI), mug.material as THREE.Material);
    mugHandle.position.set(-1.235, 0.91, -0.18); mugHandle.rotation.z = Math.PI / 2; w.add(mugHandle);
    // torre PC con vetro, ventole e luce di stato reale del task
    w.add(box(M.dark, 0.42, 0.62, 0.85, 1.14, 0.33, -0.05)); // mini-PC sotto il piano
    for (let f = 0; f < 2; f++) {
      const fan = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.009, 8, 28), sharedBasic(0x2a7fa8));
      fan.position.set(1.14, 0.24 + f * 0.26, 0.382); w.add(fan);
    }
    const working = task?.status === 'IN_CORSO' || agent?.status === 'attivo';
    const statusLight = sph(sharedBasic(task?.status === 'IN_CORSO' ? 0x2ecc71 : task?.status === 'FALLITO' ? 0xe74c3c : 0xf39c12), 0.04, 1.14, 0.68, -0.05);
    statusLight.userData.dynamic = true; w.add(statusLight);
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
      // Centro disco sotto agente+sedia (locale z 0.66, postazione scala 1.08).
      agentShadows.push({ x: x + Math.sin(ry) * 0.71, z: z + Math.cos(ry) * 0.71, ry });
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
  // File curve ordinate: 3 archi concentrici intorno al globo, stesso
  // raggio per fila, angoli equidistanti, orientamento faccia al globo.
  // Niente isole sparse ne' schermi singoli. Retro libero per
  // balconate/scale mobili/maxischermo (moduli scene/).
  arcRow(0, -2, 14.5, Math.PI / 2 - 0.95, Math.PI / 2 + 0.95, 8);   // arco interno
  arcRow(0, -2, 19.5, Math.PI / 2 - 1.08, Math.PI / 2 + 1.08, 10);  // arco medio
  arcRow(0, -2, 24.5, Math.PI / 2 - 1.18, Math.PI / 2 + 1.18, 12);  // arco esterno
  // Ombre morbide a terra: gradiente radiale alpha, ellisse sotto
  // agente+sedia, UNA InstancedMesh per tutti gli agenti (1 draw).
  // Quota 0.155 = appena sopra l'ovale legno (top 0.14), niente z-fighting.
  if (agentShadows.length) {
    const shadowTex = canvasTex(128, 128, (x) => {
      const grad = x.createRadialGradient(64, 64, 4, 64, 64, 62);
      grad.addColorStop(0, 'rgba(24,17,10,0.52)');
      grad.addColorStop(0.55, 'rgba(24,17,10,0.30)');
      grad.addColorStop(0.85, 'rgba(24,17,10,0.10)');
      grad.addColorStop(1, 'rgba(24,17,10,0)');
      x.fillStyle = grad; x.fillRect(0, 0, 128, 128);
    });
    const discGeo = new THREE.CircleGeometry(0.58, 24);
    discGeo.rotateX(-Math.PI / 2);
    const discs = new THREE.InstancedMesh(discGeo, new THREE.MeshBasicMaterial({
      map: shadowTex, transparent: true, depthWrite: false,
    }), agentShadows.length);
    discs.name = 'agent-soft-shadows';
    discs.renderOrder = 1;
    discs.frustumCulled = false;
    const q = new THREE.Quaternion(); const e = new THREE.Euler();
    agentShadows.forEach((s, i) => {
      q.setFromEuler(e.set(0, s.ry, 0));
      dummy.position.set(s.x, 0.155, s.z);
      dummy.quaternion.copy(q);
      dummy.scale.set(1.05, 1, 1.32); // ellisse lungo la postazione
      dummy.updateMatrix();
      discs.setMatrixAt(i, dummy.matrix);
    });
    dummy.quaternion.identity(); dummy.scale.set(1, 1, 1); // dummy riusato altrove
    g.add(discs);
  }
  // PULIZIA: via bancone a gradini sopra i PC, scaffali, sale vetro,
  // tutte le tabelle/insegne (Profit Lounge e altre), mare/spiaggia dietro,
  // biliardo e bar. Solo computer + globo in mezzo.
  // PULIZIA: nessun agente in piedi fuori postazione; tutti ai PC.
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
          set.mats[0].map = marketScreenTexture(mkts, sc.idx % 3, d.mt5Label ?? 'NON COLLEGATO'); set.mats[0].needsUpdate = true;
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
    counts: { agents: Math.min(30, active.length), desks: deskCount, balconies: 2, pods: 0, waterfalls: 1, stairs: 2, rooms: 0 },
  };
}
