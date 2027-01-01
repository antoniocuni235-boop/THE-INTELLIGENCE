import * as THREE from 'three';
import type { Agent, AgentWorkTask, MarketSnapshot, PaperTrade, StudyRecord } from '../shared/types';
import { STAIR_FLIGHTS, WALKWAYS, STEP_TREAD, nexusAssignment } from '../shared/nexusAurelia';

// Centramind photo scene inside the 90x100x36 m shell. Procedural Three.js,
// shared geometries/materials + instancing for repeated items, LOD on mobile.
export interface PhotoSceneRefs {
  group: THREE.Group;
  colliders: Array<{ x: number; z: number; r: number; y?: number }>;
  update: (t: number) => void;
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
  glass: new THREE.MeshPhysicalMaterial({ color: 0xbfe8f5, transparent: true, opacity: 0.09, roughness: 0.06, metalness: 0, side: THREE.DoubleSide, depthWrite: false }),
  glassRail: new THREE.MeshPhysicalMaterial({ color: 0xcfeef7, transparent: true, opacity: 0.28, roughness: 0.08, side: THREE.DoubleSide, depthWrite: false }),
  rock: new THREE.MeshStandardMaterial({ color: 0x8d867c, roughness: 0.95, flatShading: true }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x1f6b38, roughness: 0.9 }),
  leaf2: new THREE.MeshStandardMaterial({ color: 0x4da35e, roughness: 0.85 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x7a5c40, roughness: 0.9 }),
  sofa: new THREE.MeshStandardMaterial({ color: 0xe8e0d2, roughness: 0.85 }),
  sofaBlue: new THREE.MeshStandardMaterial({ color: 0x33506e, roughness: 0.85 }),
};
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
const sphGeo = new THREE.SphereGeometry(0.5, 18, 14);
function box(mat: THREE.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0) {
  const m = new THREE.Mesh(boxGeo, mat); m.scale.set(w, h, d); m.position.set(x, y, z); m.rotation.y = ry;
  m.castShadow = true; m.receiveShadow = true; return m;
}
function cyl(mat: THREE.Material, r: number, h: number, x = 0, y = 0, z = 0, seg = 14) {
  const m = new THREE.Mesh(seg === 14 ? cylGeo : new THREE.CylinderGeometry(0.5, 0.5, 1, seg), mat);
  m.scale.set(r * 2, h, r * 2); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m;
}
function sph(mat: THREE.Material, r: number, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(sphGeo, mat); m.scale.set(r * 2 * sx, r * 2 * sy, r * 2 * sz); m.position.set(x, y, z);
  m.castShadow = true; return m;
}
function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function screenTexture(seed: number) {
  return canvasTex(256, 144, (x) => {
    x.fillStyle = '#0a1626'; x.fillRect(0, 0, 256, 144);
    x.fillStyle = '#12365e'; x.fillRect(0, 0, 256, 18);
    x.fillStyle = '#9fd8ff'; x.font = 'bold 10px sans-serif';
    x.fillText(['BTCUSD LIVE', 'CENTRAMIND AI', 'MT5 DEMO', 'AGENT WORK'][seed % 4], 8, 13);
    let p = 70 + seed * 7;
    for (let i = 0; i < 28; i++) {
      const up = Math.sin(i * 1.7 + seed) > -0.2; const hh = 8 + Math.abs(Math.sin(i + seed)) * 26;
      x.fillStyle = up ? '#2ecc71' : '#e74c3c'; x.fillRect(10 + i * 8, p - hh / 2, 5, hh);
      p += Math.sin(i * 0.9 + seed) * 5; p = Math.max(35, Math.min(115, p));
    }
    x.strokeStyle = '#f3d27a'; x.beginPath();
    for (let i = 0; i <= 28; i++) x.lineTo(10 + i * 8, 95 - Math.sin(i * 0.55 + seed) * 28);
    x.stroke();
    x.fillStyle = 'rgba(180,220,255,.75)';
    for (let r = 0; r < 4; r++) x.fillRect(170, 28 + r * 16, 62 - r * 9, 6);
  });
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
    x.fillText('♛ CENTRAMIND', 512, 56);
    x.fillStyle = '#ffffff'; x.font = 'bold 34px sans-serif';
    x.fillText('THE INTELLIGENCE CITY', 512, 104);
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

function seatedAgent(i: number, label?: string) {
  const g = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: CLOTH[i % CLOTH.length], roughness: 0.8 });
  const skin = new THREE.MeshStandardMaterial({ color: SKIN[i % SKIN.length], roughness: 0.62 });
  const hair = new THREE.MeshStandardMaterial({ color: HAIR[i % HAIR.length], roughness: 0.88 });
  // chair
  g.add(box(M.dark, 0.62, 0.09, 0.58, 0, 0.48, 0.18));
  g.add(box(M.dark, 0.62, 0.78, 0.09, 0, 0.95, 0.47));
  g.add(cyl(M.steel, 0.05, 0.48, 0, 0.24, 0.18));
  // seated body: thighs forward (-Z), torso, head, arms to keyboard
  for (const s of [-1, 1]) {
    const thigh = cyl(cloth, 0.085, 0.46, 0.13 * s, 0.52, -0.12); thigh.rotation.x = Math.PI / 2; g.add(thigh);
    g.add(cyl(cloth, 0.06, 0.48, 0.13 * s, 0.26, -0.34));
    g.add(box(M.dark, 0.11, 0.07, 0.27, 0.13 * s, 0.04, -0.4));
    const armPivot = new THREE.Group(); armPivot.position.set(0.3 * s, 1.14, -0.02); g.add(armPivot);
    const arm = cyl(cloth, 0.055, 0.52, 0, -0.2, -0.14); arm.rotation.x = 0.85; armPivot.add(arm);
    const hand = sph(skin, 0.055, -0.05 * s, -0.34, -0.42, 0.9, 0.55, 1.25); armPivot.add(hand);
    (g.userData.arms ??= []).push(armPivot);
  }
  const torso = cyl(cloth, 0.21, 0.62, 0, 0.92, 0.05, 16); torso.scale.z = 0.72; g.add(torso);
  g.add(sph(cloth, 0.21, 0, 1.2, 0.05, 1.18, 0.55, 0.78));
  g.add(box(M.whiteMatte, 0.13, 0.34, 0.03, 0, 1.02, -0.13));
  const headMesh = sph(skin, 0.135, 0, 1.48, 0.02, 0.92, 1.12, 0.98); g.add(headMesh); g.userData.head = headMesh;
  const cap = sph(hair, 0.142, 0, 1.54, 0.05, 0.96, 0.82, 1); g.add(cap);
  if (i % 3 === 0) g.add(box(hair, 0.2, 0.34, 0.08, 0, 1.34, 0.15)); // long hair
  if (label) {
    const tex = canvasTex(256, 48, (x) => {
      x.fillStyle = 'rgba(8,20,38,.82)'; x.beginPath(); x.roundRect(2, 2, 252, 44, 10); x.fill();
      x.fillStyle = '#fff'; x.font = 'bold 19px sans-serif'; x.textAlign = 'center';
      x.fillText(label.slice(0, 24), 128, 31);
    });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(1.9, 0.36, 1); sp.position.y = 1.95; g.add(sp);
  }
  return g;
}


