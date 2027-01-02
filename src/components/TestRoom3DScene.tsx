import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildOwnerCharacter } from './ownerWalkCity';
import { makeWaterMaterial, waterClock } from './waterShader';
import { qualityProfile, nextQualityTier, pixelRatioForTier } from '../shared/renderQuality';
import { TEST_ROOM, PRIVATE_SUITE, testRoomBudget, frameStats, fpsVerdict, testRoomGroundY } from '../shared/testRoom';
import type { MarketSnapshot, PaperTrade } from '../shared/types';

/**
 * Private Trading Suite (ex Stanza test): stessa stanza piccola 8x6x3.2,
 * stesso budget mobile, ma architettura antracite, doghe acustiche, LED,
 * finestra sul mare, postazione 3 monitor veri e seduta interattiva con
 * overlay HTML nitido (operazioni vere, MT5 onesto). Geometria statica
 * fusa per materiale: draw call bassi anche con molti dettagli.
 */
interface Props {
  onExit: () => void;
  markets?: MarketSnapshot[];
  paperTrades?: PaperTrade[];
  mt5StatusLabel?: string;
  mt5Connected?: boolean;
  agentsCount?: number;
}

const fmtPrice = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v) ? 'N/D' : v >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : v.toFixed(v < 2 ? 4 : 2);

