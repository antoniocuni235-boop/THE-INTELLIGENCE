import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Agent, AgentDialogue, MarketSnapshot, NewsItem, PaperTrade, ProfitLoungeStatus, StudyRecord, AgentWorkTask } from '../shared/types';
import { FLAT_SHELL } from '../shared/flatShell';

interface Office3DSceneProps {
  agents: Agent[]; markets: MarketSnapshot[]; paperTrades: PaperTrade[]; studies: StudyRecord[];
  workTasks?: AgentWorkTask[]; agentDialogues: AgentDialogue[]; news?: NewsItem[];
  activeMeetingSummary: string | null; mt5StatusLabel: string; mt5Connected?: boolean;
  mt5AccountMode?: string; activeStrategyLabel: string; paused: boolean;
  profitLounge?: ProfitLoungeStatus; killSwitchActive?: boolean; focusedAgentId?: string | null;
  onClearFocusAgent?: () => void; onSelectAgent: (agent: Agent) => void; fullHeight?: boolean;
}

function marbleTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const x = c.getContext('2d')!;
  x.fillStyle = '#eef0ee'; x.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 90; i++) {
    x.strokeStyle = `rgba(120,130,140,${0.05 + Math.random() * 0.16})`;
    x.lineWidth = 1 + Math.random() * 2;
    x.beginPath();
    let px = Math.random() * 1024, py = Math.random() * 1024;
    x.moveTo(px, py);
    for (let j = 0; j < 7; j++) { px += (Math.random() - 0.3) * 220; py += (Math.random() - 0.5) * 160; x.lineTo(px, py); }
    x.stroke();
  }
  x.strokeStyle = 'rgba(90,100,110,.35)'; x.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    x.beginPath(); x.moveTo(i * 256, 0); x.lineTo(i * 256, 1024); x.stroke();
    x.beginPath(); x.moveTo(0, i * 256); x.lineTo(1024, i * 256); x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 3);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function seaTexture() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024;
  const x = c.getContext('2d')!;
  const sky = x.createLinearGradient(0, 0, 0, 560);
  sky.addColorStop(0, '#8fd3f4'); sky.addColorStop(0.65, '#dff4fb'); sky.addColorStop(1, '#fff2d8');
  x.fillStyle = sky; x.fillRect(0, 0, 2048, 560);
  const sea = x.createLinearGradient(0, 560, 0, 1024);
  sea.addColorStop(0, '#35b6d9'); sea.addColorStop(1, '#0877a8');
  x.fillStyle = sea; x.fillRect(0, 560, 2048, 464);
  x.fillStyle = 'rgba(255,255,255,.75)';
  for (let i = 0; i < 260; i++) x.fillRect(Math.random() * 2048, 575 + Math.random() * 420, 20 + Math.random() * 90, 2);
  x.fillStyle = '#f7e3ae'; x.fillRect(0, 545, 2048, 24);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function Office3DScene(_props: Office3DSceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const { width: W, depth: D, height: H } = FLAT_SHELL;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xbfe6f7);
    const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 500);
    const portrait = mount.clientHeight > mount.clientWidth;
    camera.position.set(portrait ? 0 : 42, portrait ? 34 : 30, portrait ? 72 : 58);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, portrait ? 1.5 : 1.85));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    mount.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 2.5, 0);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 18; controls.maxDistance = 130;

    scene.add(new THREE.HemisphereLight(0xffffff, 0xb8c8d0, 2.2));
    const sun = new THREE.DirectionalLight(0xfff2d8, 3.2);
    sun.position.set(45, 55, 25); sun.castShadow = true;
    sun.shadow.mapSize.set(portrait ? 1024 : 2048, portrait ? 1024 : 2048);
    sun.shadow.camera.left = -55; sun.shadow.camera.right = 55;
    sun.shadow.camera.top = 45; sun.shadow.camera.bottom = -45;
    scene.add(sun);

    // Panorama mare intorno, fuori dalla struttura.
    const sea = seaTexture();
    const backdrop = new THREE.Mesh(
      new THREE.CylinderGeometry(150, 150, 80, 64, 1, true),
      new THREE.MeshBasicMaterial({ map: sea, side: THREE.BackSide }),
    );
    backdrop.position.y = 24; scene.add(backdrop);

    // Pavimento unico, piatto, dritto, marmo pulito.
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(W, 0.35, D),
      new THREE.MeshPhysicalMaterial({ map: marbleTexture(), roughness: 0.16, metalness: 0.02, clearcoat: 0.65, clearcoatRoughness: 0.18 }),
    );
    floor.position.y = -0.175; floor.receiveShadow = true; scene.add(floor);

    // Tetto/soffitto tutto chiuso, piatto e dritto.
    const ceiling = new THREE.Mesh(
      new THREE.BoxGeometry(W + 1.2, 0.55, D + 1.2),
      new THREE.MeshStandardMaterial({ color: 0xf7f7f4, roughness: 0.55 }),
    );
    ceiling.position.y = H + 0.275; ceiling.castShadow = true; scene.add(ceiling);
    const ceilingInner = new THREE.Mesh(
      new THREE.PlaneGeometry(W, D),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide }),
    );
    ceilingInner.rotation.x = Math.PI / 2; ceilingInner.position.y = H - 0.02; scene.add(ceilingInner);

    // Luci soffitto dritte e pulite.
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff6dd });
    for (let ix = -3; ix <= 3; ix++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, D - 5), lightMat);
      strip.position.set(ix * 8, H - 0.08, 0); scene.add(strip);
    }

    // Vetrate dritte su tutti i lati + montanti puliti.
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xcfefff, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0,
      transmission: 0.35, side: THREE.DoubleSide,
    });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x2f3b44, roughness: 0.35, metalness: 0.65 });
    const addGlassWall = (w: number, x: number, z: number, rotY: number) => {
      const g = new THREE.Group();
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, H), glassMat);
      glass.position.y = H / 2; g.add(glass);
      const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, 0.28), frameMat); top.position.y = H; g.add(top);
      const bottom = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, 0.28), frameMat); bottom.position.y = 0.14; g.add(bottom);
      const count = Math.round(w / 4);
      for (let i = 0; i <= count; i++) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, H, 0.18), frameMat);
        m.position.set(-w / 2 + (i * w) / count, H / 2, 0); m.castShadow = true; g.add(m);
      }
      const mid = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.12), frameMat); mid.position.y = H * 0.55; g.add(mid);
      g.position.set(x, 0, z); g.rotation.y = rotY; scene.add(g);
    };
    addGlassWall(W, 0, -D / 2, 0);
    addGlassWall(W, 0, D / 2, Math.PI);
    addGlassWall(D, -W / 2, 0, Math.PI / 2);
    addGlassWall(D, W / 2, 0, -Math.PI / 2);

    const resize = () => {
      const w = mount.clientWidth || 1, h = mount.clientHeight || 1;
      camera.aspect = w / h; camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(mount);
    let raf = 0;
    const tick = () => { controls.update(); renderer.render(scene, camera); raf = requestAnimationFrame(tick); };
    tick();
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose()); else mat?.dispose?.();
      });
      renderer.dispose(); mount.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={mountRef} className="w-full h-full min-h-0" aria-label="Struttura grande piatta vuota con pavimento in marmo, tetto chiuso e finestre su tutti i lati" />;
}