// Monitor VERO dell'agente: nome, ruolo Nexus, modello NVIDIA assegnato,
// task/stato/output reali dal server, mercato reale. Niente dati inventati:
// se manca il dato scrive NON PROVATO / in attesa.
function agentScreenTexture(agent: Agent | undefined, idx: number, task: AgentWorkTask | undefined, market: MarketSnapshot | undefined, studyCount: number, mt5Label: string) {
  const asg = nexusAssignment(idx);
  return canvasTex(512, 288, (x) => {
    x.fillStyle = '#081426'; x.fillRect(0, 0, 512, 288);
    x.fillStyle = '#10294d'; x.fillRect(0, 0, 512, 44);
    x.fillStyle = '#39d5ff'; x.font = 'bold 19px sans-serif';
    x.fillText((agent?.name ?? `Agente ${idx + 1}`).slice(0, 26), 14, 29);
    x.fillStyle = '#f3d27a'; x.font = 'bold 15px sans-serif'; x.textAlign = 'right';
    x.fillText(asg.modelLabel, 498, 29); x.textAlign = 'left';
    x.fillStyle = '#cfe8ff'; x.font = '15px sans-serif';
    x.fillText(asg.role.slice(0, 44), 14, 68);
    const status = task ? task.status.replace('_', ' ') : (agent?.status ?? 'in attesa');
    x.fillStyle = task?.status === 'IN_CORSO' ? '#2ecc71' : task?.status === 'FALLITO' ? '#e74c3c' : '#f39c12';
    x.beginPath(); x.arc(22, 92, 7, 0, 7); x.fill();
    x.fillStyle = '#ffffff'; x.font = 'bold 16px sans-serif';
    x.fillText(`STATO: ${status} · studi ${studyCount} · PnL misurato ${agent ? agent.measuredPnl.toFixed(2) : '0.00'} EUR (${agent?.measuredTrades ?? 0} chiusi)`, 38, 98);
    x.fillStyle = '#9fd8ff'; x.font = '14px sans-serif';
    const taskText = (task?.title ?? agent?.currentTask ?? 'In attesa di task').slice(0, 96);
    x.fillText(taskText.slice(0, 52), 14, 128);
    if (taskText.length > 52) x.fillText(taskText.slice(52), 14, 148);
    const out = (task?.output ?? agent?.lastDecision ?? 'Output: NON PROVATO, nessun risultato ancora').replace(/\s+/g, ' ').slice(0, 110);
    x.fillStyle = '#8fb8d8';
    x.fillText(out.slice(0, 54), 14, 176);
    if (out.length > 54) x.fillText(out.slice(54), 14, 196);
    // mercato reale assegnato a rotazione
    x.fillStyle = '#0e2c52'; x.fillRect(0, 216, 512, 72);
    if (market && market.price !== null) {
      x.fillStyle = '#ffffff'; x.font = 'bold 20px sans-serif';
      x.fillText(`${market.symbol} ${market.price}`, 14, 246);
      x.fillStyle = (market.change24hPct ?? 0) >= 0 ? '#2ecc71' : '#e74c3c'; x.font = 'bold 17px sans-serif';
      x.fillText(`${(market.change24hPct ?? 0) >= 0 ? '+' : ''}${(market.change24hPct ?? 0).toFixed(2)}% 24h`, 250, 246);
      x.fillStyle = '#8fb8d8'; x.font = '12px sans-serif';
      x.fillText(`fonte ${market.source} · ${market.timestamp.slice(11, 19)} UTC · MT5 ${mt5Label}`, 14, 270);
      const pts = (market.candles?.map((c) => c.close) ?? market.recentPrices ?? []).slice(-36);
      if (pts.length > 2) {
        const mn = Math.min(...pts), mx = Math.max(...pts), rg = mx - mn || 1;
        x.strokeStyle = '#f3d27a'; x.lineWidth = 2; x.beginPath();
        pts.forEach((v, i) => { const px = 330 + i * (168 / (pts.length - 1)); const py = 282 - ((v - mn) / rg) * 52; i ? x.lineTo(px, py) : x.moveTo(px, py); });
        x.stroke();
      }
    } else {
      x.fillStyle = '#f39c12'; x.font = 'bold 17px sans-serif';
      x.fillText('MERCATO: DATA UNAVAILABLE', 14, 250);
      x.fillStyle = '#8fb8d8'; x.font = '12px sans-serif'; x.fillText(`MT5 ${mt5Label} · nessun prezzo inventato`, 14, 272);
    }
  });
}

