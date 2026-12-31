import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { Agent, AgentDialogue, MarketSnapshot, NewsItem, PaperTrade, ProfitLoungeStatus, StudyRecord, AgentWorkTask } from '../shared/types';
import { FLAT_SHELL } from '../shared/flatShell';
import windowPhotoUrl from '../assets/window-photo.webp';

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
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(8, 5);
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
    const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 600);
    const portrait = mount.clientHeight > mount.clientWidth;
    camera.position.set(0, portrait ? 5 : 4.2, portrait ? 16 : 14);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, portrait ? 1.5 : 1.85));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    mount.appendChild(renderer.domElement);

    // Look 360 da dentro: trascina (touch/mouse) per girare davanti/dietro/lati.
    // WASD/frecce muovono piano dentro la struttura, sempre restando dentro.
    let yaw = 0; // 0 = vetrata davanti (-Z); PI = muro dietro (+Z)
    let pitch = 0.06;
    const keys = new Set<string>();
    let dragging = false; let lastX = 0; let lastY = 0;
    const el = renderer.domElement;
    el.style.touchAction = 'none'; el.style.cursor = 'grab';
    const onPointerDown = (e: PointerEvent) => { dragging = true; lastX = e.clientX; lastY = e.clientY; el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      yaw -= (e.clientX - lastX) * 0.0042;
      pitch = THREE.MathUtils.clamp(pitch - (e.clientY - lastY) * 0.0032, -0.55, 0.75);
      lastX = e.clientX; lastY = e.clientY;
    };
    const onPointerUp = () => { dragging = false; el.style.cursor = 'grab'; };
    const onKeyDown = (e: KeyboardEvent) => { if (/^(Key[WASD]|Arrow)/.test(e.code)) keys.add(e.code); };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    scene.add(new THREE.HemisphereLight(0xffffff, 0xb8c8d0, 2.2));
    const sun = new THREE.DirectionalLight(0xfff2d8, 3.2);
    sun.position.set(35, 70, -90); sun.castShadow = true;
    sun.shadow.mapSize.set(portrait ? 1024 : 2048, portrait ? 1024 : 2048);
    sun.shadow.camera.left = -75; sun.shadow.camera.right = 75;
    sun.shadow.camera.top = 60; sun.shadow.camera.bottom = -60;
    scene.add(sun);

    // Fuori vetrata: foto originale padrone, grande, pulita, non deformata
    // (aspect 736x1313 rispettato). Animazione leggera shader: acqua/riflessi
    // sotto, palme/cielo sopra, centro stabile. Distorsione UV minima.
    const backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(340, 130),
      new THREE.MeshBasicMaterial({ map: seaTexture() }),
    );
    backdrop.position.set(0, 38, -118); scene.add(backdrop);
    const photoTex = new THREE.TextureLoader().load(windowPhotoUrl);
    photoTex.colorSpace = THREE.SRGBColorSpace; photoTex.anisotropy = 8;
    const photoUniforms = { uMap: { value: photoTex }, uTime: { value: 0 } };
    const photoMat = new THREE.ShaderMaterial({
      uniforms: photoUniforms,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `
        uniform sampler2D uMap; uniform float uTime; varying vec2 vUv;
        void main(){
          vec2 uv = vUv;
          float water = smoothstep(0.52, 0.05, uv.y);
          uv.x += sin(uv.y*90.0 + uTime*1.4) * 0.0016 * water;
          uv.y += sin(uv.x*70.0 + uTime*0.9) * 0.0009 * water;
          float breeze = smoothstep(0.55, 1.0, uv.y);
          uv.x += sin(uTime*0.55 + uv.y*7.0) * 0.0011 * breeze;
          float shimmer = 1.0 + sin(uv.x*160.0 + uv.y*120.0 + uTime*2.0) * 0.018 * water;
          vec4 c = texture2D(uMap, uv);
          gl_FragColor = vec4(c.rgb * shimmer, 1.0);
        }`,
    });
    const photoH = 150; const photoW = photoH * (736 / 1313);
    const photo = new THREE.Mesh(new THREE.PlaneGeometry(photoW, photoH), photoMat);
    photo.position.set(0, 42, -104); scene.add(photo);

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
    for (let ix = -5; ix <= 5; ix++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, D - 5), lightMat);
      strip.position.set(ix * 10, H - 0.08, 0); scene.add(strip);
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
    // Solo davanti vetro. Dietro e lati: muri solidi puliti.
    addGlassWall(W, 0, -D / 2, 0);
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf3f1ec, roughness: 0.72 });
    const wallTrimMat = new THREE.MeshStandardMaterial({ color: 0xd8cfc0, roughness: 0.5, metalness: 0.12 });
    const addSolidWall = (w: number, x: number, z: number, rotY: number) => {
      const g = new THREE.Group();
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, H, 0.55), wallMat);
      wall.position.y = H / 2; wall.receiveShadow = true; g.add(wall);
      const panels = Math.max(4, Math.round(w / 12));
      for (let i = 0; i <= panels; i++) {
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.14, H, 0.08), wallTrimMat);
        seam.position.set(-w / 2 + (i * w) / panels, H / 2, -0.32); g.add(seam);
      }
      for (const y of [0.35, H * 0.52, H - 0.35]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, 0.08), wallTrimMat);
        rail.position.set(0, y, -0.32); g.add(rail);
      }
      g.position.set(x, 0, z); g.rotation.y = rotY; scene.add(g);
    };
    addSolidWall(W, 0, D / 2, 0);
    addSolidWall(D, -W / 2, 0, -Math.PI / 2);
    addSolidWall(D, W / 2, 0, Math.PI / 2);
    // Parete dietro completa, enorme e pulita come la vetrata davanti:
    // grande pannello centrale a tutta altezza con cornice oro sottile.
    const backPanel = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.62, H * 0.78, 0.18),
      new THREE.MeshStandardMaterial({ color: 0xe9e4d8, roughness: 0.6 }),
    );
    backPanel.position.set(0, H * 0.47, D / 2 - 0.42); backPanel.receiveShadow = true; scene.add(backPanel);
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xc9a45c, roughness: 0.32, metalness: 0.75 });
    const bw = W * 0.62, bh = H * 0.78, by = H * 0.47, bz = D / 2 - 0.55;
    for (const [w2, h2, x2, y2] of [[bw, 0.18, 0, by + bh / 2], [bw, 0.18, 0, by - bh / 2], [0.18, bh, -bw / 2, by], [0.18, bh, bw / 2, by]] as const) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(w2, h2, 0.1), goldMat);
      trim.position.set(x2, y2, bz); scene.add(trim);
    }
    for (let i = -2; i <= 2; i++) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.1, bh, 0.06), wallTrimMat);
      seam.position.set(i * bw / 5, by, bz); scene.add(seam);
    }

    const resize = () => {
      const w = mount.clientWidth || 1, h = mount.clientHeight || 1;
      camera.aspect = w / h; camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(mount);
    let raf = 0; let lastT = performance.now();
    const tick = () => {
      const now = performance.now(); photoUniforms.uTime.value = now / 1000; const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
      const speed = 14 * dt;
      const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      if (keys.has('KeyW') || keys.has('ArrowUp')) camera.position.addScaledVector(fwd, speed);
      if (keys.has('KeyS') || keys.has('ArrowDown')) camera.position.addScaledVector(fwd, -speed);
      if (keys.has('KeyA') || keys.has('ArrowLeft')) camera.position.addScaledVector(right, -speed);
      if (keys.has('KeyD') || keys.has('ArrowRight')) camera.position.addScaledVector(right, speed);
      camera.position.x = THREE.MathUtils.clamp(camera.position.x, -W / 2 + 4, W / 2 - 4);
      camera.position.y = portrait ? 5 : 4.2;
      camera.position.z = THREE.MathUtils.clamp(camera.position.z, -D / 2 + 4, D / 2 - 4);
      const look = new THREE.Vector3(
        camera.position.x - Math.sin(yaw) * Math.cos(pitch),
        camera.position.y + Math.sin(pitch),
        camera.position.z - Math.cos(yaw) * Math.cos(pitch),
      );
      camera.lookAt(look);
      renderer.render(scene, camera); raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf); ro.disconnect();
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose()); else mat?.dispose?.();
      });
      photoTex.dispose(); renderer.dispose(); mount.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={mountRef} className="w-full h-full min-h-0" aria-label="Struttura enorme vuota vista da dentro: trascina per girare la camera a 360 gradi, vetrata davanti, muro dietro enorme, pavimento in marmo, tetto alto chiuso" />;
}