export function TestRoom3DScene(props: Props) {
  const { onExit } = props;
  const mountRef = useRef<HTMLDivElement>(null);
  const joyRef = useRef({ x: 0, y: 0 });
  const knobRef = useRef<HTMLDivElement>(null);
  const statsRef = useRef<HTMLDivElement>(null);
  const resetStatsRef = useRef<() => void>(() => undefined);
  const propsRef = useRef(props); propsRef.current = props;
  const [seated, setSeated] = useState(false);
  const [nearChair, setNearChair] = useState(false);
  const [note, setNote] = useState('');
  const [dockOpen, setDockOpen] = useState(false);
  const seatedRef = useRef(false);
  const apiRef = useRef<{ stand: () => void }>({ stand: () => undefined });

  const sit = () => { joyRef.current = { x: 0, y: 0 }; setDockOpen(false); seatedRef.current = true; setSeated(true); };
  const stand = () => { seatedRef.current = false; setSeated(false); apiRef.current.stand(); };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const portrait = mount.clientHeight > mount.clientWidth;
    const quality = qualityProfile(portrait);
    const budget = testRoomBudget(portrait);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1220);
    const baseFov = portrait ? 68 : 58;
    const camera = new THREE.PerspectiveCamera(baseFov, 1, 0.1, 80);
    const renderer = new THREE.WebGLRenderer({ antialias: quality.antialias, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality.pixelRatioCap));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = portrait ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    mount.appendChild(renderer.domElement);
    const el = renderer.domElement;
    el.style.touchAction = 'none';

    // Luce ambiente "cotta" + UNA luce dinamica (lampada ad arco).
    // PMREM leggero una volta sola: riflessi credibili su vetro/metallo/acqua.
    scene.add(new THREE.HemisphereLight(0xbfd9ea, 0x2a2118, 0.55));
    {
      const probe = new THREE.Scene();
      const sky = new THREE.Mesh(new THREE.SphereGeometry(30, 16, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: 0x7fb6d9 }));
      probe.add(sky);
      const sea = new THREE.Mesh(new THREE.CylinderGeometry(29, 29, 10, 24, 1, true), new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: 0x14506e }));
      sea.position.y = -4; probe.add(sea);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(29, 24), new THREE.MeshBasicMaterial({ color: 0x3a2a1c }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = -8; probe.add(floor);
      const warm = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
      warm.position.set(-12, 9, 10); probe.add(warm);
      const cyan = new THREE.Mesh(new THREE.BoxGeometry(16, 0.6, 0.6), new THREE.MeshBasicMaterial({ color: 0x67e8f9 }));
      cyan.position.set(0, 12, -14); probe.add(cyan);
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(probe, 0.04).texture;
      pmrem.dispose();
    }

    // ---- Texture procedurali (max 1024 mobile / 2048 PC, anisotropy <=4)
    const canvasTex = (w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      draw(c.getContext('2d')!);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      return t;
    };
    const woodTex = canvasTex(portrait ? 512 : 1024, portrait ? 512 : 1024, (x) => {
      const s = x.canvas.width;
      x.fillStyle = '#4a3421'; x.fillRect(0, 0, s, s);
      const rows = 10;
      for (let r = 0; r < rows; r++) {
        x.fillStyle = r % 2 ? '#523a24' : '#5d422a';
        x.fillRect(0, (r * s) / rows, s, s / rows);
        x.strokeStyle = 'rgba(20,12,6,.6)'; x.lineWidth = 2;
        x.strokeRect(-2, (r * s) / rows, s + 4, s / rows);
        for (let i = 0; i < 12; i++) {
          x.strokeStyle = `rgba(30,19,10,${0.12 + (i % 3) * 0.06})`; x.lineWidth = 1;
          const y = (r * s) / rows + ((i * 37) % (s / rows));
          x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(s * 0.3, y + 3, s * 0.7, y - 3, s, y + 2); x.stroke();
        }
      }
    });
    woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping; woodTex.repeat.set(2, 1.5);
    const walnutTex = canvasTex(512, 256, (x) => {
      x.fillStyle = '#5a3d24'; x.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 46; i++) {
        x.strokeStyle = `rgba(${34 + (i % 4) * 10},${20 + (i % 3) * 7},10,${0.25 + (i % 3) * 0.12})`;
        x.lineWidth = 1 + (i % 3);
        const y = (i * 53) % 256;
        x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(150, y + 4, 350, y - 4, 512, y + 2); x.stroke();
      }
    });
    walnutTex.wrapS = walnutTex.wrapT = THREE.RepeatWrapping;
    const seaTex = canvasTex(1024, 512, (x) => {
      const sky = x.createLinearGradient(0, 0, 0, 512);
      sky.addColorStop(0, '#5ea8d8'); sky.addColorStop(0.42, '#bfe6f7'); sky.addColorStop(0.5, '#f6d9a8');
      sky.addColorStop(0.53, '#17749e'); sky.addColorStop(0.86, '#3fa8c4'); sky.addColorStop(1, '#e8d5a8');
      x.fillStyle = sky; x.fillRect(0, 0, 1024, 512);
      const sun = x.createRadialGradient(760, 235, 4, 760, 235, 90);
      sun.addColorStop(0, 'rgba(255,244,200,.95)'); sun.addColorStop(1, 'rgba(255,244,200,0)');
      x.fillStyle = sun; x.fillRect(620, 110, 280, 260);
      x.fillStyle = 'rgba(255,255,255,.75)';
      for (let i = 0; i < 110; i++) x.fillRect((i * 113) % 1024, 285 + ((i * 37) % 150), 26 + (i % 5) * 12, 2);
      x.fillStyle = 'rgba(24,60,44,.85)';
      for (const px of [70, 130, 905, 965]) { x.fillRect(px, 300, 7, 130); x.beginPath(); x.ellipse(px + 3, 292, 52, 16, 0.4, 0, Math.PI * 2); x.fill(); }
    });

    // ---- Materiali
    const M = {
      wall: new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.92 }),
      wallDark: new THREE.MeshStandardMaterial({ color: 0x1d2129, roughness: 0.95 }),
      ceiling: new THREE.MeshStandardMaterial({ color: 0x171b22, roughness: 0.95 }),
      slat: new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.62, envMapIntensity: 0.5 }),
      slatBack: new THREE.MeshStandardMaterial({ color: 0x11141a, roughness: 0.98 }),
      floor: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.34, envMapIntensity: 0.8 }),
      walnut: new THREE.MeshStandardMaterial({ map: walnutTex, roughness: 0.38, envMapIntensity: 0.7 }),
      blackMetal: new THREE.MeshStandardMaterial({ color: 0x11141a, roughness: 0.42, metalness: 0.72, envMapIntensity: 1.1 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x1c2027, roughness: 0.58, metalness: 0.3 }),
      leather: new THREE.MeshStandardMaterial({ color: 0x232830, roughness: 0.72, envMapIntensity: 0.5 }),
      fabric: new THREE.MeshStandardMaterial({ color: 0x33404f, roughness: 0.96 }),
      rug: new THREE.MeshStandardMaterial({ color: 0x1a2531, roughness: 0.98 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xc9a45c, roughness: 0.28, metalness: 0.85, envMapIntensity: 1.3 }),
      glass: new THREE.MeshStandardMaterial({ color: 0xcfefff, transparent: true, opacity: 0.1, roughness: 0.04, metalness: 0.1, envMapIntensity: 1.9, side: THREE.DoubleSide, depthWrite: false }),
      ledWarm: new THREE.MeshBasicMaterial({ color: 0xffd9a0 }),
      ledCyan: new THREE.MeshBasicMaterial({ color: 0x67e8f9 }),
      leaf: new THREE.MeshStandardMaterial({ color: 0x2e7d46, roughness: 0.85, side: THREE.DoubleSide }),
      paper: new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.9 }),
      wet: new THREE.MeshStandardMaterial({ color: 0x14202b, roughness: 0.12, metalness: 0.1, envMapIntensity: 1.6 }),
    };

    // ---- Geometria statica fusa per materiale (draw call bassi)
    const bag = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const push = (mat: THREE.Material, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1),
      );
      geo.applyMatrix4(m);
      const arr = bag.get(mat) ?? []; arr.push(geo); bag.set(mat, arr);
    };
    const B = (mat: THREE.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
      push(mat, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
    const C = (mat: THREE.Material, rt: number, rb: number, h: number, x = 0, y = 0, z = 0, seg = 18, rx = 0, ry = 0, rz = 0) =>
      push(mat, new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, rx, ry, rz);
    const S = (mat: THREE.Material, r: number, x = 0, y = 0, z = 0) =>
      push(mat, new THREE.SphereGeometry(r, 14, 10), x, y, z);

    const W = TEST_ROOM.widthM, D = TEST_ROOM.depthM, H = TEST_ROOM.heightM;
    const win = TEST_ROOM.window;
    // Pavimento, controsoffitto scuro con gola LED perimetrale calda
    B(M.floor, W, 0.12, D, 0, -0.06, 0);
    B(M.ceiling, W, 0.12, D, 0, H + 0.06, 0);
    B(M.ceiling, W - 0.7, 0.07, D - 0.7, 0, H - 0.035, 0); // pannello ribassato
    for (const s of [-1, 1]) {
      B(M.ledWarm, W - 0.62, 0.025, 0.035, 0, H - 0.075, s * (D / 2 - 0.36));
      B(M.ledWarm, 0.035, 0.025, D - 0.62, s * (W / 2 - 0.36), H - 0.075, 0);
    }
    B(M.ledCyan, 3.4, 0.03, 0.04, 0, H - 0.16, -D / 2 + 0.22); // fascia ciano sopra finestra/scrivania
    // Pareti antracite
    B(M.wall, 0.14, H, D, -W / 2, H / 2, 0);
    B(M.wall, 0.14, H, D, W / 2, H / 2, 0);
    B(M.wallDark, W, H, 0.14, 0, H / 2, D / 2);
    const sideW = (W - win.widthM) / 2;
    B(M.wall, sideW, H, 0.14, -(win.widthM / 2 + sideW / 2), H / 2, -D / 2);
    B(M.wall, sideW, H, 0.14, win.widthM / 2 + sideW / 2, H / 2, -D / 2);
    B(M.wall, win.widthM, win.sillM, 0.14, 0, win.sillM / 2, -D / 2);
    B(M.wall, win.widthM, H - win.sillM - win.heightM, 0.14, 0, (H + win.sillM + win.heightM) / 2, -D / 2);
    // Battiscopa scuro
    for (const s of [-1, 1]) B(M.blackMetal, 0.05, 0.09, D, s * (W / 2 - 0.1), 0.045, 0);
    B(M.blackMetal, W, 0.09, 0.05, 0, 0.045, D / 2 - 0.1);

    // Doghe acustiche dietro la scrivania: pannelli ai lati della finestra
    for (const s of [-1, 1]) {
      const cx = s * (win.widthM / 2 + sideW / 2);
      B(M.slatBack, sideW - 0.24, 2.5, 0.04, cx, 1.55, -D / 2 + 0.1);
      for (let i = 0; i < 13; i++) {
        B(M.slat, 0.075, 2.5, 0.045, cx - (sideW - 0.4) / 2 + i * ((sideW - 0.4) / 12), 1.55, -D / 2 + 0.145);
      }
      B(M.ledWarm, 0.03, 2.5, 0.03, cx - s * (sideW / 2 - 0.16), 1.55, -D / 2 + 0.16);
    }
    // Doghe anche sulla parete sinistra (dietro divano)
    B(M.slatBack, 0.04, 2.3, 2.6, -W / 2 + 0.1, 1.5, 0.9);
    for (let i = 0; i < 17; i++) B(M.slat, 0.045, 2.3, 0.075, -W / 2 + 0.145, 1.5, -0.28 + i * 0.1475);

    // Finestra: telaio metallico sottile, davanzale profondo, vetro PBR
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(win.widthM, win.heightM), M.glass);
    glass.position.set(0, win.sillM + win.heightM / 2, -D / 2); scene.add(glass);
    for (const fx of [-win.widthM / 2, -win.widthM / 6, win.widthM / 6, win.widthM / 2]) {
      B(M.blackMetal, 0.055, win.heightM, 0.08, fx, win.sillM + win.heightM / 2, -D / 2);
    }
    B(M.blackMetal, win.widthM + 0.1, 0.06, 0.09, 0, win.sillM + win.heightM, -D / 2);
    B(M.blackMetal, win.widthM, 0.045, 0.07, 0, win.sillM + win.heightM / 2, -D / 2);
    B(M.walnut, win.widthM + 0.24, 0.05, 0.34, 0, win.sillM - 0.01, -D / 2 + 0.12); // davanzale profondo
    {
      const outside = new THREE.Mesh(new THREE.PlaneGeometry(19, 7.5), new THREE.MeshBasicMaterial({ map: seaTex }));
      outside.position.set(0, 2.4, -D / 2 - 4.6); scene.add(outside);
      // Lama di luce calda radente sul pavimento (finta, zero costo luce)
      const patch = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 2.6),
        new THREE.MeshBasicMaterial({ color: 0xffdca8, transparent: true, opacity: 0.13, depthWrite: false }),
      );
      patch.rotation.x = -Math.PI / 2; patch.rotation.z = 0.35;
      patch.position.set(0.55, 0.012, -1.55); scene.add(patch);
    }

    // Tappeto scuro sotto postazione + tappeto lounge
    B(M.rug, 3.6, 0.022, 2.5, 0, 0.011, -1.35);
    B(M.gold, 3.6, 0.024, 0.035, 0, 0.012, -0.115);

    // ---- Scrivania noce, gambe a portale, gestione cavi nascosta
    const deskY = PRIVATE_SUITE.deskTopY;
    B(M.walnut, 2.7, 0.055, 0.85, 0, deskY, -2.05);
    B(M.blackMetal, 2.7, 0.03, 0.85, 0, deskY - 0.045, -2.05);
    for (const s of [-1, 1]) {
      B(M.blackMetal, 0.06, deskY, 0.78, s * 1.28, deskY / 2, -2.05);
      B(M.blackMetal, 0.1, 0.04, 0.86, s * 1.28, 0.02, -2.05);
    }
    B(M.dark, 2.2, 0.12, 0.14, 0, deskY - 0.16, -2.38); // canalina cavi
    // Tastiera, mouse, tappetino, tazza, taccuino
    B(M.dark, 1.15, 0.012, 0.42, 0, deskY + 0.035, -1.78);
    B(M.blackMetal, 0.72, 0.028, 0.24, -0.08, deskY + 0.05, -1.8);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 12; k++) {
      B(M.dark, 0.042, 0.012, 0.038, -0.4 + k * 0.056, deskY + 0.068, -1.88 + r * 0.052);
    }
    S(M.blackMetal, 0.045, 0.52, deskY + 0.055, -1.8);
    C(M.paper, 0.045, 0.038, 0.1, -0.85, deskY + 0.08, -1.85, 16);
    B(M.paper, 0.24, 0.015, 0.32, 0.92, deskY + 0.04, -1.88, 0, 0.25, 0);
    B(M.gold, 0.012, 0.012, 0.16, 0.92, deskY + 0.055, -1.88, 0, 0.25, 0);
    // Mini tower con vetro laterale + LED discreti sotto il piano
    B(M.blackMetal, 0.24, 0.52, 0.5, 1.02, 0.28, -2.15);
    B(M.glass, 0.012, 0.44, 0.42, 0.895, 0.3, -2.15);
    B(M.ledCyan, 0.015, 0.4, 0.02, 0.9, 0.3, -1.96);
    C(M.dark, 0.07, 0.07, 0.015, 0.9, 0.38, -2.22, 20, 0, 0, Math.PI / 2);
    C(M.dark, 0.07, 0.07, 0.015, 0.9, 0.2, -2.22, 20, 0, 0, Math.PI / 2);

    // ---- Monitor: centrale ultrawide curvo + 2 laterali inclinati
    const monY = deskY + 0.42;
    // Bracci
    C(M.blackMetal, 0.035, 0.045, 0.42, 0, deskY + 0.21, -2.32, 12);
    B(M.blackMetal, 1.9, 0.045, 0.045, 0, monY + 0.05, -2.36);
    for (const s of [-1, 1]) B(M.blackMetal, 0.3, 0.04, 0.04, s * 0.82, monY + 0.05, -2.3, 0, s * -0.35, 0);
    // Cornici
    B(M.blackMetal, 1.32, 0.5, 0.035, 0, monY, -2.3);
    for (const s of [-1, 1]) B(M.blackMetal, 0.56, 0.72, 0.035, s * 1.0, monY + 0.04, -2.22, 0, s * -0.42, 0);

    // UNA CanvasTexture atlas condivisa dai 3 monitor (centro|sinistra|destra),
    // MeshBasicMaterial = pannelli accesi a basso costo, un solo upload.
    const atlasCanvas = document.createElement('canvas'); atlasCanvas.width = 2048; atlasCanvas.height = 512;
    const atlasCtx = atlasCanvas.getContext('2d')!;
    const atlasTex = new THREE.CanvasTexture(atlasCanvas);
    atlasTex.colorSpace = THREE.SRGBColorSpace; atlasTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    atlasTex.generateMipmaps = true; atlasTex.minFilter = THREE.LinearMipmapLinearFilter; atlasTex.magFilter = THREE.LinearFilter;
    const screenMat = new THREE.MeshBasicMaterial({ map: atlasTex });
    // Regione atlas -> UV (v ribaltata: canvas y giu, UV y su)
    const atlasUV = (geo: THREE.BufferGeometry, x0: number, y0: number, w: number, h: number) => {
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, (x0 + uv.getX(i) * w) / 2048, 1 - (y0 + (1 - uv.getY(i)) * h) / 512);
      }
      return geo;
    };
    // Stesso Group della postazione: schermi agganciati alle cornici, mai fluttuanti.
    const workstationGroup = new THREE.Group(); workstationGroup.name = 'workstationGroup';
    scene.add(workstationGroup);
    {
      // Centrale ultrawide curvo: piano piegato, centro a filo cornice, bordi verso chi guarda.
      const geo = new THREE.PlaneGeometry(1.28, 0.46, 32, 1);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setZ(i, 0.07 * (x / 0.64) ** 2); }
      geo.computeVertexNormals();
      const centerScreen = new THREE.Mesh(atlasUV(geo, 0, 64, 1024, 384), screenMat);
      centerScreen.position.set(0, monY, -2.278);
      workstationGroup.add(centerScreen);
      for (const [side, ax] of [[-1, 1024], [1, 1408]] as const) {
        const ry = side * -0.42;
        const p = new THREE.Mesh(atlasUV(new THREE.PlaneGeometry(0.52, 0.68), ax, 0, 384, 512), screenMat);
        // A filo della cornice: offset lungo la normale frontale del pannello.
        p.position.set(side * 1.0 + Math.sin(ry) * 0.021, monY + 0.04, -2.22 + Math.cos(ry) * 0.021);
        p.rotation.y = ry;
        workstationGroup.add(p);
      }
    }
    const scrCenter = { x: atlasCtx, t: atlasTex };
    const scrLeft = { x: atlasCtx, t: atlasTex };
    const scrRight = { x: atlasCtx, t: atlasTex };
    const drawScreens = () => {
      const { markets = [], paperTrades = [], mt5Connected: mt5 = false } = propsRef.current;
      const live = markets.filter((m) => m.price != null);
      atlasCtx.fillStyle = '#0a101c'; atlasCtx.fillRect(0, 0, 2048, 512);
      // Centro: candele/linea vere del primo mercato con serie
      {
        const x = scrCenter.x; const Wd = 1024, Hd = 384; x.save(); x.translate(0, 64); x.beginPath(); x.rect(0, 0, Wd, Hd); x.clip();
        x.fillStyle = '#0a101c'; x.fillRect(0, 0, Wd, Hd);
        const m = live.find((q) => (q.candles?.length ?? 0) > 8) ?? live[0];
        x.fillStyle = '#e2e8f0'; x.font = 'bold 30px system-ui'; x.fillText(m ? `${m.symbol} · ${fmtPrice(m.price)}` : 'DATA UNAVAILABLE', 26, 44);
        x.font = '22px system-ui'; x.fillStyle = mt5 ? '#34d399' : '#fbbf24';
        x.fillText(mt5 ? 'MT5 COLLEGATO' : 'MT5 NON COLLEGATO · PAPER NON PROVATO', 560, 44);
        const series = m?.candles?.map((c) => c.close) ?? m?.recentPrices ?? [];
        x.strokeStyle = 'rgba(100,116,139,.35)'; x.lineWidth = 1;
        for (let i = 1; i < 5; i++) { x.beginPath(); x.moveTo(20, 70 + i * 58); x.lineTo(Wd - 90, 70 + i * 58); x.stroke(); }
        if (series.length > 2) {
          const min = Math.min(...series), max = Math.max(...series), span = max - min || 1;
          const px = (i: number) => 24 + (i / (series.length - 1)) * (Wd - 130);
          const py = (v: number) => 340 - ((v - min) / span) * 250;
          x.strokeStyle = '#38bdf8'; x.lineWidth = 3; x.beginPath();
          series.forEach((v, i) => (i ? x.lineTo(px(i), py(v)) : x.moveTo(px(i), py(v))));
          x.stroke();
          x.fillStyle = '#38bdf8'; x.font = 'bold 24px system-ui';
          x.fillText(fmtPrice(series[series.length - 1]), Wd - 100, py(series[series.length - 1]) + 8);
          x.fillStyle = '#94a3b8'; x.font = '20px system-ui';
          x.fillText(fmtPrice(max), Wd - 100, 96); x.fillText(fmtPrice(min), Wd - 100, 344);
        } else { x.fillStyle = '#94a3b8'; x.font = '26px system-ui'; x.fillText('Serie prezzi non disponibile', 26, 200); }
        x.restore();
      }
      // Sinistra: watchlist vera
      {
        const x = scrLeft.x; x.save(); x.translate(1024, 0); x.beginPath(); x.rect(0, 0, 384, 512); x.clip();
        x.fillStyle = '#0a101c'; x.fillRect(0, 0, 384, 512);
        x.fillStyle = '#e2e8f0'; x.font = 'bold 26px system-ui'; x.fillText('WATCHLIST', 20, 40);
        live.slice(0, 11).forEach((m, i) => {
          const y = 86 + i * 39;
          x.fillStyle = '#cbd5e1'; x.font = 'bold 21px system-ui'; x.fillText(m.symbol, 20, y);
          x.fillStyle = '#e2e8f0'; x.font = '21px system-ui'; x.fillText(fmtPrice(m.price), 150, y);
          const ch = m.change24hPct;
          x.fillStyle = ch == null ? '#94a3b8' : ch >= 0 ? '#34d399' : '#f87171';
          x.fillText(ch == null ? 'N/D' : `${ch >= 0 ? '+' : ''}${ch.toFixed(2)}%`, 282, y);
        });
        if (!live.length) { x.fillStyle = '#94a3b8'; x.font = '22px system-ui'; x.fillText('DATA UNAVAILABLE', 20, 120); }
        x.restore();
      }
      // Destra: metriche PAPER vere + log
      {
        const x = scrRight.x; x.save(); x.translate(1408, 0); x.beginPath(); x.rect(0, 0, 384, 512); x.clip();
        x.fillStyle = '#0a101c'; x.fillRect(0, 0, 384, 512);
        const open = paperTrades.filter((t) => t.status === 'APERTO');
        const closed = paperTrades.filter((t) => t.status === 'CHIUSO');
        const pnl = paperTrades.reduce((a, t) => a + (t.pnlEur || 0), 0);
        x.fillStyle = '#e2e8f0'; x.font = 'bold 26px system-ui'; x.fillText('PAPER · NON PROVATO', 20, 40);
        x.font = '23px system-ui'; x.fillStyle = pnl >= 0 ? '#34d399' : '#f87171';
        x.fillText(`PnL ${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)} EUR`, 20, 88);
        x.fillStyle = '#cbd5e1';
        x.fillText(`Aperti ${open.length} · Chiusi ${closed.length}`, 20, 126);
        x.fillText(mt5 ? 'MT5 COLLEGATO' : 'MT5 NON COLLEGATO', 20, 164);
        x.fillStyle = '#94a3b8'; x.font = 'bold 21px system-ui'; x.fillText('ULTIME OPERAZIONI', 20, 214);
        [...paperTrades].slice(-8).reverse().forEach((t, i) => {
          const y = 252 + i * 32;
          x.font = '20px system-ui'; x.fillStyle = '#cbd5e1';
          x.fillText(`${t.symbol} ${t.direction}`, 20, y);
          x.fillStyle = t.pnlEur >= 0 ? '#34d399' : '#f87171';
          x.fillText(`${t.pnlEur >= 0 ? '+' : ''}${t.pnlEur.toFixed(2)}`, 272, y);
        });
        x.restore();
      }
      atlasTex.needsUpdate = true; // un solo upload per i 3 monitor
    };
    drawScreens();
    const screenTimer = window.setInterval(drawScreens, 2000);

    // ---- Sedia ergonomica: seduta, schienale curvo, braccioli, 5 razze
    const chair = PRIVATE_SUITE.chair;
    B(M.leather, 0.54, 0.09, 0.52, chair.x, 0.5, chair.z);
    B(M.leather, 0.52, 0.62, 0.09, chair.x, 0.92, chair.z + 0.3, 0.1, 0, 0);
    B(M.leather, 0.3, 0.16, 0.08, chair.x, 1.32, chair.z + 0.36, 0.1, 0, 0);
    B(M.dark, 0.46, 0.5, 0.03, chair.x, 0.92, chair.z + 0.36, 0.1, 0, 0);
    for (const s of [-1, 1]) {
      B(M.blackMetal, 0.05, 0.24, 0.05, chair.x + s * 0.31, 0.58, chair.z + 0.08);
      B(M.leather, 0.09, 0.035, 0.34, chair.x + s * 0.31, 0.72, chair.z - 0.02);
    }
    C(M.blackMetal, 0.035, 0.035, 0.42, chair.x, 0.26, chair.z, 12);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      B(M.blackMetal, 0.36, 0.035, 0.06, chair.x + Math.cos(a) * 0.19, 0.06, chair.z + Math.sin(a) * 0.19, 0, -a, 0);
      S(M.dark, 0.04, chair.x + Math.cos(a) * 0.36, 0.04, chair.z + Math.sin(a) * 0.36);
    }

    // ---- Lounge: UN loungeGroup, origine al centro del tappeto.
    // Coordinate locali condivise: divano tangente alla parete sinistra,
    // tavolino centrato davanti, lampada ad arco sul lato esterno.
    const loungeGroup = new THREE.Group(); loungeGroup.name = 'loungeGroup';
    loungeGroup.position.set(-2.55, 0, 0.95);
    scene.add(loungeGroup);
    const loungeBag = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const lpush = (mat: THREE.Material, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      geo.applyMatrix4(new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1),
      ));
      const arr = loungeBag.get(mat) ?? []; arr.push(geo); loungeBag.set(mat, arr);
    };
    const LB = (mat: THREE.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
      lpush(mat, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
    const LC = (mat: THREE.Material, rt: number, rb: number, h: number, x = 0, y = 0, z = 0, seg = 18, rx = 0, ry = 0, rz = 0) =>
      lpush(mat, new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, rx, ry, rz);
    // Tappeto centrato (origine del gruppo) + bordo oro
    LC(M.rug, 1.05, 1.05, 0.02, 0, 0.01, 0, 32);
    LC(M.gold, 1.06, 1.06, 0.012, 0, 0.006, 0, 32);
    // Divano tangente alla parete (schienale a x locale -0.87, margine dalla parete)
    LB(M.fabric, 1.7, 0.34, 0.78, -0.45, 0.34, 0, 0, Math.PI / 2, 0);
    LB(M.fabric, 1.7, 0.55, 0.2, -0.87, 0.72, 0, 0, Math.PI / 2, 0);
    for (const sd of [-1, 1]) LB(M.fabric, 0.78, 0.3, 0.2, -0.45, 0.62, sd * 0.78);
    // Cuscini piatti contro lo schienale, lontani dai braccioli (niente blocchi incastrati)
    for (const cz of [-0.4, 0.4]) LB(M.leather, 0.11, 0.38, 0.38, -0.7, 0.68, cz, 0, 0, -0.12);
    // Tavolino piccolo e basso, centrato sul tappeto davanti al divano (non lo tocca)
    LC(M.walnut, 0.26, 0.26, 0.035, 0.18, 0.36, 0, 28);
    LC(M.blackMetal, 0.025, 0.025, 0.33, 0.18, 0.18, 0, 10);
    LC(M.blackMetal, 0.15, 0.17, 0.03, 0.18, 0.015, 0, 20);
    // Lampada ad arco: base sul lato esterno (oltre il bracciolo nord), arco sopra il tappeto
    LC(M.blackMetal, 0.3, 0.34, 0.05, -0.8, 0.025, 1.25, 24);
    {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.8, 0.05, 1.25),
        new THREE.Vector3(-0.8, 1.9, 1.25),
        new THREE.Vector3(-0.55, 2.25, 1.05),
        new THREE.Vector3(0.05, 2.2, 0.75),
      ]);
      lpush(M.blackMetal, new THREE.TubeGeometry(curve, 24, 0.028, 8));
    }
    LC(M.blackMetal, 0.09, 0.19, 0.24, 0.08, 2.08, 0.72, 20, 0.5, 0, -0.35);
    for (const [mat, geos] of loungeBag) {
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      loungeGroup.add(mesh);
    }
    loungeBag.clear();
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe2ae }),
    );
    bulb.position.set(0.1, 2.0, 0.7); loungeGroup.add(bulb);
    const lamp = new THREE.SpotLight(0xffd9a0, 60, 13, Math.PI / 3.1, 0.6, 1.6);
    lamp.position.set(0.1, 2.05, 0.7);
    lamp.target.position.set(0.2, 0, 0);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(budget.shadowMapPx, budget.shadowMapPx);
    loungeGroup.add(lamp, lamp.target);

    C(M.dark, 0.26, 0.2, 0.42, 3.45, 0.21, 2.3, 20);
    for (let i = 0; i < 10; i++) {
      push(M.leaf, new THREE.ConeGeometry(0.09, 0.95, 5),
        3.45 + Math.cos(i * 0.63) * 0.15, 0.85, 2.3 + Math.sin(i * 0.63) * 0.15,
        -Math.sin(i * 0.63) * 0.5, 0, Math.cos(i * 0.63) * 0.5);
    }
    // Quadro parete destra con gradiente mare
    B(M.blackMetal, 0.05, 1.05, 1.55, W / 2 - 0.12, 1.75, 0.6);
    {
      const art = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.92), new THREE.MeshBasicMaterial({ map: seaTex }));
      art.position.set(W / 2 - 0.155, 1.75, 0.6); art.rotation.y = -Math.PI / 2; scene.add(art);
    }

    // Pozzanghera: bordo bagnato scuro + acqua shader Fresnel/ripple
    const wet = new THREE.Mesh(new THREE.CircleGeometry(1, 36), M.wet);
    wet.rotation.x = -Math.PI / 2; wet.position.set(1.55, 0.008, 0.65);
    wet.scale.set(TEST_ROOM.puddle.widthM / 2 + 0.16, TEST_ROOM.puddle.depthM / 2 + 0.14, 1);
    wet.receiveShadow = true; scene.add(wet);
    const puddle = new THREE.Mesh(
      new THREE.CircleGeometry(1, 36),
      makeWaterMaterial(0.5, 0.5, 0x14506e, 0x4db8cc),
    );
    puddle.rotation.x = -Math.PI / 2; puddle.position.set(1.55, 0.016, 0.65);
    puddle.scale.set(TEST_ROOM.puddle.widthM / 2, TEST_ROOM.puddle.depthM / 2, 1);
    scene.add(puddle);
    const ripples: THREE.Mesh[] = [];
    for (let i = 0; i < 2; i++) {
      const r = new THREE.Mesh(
        new THREE.RingGeometry(0.16, 0.185, 32),
        new THREE.MeshBasicMaterial({ color: 0xbfe6f7, transparent: true, opacity: 0.35, depthWrite: false }),
      );
      r.rotation.x = -Math.PI / 2; r.position.set(1.35 + i * 0.45, 0.02, 0.55 + i * 0.2);
      scene.add(r); ripples.push(r);
    }

    // Tre gradini veri + pianerottolo, bordo LED ciano, parapetto vetro
    const st = TEST_ROOM.steps;
    for (let i = 0; i < st.count; i++) {
      const topY = (i + 1) * st.riseM;
      B(M.walnut, st.widthM, topY, st.treadM, 2.15 + st.widthM / 2, topY / 2, -1.15 - st.treadM * (i + 0.5));
      B(M.ledCyan, st.widthM, 0.018, 0.02, 2.15 + st.widthM / 2, topY - 0.012, -1.15 - st.treadM * i - 0.012);
    }
    B(M.walnut, st.widthM, st.count * st.riseM, 0.95, 2.15 + st.widthM / 2, (st.count * st.riseM) / 2, -1.15 - st.treadM * st.count - 0.475);
    B(M.glass, 0.04, 0.8, 1.8, 2.12, 0.72, -1.95);
    B(M.blackMetal, 0.05, 0.04, 1.84, 2.12, 1.14, -1.95);

    // Costruisci le fusioni statiche
    for (const [mat, geos] of bag) {
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = mat !== M.wall && mat !== M.ceiling && mat !== M.floor && mat !== M.glass;
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
    bag.clear();

    const owner = buildOwnerCharacter();
    owner.group.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()); m.castShadow = Math.max(size.x, size.y, size.z) > 0.18 && Math.min(size.x, size.y, size.z) > 0.035; });
    owner.group.position.set(0.9, 0, 0.75);
    owner.group.rotation.y = Math.PI;
    scene.add(owner.group);

    const prints: Array<{ mesh: THREE.Mesh; life: number }> = [];
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.29), new THREE.MeshBasicMaterial({ color: 0x0a0d12, transparent: true, opacity: 0, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); prints.push({ mesh: m, life: 0 });
    }
    let printCursor = 0;

    let yaw = 0, pitch = 0.3, camDist = portrait ? 4.8 : 4.4, heading = Math.PI, walkPhase = 0, lastStep = 0;
    let introView = true;
    let lookYaw = 0, lookPitch = 0; // sguardo da seduto
    camera.position.set(portrait ? 3.1 : 3.45, 2.35, 2.55);
    const keys = new Set<string>();
    const pointers = new Map<number, { x: number; y: number }>();
    let pinch = 0, lastX = 0, lastY = 0, dragging = false;
    const onPointerDown = (e: PointerEvent) => { introView = false; pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); dragging = true; lastX = e.clientX; lastY = e.clientY; el.setPointerCapture(e.pointerId); };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (seatedRef.current) {
        lookYaw = THREE.MathUtils.clamp(lookYaw - (e.clientX - lastX) * 0.003, -0.85, 0.85);
        lookPitch = THREE.MathUtils.clamp(lookPitch - (e.clientY - lastY) * 0.0025, -0.4, 0.4);
        lastX = e.clientX; lastY = e.clientY; return;
      }
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0) camDist = THREE.MathUtils.clamp(camDist * (pinch / Math.max(20, d)), 2.2, 8);
        pinch = d; return;
      }
      yaw -= (e.clientX - lastX) * 0.0045;
      pitch = THREE.MathUtils.clamp(pitch + (e.clientY - lastY) * 0.0032, -0.05, 1.05);
      lastX = e.clientX; lastY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => { pointers.delete(e.pointerId); pinch = 0; if (!pointers.size) dragging = false; };
    const onWheel = (e: WheelEvent) => { e.preventDefault(); if (!seatedRef.current) camDist = THREE.MathUtils.clamp(camDist * (e.deltaY > 0 ? 1.12 : 0.89), 2.2, 8); };
    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (/^(Key[WASD]|Arrow|Shift)/.test(e.code)) { introView = false; keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    const onBlur = () => { keys.clear(); pointers.clear(); dragging = false; };
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    apiRef.current.stand = () => {
      owner.group.visible = true;
      owner.group.position.set(1.05, 0, -0.55);
      heading = Math.PI; owner.group.rotation.y = heading;
      introView = false; yaw = 0; pitch = 0.3;
    };

    const resize = () => {
      const w = mount.clientWidth || 1, h = mount.clientHeight || 1;
      camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(mount);

    const samples: number[] = [];
    resetStatsRef.current = () => { samples.length = 0; };
    let raf = 0, lastT = performance.now(), lastStats = 0, lastQuality = performance.now(), tier = 0, fpsEma = 60;
    let wasNear = false, lastNearCheck = 0;
    const colliders = [
      { x: -3.35, z: 2.2, r: 0.45 }, { x: 0, z: -2.05, r: 1.05 }, { x: chair.x, z: chair.z, r: 0.42 },
      { x: 3.45, z: 2.3, r: 0.45 }, { x: -3.0, z: 0.95, r: 0.85 },
    ];
    // Vettori preallocati: zero allocazioni per frame/transizione (niente picchi FPS).
    const vFwd = new THREE.Vector3(), vRight = new THREE.Vector3(), vMove = new THREE.Vector3();
    const vLook = new THREE.Vector3(), vCam = new THREE.Vector3(), vSeat = new THREE.Vector3(
      PRIVATE_SUITE.seatedCamera.x, PRIVATE_SUITE.seatedCamera.y, PRIVATE_SUITE.seatedCamera.z);
    const vSeatLook = new THREE.Vector3(), vIntro = new THREE.Vector3(portrait ? 3.1 : 3.45, 2.35, 2.55);
    let seatedSince = 0, wasSeated = false;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) { lastT = performance.now(); return; }
      const now = performance.now();
      waterClock.value = now / 1000;
      const rawMs = now - lastT;
      const dt = Math.min(0.05, rawMs / 1000);
      lastT = now;
      if (rawMs > 0 && rawMs < 1000) {
        samples.push(rawMs);
        if (samples.length > 900) samples.shift();
        fpsEma = fpsEma * 0.95 + (1000 / rawMs) * 0.05;
      }
      if (now - lastQuality > 2500) {
        lastQuality = now;
        const next = nextQualityTier(tier, fpsEma, quality.targetFps);
        if (next !== tier) {
          tier = next;
          renderer.setPixelRatio(pixelRatioForTier(tier, quality.pixelRatioCap));
          renderer.shadowMap.enabled = tier < 2;
          resize();
        }
      }
      ripples.forEach((r, i) => {
        const ph = ((now / 1600) + i * 0.5) % 1;
        r.scale.setScalar(0.5 + ph * 2.6);
        (r.material as THREE.MeshBasicMaterial).opacity = 0.35 * (1 - ph);
      });

      const isSeated = seatedRef.current;
      const seatTransition = isSeated && now - seatedSince < 700;
      owner.group.visible = !isSeated;
      if (now - lastNearCheck > 200) {
        lastNearCheck = now;
        const d = Math.hypot(owner.group.position.x - chair.x, owner.group.position.z - chair.z);
        const near = !isSeated && d < 1.7;
        if (near !== wasNear) { wasNear = near; setNearChair(near); }
      }

      if (!isSeated) {
        if (Math.abs(camera.fov - baseFov) > 0.05) { camera.fov += (baseFov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); }
        const fwd = vFwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        const right = vRight.set(Math.cos(yaw), 0, -Math.sin(yaw));
        let ix = ((keys.has('KeyD') || keys.has('ArrowRight')) ? 1 : 0) - ((keys.has('KeyA') || keys.has('ArrowLeft')) ? 1 : 0) + joyRef.current.x;
        let iz = ((keys.has('KeyW') || keys.has('ArrowUp')) ? 1 : 0) - ((keys.has('KeyS') || keys.has('ArrowDown')) ? 1 : 0) - joyRef.current.y;
        const mag = Math.hypot(ix, iz);
        if (mag > 1) { ix /= mag; iz /= mag; }
        const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || mag > 0.93;
        const speed = (run ? 4.6 : 2.4) * Math.min(1, mag);
        const move = vMove.set(0, 0, 0).addScaledVector(fwd, iz).addScaledVector(right, ix);
        if (mag > 0.08 && move.lengthSq() > 0) {
          move.normalize();
          const prevX = owner.group.position.x, prevZ = owner.group.position.z, prevY = owner.group.position.y;
          owner.group.position.x = THREE.MathUtils.clamp(prevX + move.x * speed * dt, -W / 2 + 0.45, W / 2 - 0.45);
          owner.group.position.z = THREE.MathUtils.clamp(prevZ + move.z * speed * dt, -D / 2 + 0.45, D / 2 - 0.45);
          const groundY = testRoomGroundY(owner.group.position.x, owner.group.position.z);
          if (Math.abs(groundY - prevY) > 0.22) { owner.group.position.x = prevX; owner.group.position.z = prevZ; }
          else owner.group.position.y = groundY;
          for (const c of colliders) {
            const dx = owner.group.position.x - c.x, dz = owner.group.position.z - c.z;
            const d = Math.hypot(dx, dz);
            if (d < c.r && d > 0.001) { owner.group.position.x = c.x + (dx / d) * c.r; owner.group.position.z = c.z + (dz / d) * c.r; }
          }
          const target = Math.atan2(move.x, move.z);
          let dh = target - heading;
          while (dh > Math.PI) dh -= Math.PI * 2;
          while (dh < -Math.PI) dh += Math.PI * 2;
          heading += dh * Math.min(1, dt * 10);
          owner.group.rotation.y = heading;
          walkPhase += (speed * dt) / 0.78 * Math.PI;
          const aheadY = testRoomGroundY(owner.group.position.x + move.x * 0.5, owner.group.position.z + move.z * 0.5);
          owner.setWalk(walkPhase, speed, aheadY - owner.group.position.y);
          const stepIndex = Math.floor(walkPhase / Math.PI);
          if (stepIndex !== lastStep) {
            lastStep = stepIndex;
            const side = stepIndex % 2 === 0 ? -0.11 : 0.11;
            const slot = prints[printCursor++ % prints.length];
            slot.mesh.position.set(owner.group.position.x + Math.cos(heading) * side, owner.group.position.y + 0.02, owner.group.position.z - Math.sin(heading) * side);
            slot.mesh.rotation.z = -heading; slot.mesh.visible = true; slot.life = 1;
          }
        } else owner.setWalk(now / 1000, 0);

        if (joyRef.current.x || joyRef.current.y) introView = false;
        const look = vLook.set(owner.group.position.x, owner.group.position.y + 1.45, owner.group.position.z);
        const horiz = Math.cos(pitch) * camDist;
        const camTarget = vCam.set(look.x - fwd.x * horiz, look.y + Math.sin(pitch) * camDist + 0.35, look.z - fwd.z * horiz);
        camTarget.x = THREE.MathUtils.clamp(camTarget.x, -W / 2 + 0.35, W / 2 - 0.35);
        camTarget.z = THREE.MathUtils.clamp(camTarget.z, -D / 2 + 0.35, D / 2 - 0.35);
        camTarget.y = THREE.MathUtils.clamp(camTarget.y, 0.55, H - 0.18);
        if (introView) {
          camera.position.lerp(vIntro, 1 - Math.exp(-dt * 5));
          camera.lookAt(-0.55, 0.85, -1.5);
        } else {
          camera.position.lerp(camTarget, 1 - Math.exp(-dt * 8));
          camera.lookAt(look.x + fwd.x * 1.6, look.y + 0.12, look.z + fwd.z * 1.6);
        }
      } else {
        // Seduto: prima persona dietro i monitor, transizione fluida.
        if (!wasSeated) { seatedSince = now; keys.clear(); joyRef.current.x = 0; joyRef.current.y = 0; }
        camera.position.lerp(vSeat, 1 - Math.exp(-dt * 4.5));
        // FOV leggermente più largo da seduto: i 3 monitor fanno da cornice
        const targetFov = baseFov + 6;
        if (Math.abs(camera.fov - targetFov) > 0.05) { camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); }
        const lookTarget = vSeatLook.set(
          Math.sin(lookYaw) * 2.2,
          1.14 + lookPitch * 1.6, // centro monitor
          PRIVATE_SUITE.monitorZ,
        );
        camera.lookAt(lookTarget);
      }

      wasSeated = isSeated;
      for (const slot of prints) {
        if (slot.life > 0) {
          slot.life = Math.max(0, slot.life - dt / 5);
          (slot.mesh.material as THREE.MeshBasicMaterial).opacity = slot.life * 0.3;
          if (slot.life === 0) slot.mesh.visible = false;
        }
      }
      renderer.render(scene, camera);
      if (statsRef.current && !seatTransition && now - lastStats > 500) {
        lastStats = now;
        const stats = frameStats(samples);
        const verdict = fpsVerdict(stats, quality.targetFps);
        const calls = renderer.info.render.calls;
        const tris = renderer.info.render.triangles;
        const budgetOk = calls <= budget.maxDrawCalls && tris <= budget.maxTriangles;
        statsRef.current.textContent =
          (stats.samples < 10
            ? `FPS raccolgo frame veri… · target ${quality.targetFps} · ${verdict}\n`
            : `FPS ${stats.avgFps.toFixed(0)}/${quality.targetFps} · 1% low ${stats.onePercentLowFps.toFixed(0)} · p95 ${stats.p95FrameMs.toFixed(1)}ms · ${verdict}\n`) +
          `draw ${calls}/${budget.maxDrawCalls} · tri ${(tris / 1000).toFixed(0)}k/${budget.maxTriangles / 1000}k · tex ${budget.textureMaxPx}px · 1 luce · qualità ${tier} · asset ${budgetOk ? 'OK' : 'OVER'}`;
      }
    };
    tick();
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); window.clearInterval(screenTimer);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerUp);
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((m) => { (m as THREE.MeshStandardMaterial).map?.dispose?.(); m.dispose(); });
      });
      renderer.dispose(); renderer.forceContextLoss(); mount.removeChild(renderer.domElement);
    };
  }, []);

  const joyPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    if (m < 0.12) { dx = 0; dy = 0; }
    joyRef.current = { x: dx, y: dy };
    if (knobRef.current) knobRef.current.style.transform = `translate(calc(-50% + ${dx * 34}px), calc(-50% + ${dy * 34}px))`;
  };
  const joyEnd = () => { joyRef.current = { x: 0, y: 0 }; if (knobRef.current) knobRef.current.style.transform = 'translate(-50%,-50%)'; };

  const markets = (props.markets ?? []).filter((m) => m.price != null).slice(0, 6);
  const trades = props.paperTrades ?? [];
  const open = trades.filter((t) => t.status === 'APERTO');
  const pnl = trades.reduce((a, t) => a + (t.pnlEur || 0), 0);

  return (
    <div className="relative w-full h-full min-h-0">
      <div ref={mountRef} className="absolute inset-0" aria-label="Private Trading Suite Nexus: pareti antracite, doghe acustiche, finestra sul mare, scrivania noce con tre monitor veri, sedia ergonomica, lampada ad arco, tre gradini, padrone cammina e si siede, FPS e budget asset veri" />
      {!seated && (<div className="absolute left-3 top-3 z-10 rounded-xl bg-[#0b1220]/92 backdrop-blur text-white px-3 py-2 text-[12px] leading-snug pointer-events-none select-none">
        <div className="font-semibold">Private Trading Suite · asset + FPS</div>
        <div className="text-white/75">Doghe · mare · 3 monitor · seduta</div>
        <div ref={statsRef} className="whitespace-pre-line text-emerald-200 mt-1">FPS …</div>
      </div>)}
      {!seated && (<div className="absolute right-3 top-3 z-20 flex gap-2">
        <button onClick={() => resetStatsRef.current()} className="rounded-full bg-[#0b1220]/92 text-white text-[11px] px-3 py-1.5">Reset FPS</button>
        <button onClick={onExit} className="rounded-full bg-[#0b1220]/92 text-white text-[11px] px-3 py-1.5">Nexus grande</button>
      </div>)}

      {!seated && nearChair && (
        <button
          onClick={sit}
          className="absolute left-1/2 bottom-36 z-20 -translate-x-1/2 rounded-full bg-amber-400 text-black font-semibold text-sm px-6 py-3 shadow-xl"
        >
          Siediti
        </button>
      )}
      {!seated && !nearChair && (
        <button
          onClick={sit}
          className="absolute right-3 bottom-14 z-20 rounded-full bg-[#0b1220]/92 text-white text-[12px] px-4 py-2"
        >
          Siediti alla postazione
        </button>
      )}

      {seated && (
        <>
          <button onClick={stand} className="absolute right-3 top-3 z-40 rounded-full bg-amber-400 text-black font-bold text-sm px-6 py-2.5 shadow-xl">Alzati</button>
          <div className="absolute left-2 right-2 bottom-2 z-30 rounded-2xl bg-[#0b1220]/92 backdrop-blur text-white shadow-2xl">
            <button onClick={() => setDockOpen((v) => !v)} className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left">
              <span className="text-[12px] truncate">
                <span className="font-semibold">{markets[0] ? `${markets[0].symbol} ${fmtPrice(markets[0].price)}` : 'DATA UNAVAILABLE'}</span>
                {' · '}{props.mt5Connected ? 'MT5 COLLEGATO' : 'MT5 NON COLLEGATO'} · PAPER{' '}
                <span className={pnl >= 0 ? 'text-emerald-300' : 'text-red-300'}>{pnl >= 0 ? '+' : ''}{pnl.toFixed(2)} EUR</span>
              </span>
              <span className="shrink-0 rounded-full bg-white/10 text-[11px] px-3 py-1">{dockOpen ? 'Chiudi dati' : 'Dati · Nota'}</span>
            </button>
            {dockOpen && (
              <div className="max-h-[32vh] overflow-y-auto px-3 pb-3">
                <div className="text-[12px] text-white/80">PAPER NON PROVATO · aperti {open.length} · agenti {props.agentsCount ?? 30}/30 · stessi dati dei monitor 3D</div>
                <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[13px]">
                  {markets.length ? markets.map((m) => (
                    <div key={m.symbol} className="flex justify-between gap-2">
                      <span className="font-semibold">{m.symbol}</span>
                      <span>{fmtPrice(m.price)}</span>
                      <span className={m.change24hPct == null ? 'text-white/60' : m.change24hPct >= 0 ? 'text-emerald-300' : 'text-red-300'}>
                        {m.change24hPct == null ? 'N/D' : `${m.change24hPct >= 0 ? '+' : ''}${m.change24hPct.toFixed(2)}%`}
                      </span>
                    </div>
                  )) : <div className="text-white/70">DATA UNAVAILABLE</div>}
                </div>
                {open.slice(0, 4).map((t) => (
                  <div key={t.ticketId} className="mt-1 flex justify-between text-[12px] text-white/85">
                    <span>{t.symbol} {t.direction} · SL {fmtPrice(t.stopLoss)} · TP {fmtPrice(t.takeProfit)}</span>
                    <span className={t.pnlEur >= 0 ? 'text-emerald-300' : 'text-red-300'}>{t.pnlEur >= 0 ? '+' : ''}{t.pnlEur.toFixed(2)} EUR</span>
                  </div>
                ))}
                <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nota rapida…" rows={2}
                  className="mt-2 w-full rounded-xl bg-white/10 text-white placeholder-white/50 text-[13px] px-3 py-2 outline-none" />
                <div className="text-[11px] text-white/60">Trascina per guardare i 3 monitor · Alzati in alto per uscire</div>
              </div>
            )}
          </div>
        </>
      )}

      {!seated && (
        <>
          <div
            role="application" aria-label="Joystick Private Trading Suite"
            className="absolute left-4 bottom-4 z-10 w-28 h-28 rounded-full border border-white/40 bg-black/30 backdrop-blur-sm touch-none select-none"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); joyPointer(e); }}
            onPointerMove={(e) => { if (e.buttons) joyPointer(e); }}
            onPointerUp={joyEnd} onPointerCancel={joyEnd}
          >
            <div ref={knobRef} className="absolute left-1/2 top-1/2 w-12 h-12 rounded-full bg-white/85 shadow" style={{ transform: 'translate(-50%,-50%)' }} />
          </div>
          <div className="absolute right-3 bottom-3 z-10 rounded-full bg-black/45 text-white/90 text-[11px] px-3 py-1 pointer-events-none select-none">WASD/joystick · vicino alla sedia: Siediti · sali 3 gradini</div>
        </>
      )}
    </div>
  );
}