export function buildPhotoScene(opts: { mobile: boolean; agents: Agent[]; markets?: MarketSnapshot[]; workTasks?: AgentWorkTask[]; studies?: StudyRecord[]; paperTrades?: PaperTrade[]; mt5Label?: string }): PhotoSceneRefs {
  const { mobile, agents } = opts;
  const markets = opts.markets ?? []; const workTasks = opts.workTasks ?? [];
  const studies = opts.studies ?? []; void (opts.paperTrades ?? []);
  const g = new THREE.Group(); g.name = 'centramind-photo-scene';
  const colliders: PhotoSceneRefs['colliders'] = [];
  const anim: Array<(t: number) => void> = [];
  const screens = [0, 1, 2, 3].map((i) => new THREE.MeshBasicMaterial({ map: screenTexture(i) }));

  // --- Glass dome over the front half (sea/sky backdrop, NO pasted photo) ---
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(46, mobile ? 28 : 44, mobile ? 16 : 24, 0, Math.PI * 2, 0, Math.PI * 0.52),
    M.glass,
  );
  dome.scale.set(0.98, 0.72, 0.92); dome.position.set(0, 2.5, -12); g.add(dome);
  for (let i = 0; i < (mobile ? 9 : 15); i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(45.2, 0.045, 6, mobile ? 28 : 44, Math.PI * 0.54), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, roughness: 0.4 }));
    rib.scale.set(0.98, 0.72, 1); rib.position.set(0, 2.5, -12);
    rib.rotation.y = (i / (mobile ? 8 : 14)) * Math.PI; rib.rotation.z = Math.PI * 0.48;
    // orient arc over the top: rotate so arc spans front-back / side-side
    rib.rotation.set(0, (i / (mobile ? 8 : 14)) * Math.PI, 0);
    rib.geometry = new THREE.TorusGeometry(45.2, 0.07, 6, mobile ? 28 : 44, Math.PI);
    rib.scale.set(0.98, 0.72, 0.92);
    g.add(rib);
  }
  for (const [r, y] of [[38, 16], [29, 23], [17, 28.5]] as const) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 6, mobile ? 36 : 56), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, roughness: 0.4 }));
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
    band(r - 0.12, 0.1, M.woodLight, 0.62);
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(r - 8.35, r - 8.35, 1.05, mobile ? 28 : 44, 1, true, start, len), M.glassRail);
    rail.position.set(cx, y + 1.1, cz); g.add(rail);
    const hand = new THREE.Mesh(new THREE.TorusGeometry(r - 8.35, 0.05, 6, mobile ? 32 : 52, len), M.gold);
    hand.rotation.x = Math.PI / 2; hand.rotation.z = -start; hand.position.set(cx, y + 1.65, cz); g.add(hand);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(r - 8.5, 0.09, 6, mobile ? 32 : 52, len), M.gold);
    edge.rotation.x = Math.PI / 2; edge.rotation.z = -start; edge.position.set(cx, y - 0.1, cz); g.add(edge);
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
  const stepInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M.whiteMatte, totalSteps);
  const dummy = new THREE.Object3D(); let si = 0;
  for (const f of STAIR_FLIGHTS) {
    const dir = Math.sign(f.zEnd - f.zStart);
    for (let i = 0; i < f.steps; i++) {
      const t = (i + 0.5) / f.steps;
      dummy.position.set(f.x, f.yStart + (f.yEnd - f.yStart) * ((i + 1) / f.steps) - 0.09, f.zStart + (f.zEnd - f.zStart) * t);
      dummy.scale.set(f.width, 0.18, STEP_TREAD + 0.04); dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix(); stepInst.setMatrixAt(si++, dummy.matrix);
    }
    dummy.scale.set(1, 1, 1);
    // cosciali + parapetti vetro + corrimano oro lungo la rampa
    const run = Math.abs(f.zEnd - f.zStart), rise = f.yEnd - f.yStart;
    const len = Math.hypot(run, rise), ang = Math.atan2(rise, run) * dir;
    for (const side of [-1, 1]) {
      const stringer = box(M.white, 0.18, 0.55, len, f.x + side * (f.width / 2 + 0.09), (f.yStart + f.yEnd) / 2 - 0.32, (f.zStart + f.zEnd) / 2);
      stringer.rotation.x = ang; g.add(stringer);
      const railGlass = box(M.glassRail, 0.06, 0.95, len, f.x + side * (f.width / 2 + 0.05), (f.yStart + f.yEnd) / 2 + 0.5, (f.zStart + f.zEnd) / 2);
      railGlass.rotation.x = ang; g.add(railGlass);
      const hand = box(M.gold, 0.1, 0.08, len, f.x + side * (f.width / 2 + 0.05), (f.yStart + f.yEnd) / 2 + 1.0, (f.zStart + f.zEnd) / 2);
      hand.rotation.x = ang; g.add(hand);
    }
    // pianerottoli piatti alle estremità, a filo dei piani balcone
    g.add(box(M.woodLight, f.width + 0.6, 0.22, 1.6, f.x, f.yStart - 0.11, f.zStart - dir * 0.8));
    g.add(box(M.woodLight, f.width + 0.6, 0.22, 1.6, f.x, f.yEnd - 0.11, f.zEnd + dir * 0.8));
    if (f.escalator) { // gradini mobili: striscia luminosa animata sul corrimano
      const strip = box(new THREE.MeshBasicMaterial({ color: 0x39d5ff }), 0.08, 0.05, len, f.x, (f.yStart + f.yEnd) / 2 + 0.06, (f.zStart + f.zEnd) / 2);
      strip.rotation.x = ang; g.add(strip);
    }
  }
  stepInst.count = si; stepInst.castShadow = stepInst.receiveShadow = true; g.add(stepInst);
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
    for (let ri2 = 0; ri2 < 16; ri2++) { const rw = sph(new THREE.MeshStandardMaterial({ color: ri2 % 2 ? 0x8a7f6d : 0x776c5c, roughness: 1, flatShading: true }), 0.55 + (ri2 % 4) * 0.24, x + Math.cos(ry) * ((ri2 % 5) - 2) * w * 0.2, 0.8 + Math.floor(ri2 / 5) * h * 0.28, z - Math.sin(ry) * ((ri2 % 5) - 2) * w * 0.2, 1.25, 0.95, 1); rw.rotation.set(ri2, ri2 * 1.4, ri2 * 0.6); g.add(rw); }
    for (let ri = 0; ri < 10; ri++) { const rr = sph(M.rock, 0.45 + (ri % 4) * 0.22, x + Math.cos(ry) * (ri % 5 - 2) * w * 0.22, 0.6 + (ri % 6) * h * 0.15, z - Math.sin(ry) * (ri % 5 - 2) * w * 0.22 + 0.7, 1.3, 0.85, 1); rr.rotation.set(ri, ri * 1.3, ri * 0.7); g.add(rr); }
    for (let gi = 0; gi < 22; gi++) { const side = gi % 2 ? 1 : -1; const gr = sph(M.leaf, 0.30 + (gi % 3) * 0.10, x + Math.cos(ry) * side * w * (0.34 + (gi % 3) * 0.05), 0.8 + (gi % 5) * h * 0.20, z - Math.sin(ry) * side * w * 0.38 + 0.8, 1.25, 0.55, 0.65); g.add(gr); }
    const foam = cyl(new THREE.MeshBasicMaterial({ color: 0xeafcff, transparent: true, opacity: 0.75 }), w * 0.42, 0.08, x + Math.sin(ry) * 2.2, 0.32, z + Math.cos(ry) * 2.2, 22); foam.scale.z *= 0.55; g.add(foam);
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(w, h), fallsMat);
    fall.position.set(x + Math.sin(ry) * 2.1, h / 2 + 0.4, z + Math.cos(ry) * 2.1); fall.rotation.y = ry; g.add(fall);
    const pond = cyl(new THREE.MeshPhysicalMaterial({ color: 0x2e8fa8, transparent: true, opacity: 0.82, roughness: 0.08, clearcoat: 1 }), w * 0.95, 0.22, x + Math.sin(ry) * 5.2, 0.12, z + Math.cos(ry) * 5.2, 26);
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
  };
  const plantSpots: Array<[number, number, number]> = [[-34, -24, 1.2], [-32, 10, 1.0], [-24, 30, 0.9], [30, 30, 0.9], [28, 2, 1.1], [36, -14, 1.2], [38, 24, 1.0], [-38, 32, 1.0], [12, -36, 1.1], [-14, -34, 1.1], [40, -30, 1.0], [-40, -34, 1.0]];
  plantSpots.slice(0, mobile ? 8 : 12).forEach(([x, z, s]) => plant(x, z, s));

  // --- Glass pods ---
  let podCount = 0;
  const pod = (x: number, y: number, z: number, r: number) => {
    podCount++;
    const domePod = new THREE.Mesh(new THREE.CylinderGeometry(r, r, r * 0.95, mobile ? 20 : 30, 1, true), M.glass);
    domePod.position.set(x, y + r * 0.48, z); g.add(domePod);
    for (let mi = 0; mi < 8; mi++) { const ma = mi / 8 * Math.PI * 2; g.add(box(M.white, 0.09, r * 0.95, 0.09, x + Math.cos(ma) * r, y + r * 0.48, z + Math.sin(ma) * r)); }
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
  const poolWater = box(new THREE.MeshPhysicalMaterial({ color: 0x35b6d9, transparent: true, opacity: 0.86, roughness: 0.05, clearcoat: 1 }), 17.5, 0.32, 8.4, 31, 0.56, -30);
  g.add(poolWater);
  anim.push((t) => { (poolWater.material as THREE.MeshPhysicalMaterial).opacity = 0.82 + Math.sin(t * 1.6) * 0.05; });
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
    new THREE.MeshStandardMaterial({ map: earthTexture(), roughness: 0.35, emissive: 0x1a5f9e, emissiveIntensity: 0.85, transparent: true, opacity: 0.94 }));
  globe.add(earth);
  const wire = new THREE.Mesh(new THREE.SphereGeometry(2.32, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x6fd3ff, wireframe: true, transparent: true, opacity: 0.07 }));
  globe.add(wire);
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.04, 6, 64),
    new THREE.MeshBasicMaterial({ color: 0xf3d27a, transparent: true, opacity: 0.8 }));
  orbit.rotation.x = Math.PI / 2.35; globe.add(orbit);
  g.add(globe);
  g.add(cyl(M.whiteMatte, 2.5, 0.55, 2, 0.45, -2, 30));
  g.add(cyl(M.gold, 2.7, 0.16, 2, 0.8, -2, 30));
  colliders.push({ x: 2, z: -2, r: 3.2 });
  anim.push((t) => { earth.rotation.y = t * 0.12; wire.rotation.y = -t * 0.05; globe.position.y = 3.6 + Math.sin(t * 0.8) * 0.12; });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(15, 1.9), new THREE.MeshBasicMaterial({ map: signTexture() }));
  sign.position.set(-13, 5.2, -25.8); sign.rotation.y = 0.18; g.add(sign);
  const signBack = box(M.dark, 15.4, 2.2, 0.25, -13, 5.2, -26.05); signBack.rotation.y = 0.18; g.add(signBack);

  // --- Curved desks + PC monitors + 30 seated agents ---
  let deskCount = 0;
  const workstation = (x: number, y: number, z: number, ry: number, idx: number, agent?: Agent) => {
    deskCount++;
    const w = new THREE.Group();
    const top = box(M.white, 3.1, 0.14, 1.25, 0, 0.78, 0); w.add(top);
    w.add(box(M.woodLight, 3.1, 0.72, 0.1, 0, 0.4, 0.58));
    for (const s of [-1, 1]) w.add(box(M.white, 0.1, 0.74, 1.15, 1.48 * s, 0.39, 0));
    const task = agent ? workTasks.find((t) => t.agentId === agent.id && (t.status === 'IN_CORSO' || t.status === 'IN_CODA')) ?? workTasks.find((t) => t.agentId === agent.id) : undefined;
    const market = markets.length ? markets[idx % markets.length] : undefined;
    const agentScreen = new THREE.MeshBasicMaterial({ map: agentScreenTexture(agent, idx, task, market, agent ? studies.filter((st) => st.agentId === agent.id).length : 0, opts.mt5Label ?? 'NON COLLEGATO') });
    const monCount = mobile ? 2 : 3;
    for (let i = 0; i < monCount; i++) {
      const mx = (i - (monCount - 1) / 2) * 1.0;
      const center = i === Math.floor(monCount / 2);
      const mon = new THREE.Group();
      mon.add(box(M.dark, center ? 1.28 : 0.98, center ? 0.78 : 0.62, 0.05, 0, 0, 0));
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(center ? 1.2 : 0.9, center ? 0.7 : 0.54), center ? agentScreen : screens[(idx + i) % screens.length]);
      scr.position.z = 0.032; mon.add(scr);
      mon.add(box(M.dark, 0.08, 0.3, 0.08, 0, -0.36, -0.04));
      mon.position.set(mx, 1.38, -0.38); mon.rotation.y = -mx * 0.32; w.add(mon);
    }
    w.add(box(M.dark, 0.95, 0.04, 0.34, 0, 0.86, 0.18)); // keyboard
    w.add(sph(M.dark, 0.055, 0.68, 0.88, 0.2, 0.8, 0.45, 1.25)); // mouse
    w.add(box(M.whiteMatte, 0.34, 0.025, 0.46, -0.82, 0.86, 0.16)); // documenti
    w.add(box(M.dark, 0.09, 0.025, 0.19, 0.92, 0.86, -0.12)); // telefono
    const headset = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 6, 18, Math.PI), M.dark);
    headset.position.set(-1.02, 1.02, -0.18); headset.rotation.z = 0; w.add(headset);
    for (const hs of [-1,1]) w.add(cyl(M.dark, 0.075, 0.05, -1.02 + hs*0.17, 1.0, -0.18, 12));
    w.add(box(M.dark, 0.42, 0.78, 0.85, 1.45, 0.4, -0.05)); // PC tower
    w.add(box(new THREE.MeshBasicMaterial({ color: 0x39d5ff }), 0.36, 0.06, 0.7, 1.45, 0.72, -0.05));
    const working = task?.status === 'IN_CORSO' || agent?.status === 'attivo';
    const statusLight = sph(new THREE.MeshBasicMaterial({ color: task?.status === 'IN_CORSO' ? 0x2ecc71 : task?.status === 'FALLITO' ? 0xe74c3c : 0xf39c12 }), 0.045, 1.45, 0.86, -0.05);
    w.add(statusLight);
    const person = seatedAgent(idx, undefined);
    person.position.set(0, 0, 0.95);
    if (agent?.status === 'pausa' || agent?.status === 'riunione' || task?.kind === 'COLLABORAZIONE') {
      person.position.set(1.85, 0.18, 0.75); person.rotation.y = -0.7; // in piedi vicino postazione: stato reale riunione/pausa/collaborazione
    }
    w.add(person);
    // lavoro visibile: digitazione sulle tastiere + testa che segue gli schermi
    const arms = (person.userData.arms ?? []) as THREE.Group[];
    const headMesh = person.userData.head as THREE.Mesh | undefined;
    anim.push((t) => {
      const speed = working ? 9 : 2.2; const amp = working ? 0.16 : 0.04;
      arms.forEach((a, ai) => { a.rotation.x = Math.sin(t * speed + idx * 1.7 + ai * Math.PI) * amp; a.position.y = 1.14 + Math.abs(Math.sin(t * speed * 0.5 + ai)) * (working ? 0.02 : 0.005); });
      if (headMesh) headMesh.rotation.y = Math.sin(t * 0.7 + idx * 2.1) * 0.28;
      statusLight.scale.setScalar(0.09 * (1 + Math.sin(t * 3 + idx) * 0.25));
    });
    if (agent) w.traverse((o) => { o.userData.agentId = agent.id; });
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
  arcRow(-22, 2, 27, Math.PI * 0.66, Math.PI * 1.22, 6);           // left outer tier
  arcRow(30, -6, 18, Math.PI * 1.15, Math.PI * 1.55, 3);           // right desks under lounge
  arcRow(-58, 6, 29, -0.25, 0.55, 2, 7.9);                         // balcony level desks
  arcRow(58, 34, 31, 2.55, 3.15, 2, 8.4);
  while (idx < 30) { workstation(-18 + (idx % 5) * 7, 0, 40 - Math.floor(idx / 5) * 2, Math.PI, idx, active[idx]); idx++; }
  // File PC extra come foto (postazioni accese, agenti restano 30 veri)
  let extra = 0;
  const extraRow = (cx: number, cz: number, r: number, a0: number, a1: number, n: number, y = 0) => {
    for (let i = 0; i < n; i++, extra++) { const a = a0 + (a1 - a0) * (n === 1 ? 0.5 : i / (n - 1)); const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; workstation(x, y, z, Math.atan2(cx - x, cz - z) + Math.PI, 40 + extra, undefined); }
  };
  extraRow(0, -4, 22.5, Math.PI * 0.24, Math.PI * 0.76, 8);
  extraRow(-16, 0, 14.5, Math.PI * 0.68, Math.PI * 1.2, 6);
  extraRow(-58, 6, 29, -0.35, 0.65, 5, 7.9);
  extraRow(58, 34, 31, 2.45, 3.25, 4, 8.4);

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
  const cinema = new THREE.Mesh(new THREE.PlaneGeometry(9,4.4), screens[1]); cinema.position.set(-38,2.6,27.6); cinema.rotation.y=Math.PI+0.35; g.add(cinema);
  for (let i=0;i<4;i++){ g.add(cyl(M.white,1.15,0.12,-36+i*4.2,0.78,43,20)); g.add(cyl(M.steel,0.09,0.75,-36+i*4.2,0.38,43,10)); }
  // Exterior 3D sea/beach/palms beyond front glass (NO pasted photo;
  // but water/land are navigable-depth geometry, animated shader-like opacity).
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(170, 70, mobile?24:48, mobile?10:20),
    new THREE.MeshPhysicalMaterial({ color: 0x1597b8, transparent: true, opacity: 0.9, roughness: 0.08, clearcoat: 1 }));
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
  const barCounter = cyl(M.wood, 3.2, 1.15, 30, 8.45, -2, 28); g.add(barCounter);
  for (let i=0;i<8;i++){ const a=i/8*Math.PI*2; g.add(cyl(M.dark,0.32,0.75,30+Math.cos(a)*4.1,8.25,-2+Math.sin(a)*4.1,12)); }

  // Persone in piedi atrio (proporzioni reali) + piante balconi + ruscello
  const standing = (x: number, z: number, ry: number, i: number) => {
    const p = new THREE.Group(); const cloth = new THREE.MeshStandardMaterial({ color: CLOTH[i % CLOTH.length], roughness: 0.8 });
    const skin = new THREE.MeshStandardMaterial({ color: SKIN[i % SKIN.length], roughness: 0.62 });
    for (const sd of [-1, 1]) { p.add(cyl(cloth, 0.07, 0.82, 0.11 * sd, 0.41, 0)); p.add(box(M.dark, 0.11, 0.07, 0.28, 0.11 * sd, 0.04, -0.05)); const arm = cyl(cloth, 0.05, 0.62, 0.3 * sd, 1.08, 0); arm.rotation.z = 0.18 * sd; p.add(arm); }
    const torso = cyl(cloth, 0.2, 0.68, 0, 1.16, 0, 16); torso.scale.z = 0.72; p.add(torso);
    p.add(sph(skin, 0.135, 0, 1.72, 0, 0.92, 1.12, 0.98));
    p.add(sph(new THREE.MeshStandardMaterial({ color: HAIR[i % HAIR.length], roughness: 0.9 }), 0.142, 0, 1.78, 0.03, 0.96, 0.82, 1));
    p.position.set(x, 0, z); p.rotation.y = ry; g.add(p);
  };
  standing(-5, 14, 0.4, 1); standing(-3.4, 14.6, -0.5, 2); standing(11, 2, 2.6, 3); standing(-19, 12, 1.1, 4); standing(14, -14, -0.8, 5);
  for (let i = 0; i < 18; i++) { const a = -0.4 + i * 0.11; const px = -58 + Math.cos(a) * 33, pz = 6 + Math.sin(a) * 33; g.add(sph(i % 2 ? M.leaf : M.leaf2, 0.42, px, 15.15, pz, 1.35, 0.8, 1)); }
  const stream = box(new THREE.MeshPhysicalMaterial({ color: 0x2e9db8, transparent: true, opacity: 0.85, roughness: 0.06, clearcoat: 1 }), 5.5, 0.14, 42, 20, 0.1, 2); stream.rotation.y = 0.22; g.add(stream);
  sofaSet(29, 2, -0.7);
  return {
    group: g, colliders,
    update: (t) => { for (const fn of anim) fn(t); },
    counts: { agents: Math.min(30, deskCount), desks: deskCount, balconies: balconyCount, pods: podCount, waterfalls: waterfallCount, stairs: STAIR_FLIGHTS.length, rooms: 8 },
  };
}
