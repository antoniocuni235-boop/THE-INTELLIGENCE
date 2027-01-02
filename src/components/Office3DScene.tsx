import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Agent, AgentDialogue, MarketSnapshot, NewsItem, PaperTrade, ProfitLoungeStatus, StudyRecord, AgentWorkTask } from '../shared/types';
import { FLAT_SHELL } from '../shared/flatShell';
import { buildOwnerCharacter } from './ownerWalkCity';
import { buildPhotoScene } from './photoScene';
import { resolveGroundY, stairBlockAt } from '../shared/nexusAurelia';
import { qualityProfile, nextQualityTier, pixelRatioForTier, surfaceAt } from '../shared/renderQuality';
import { officeAudio } from './officeAudio';
import { TestRoom3DScene } from './TestRoom3DScene';

interface Office3DSceneProps {
  agents: Agent[]; markets: MarketSnapshot[]; paperTrades: PaperTrade[]; studies: StudyRecord[];
  workTasks?: AgentWorkTask[]; agentDialogues: AgentDialogue[]; news?: NewsItem[];
  activeMeetingSummary: string | null; mt5StatusLabel: string; mt5Connected?: boolean;
  mt5AccountMode?: string; activeStrategyLabel: string; paused: boolean;
  profitLounge?: ProfitLoungeStatus; killSwitchActive?: boolean; focusedAgentId?: string | null;
  onClearFocusAgent?: () => void; onSelectAgent: (agent: Agent) => void; fullHeight?: boolean;
}

function marbleTexture(size = 1024) {
  const c = document.createElement('canvas'); c.width = c.height = size; const k = size / 1024;
  const x = c.getContext('2d')!; x.scale(k, k);
  x.fillStyle = '#d9d5cc'; x.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 240; i++) {
    x.strokeStyle = `rgba(${70+Math.random()*50},${72+Math.random()*45},${78+Math.random()*40},${0.08 + Math.random() * 0.28})`;
    x.lineWidth = 0.6 + Math.random() * 2.6;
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
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(22, 25); // piastrella reale 2x2 m su 90x100 m
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}


export function Office3DScene(props: Office3DSceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const joyRef = useRef({ x: 0, y: 0 });
  const knobRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef(props); propsRef.current = props;
  const sceneApiRef = useRef<{ setData: (d: never) => void; resetPhoto: () => void; focusAgent: (id: string) => void } | null>(null);
  const [showPerf, setShowPerf] = useState(false);
  const [testRoom, setTestRoom] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    return q.has('stanza-test') || q.has('testroom');
  });
  const perfRef = useRef<HTMLDivElement>(null);
  const showPerfRef = useRef(false); showPerfRef.current = showPerf;

  // Dati live dentro la scena senza ricrearla: schermi PC sempre aggiornati.
  useEffect(() => {
    sceneApiRef.current?.setData({
      agents: props.agents, markets: props.markets, workTasks: props.workTasks,
      studies: props.studies, mt5Label: props.mt5Connected ? 'DEMO COLLEGATO' : 'NON COLLEGATO',
    } as never);
  }, [props.agents, props.markets, props.workTasks, props.studies, props.mt5Connected]);
  useEffect(() => {
    if (props.focusedAgentId) sceneApiRef.current?.focusAgent(props.focusedAgentId);
  }, [props.focusedAgentId]);

  useEffect(() => {
    if (testRoom) return; // stanza test leggera: niente città intera in memoria
    const mount = mountRef.current;
    if (!mount) return;
    const { width: W, depth: D, height: H } = FLAT_SHELL;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xbfe6f7);
    const camera = new THREE.PerspectiveCamera(58, 1, 0.3, 280);
    const portrait = mount.clientHeight > mount.clientWidth;
    camera.fov = portrait ? 72 : 62; camera.updateProjectionMatrix();
    camera.position.set(0, 3.4, 46); // dietro il padrone, guarda la vetrata a 88 m

    const quality = qualityProfile(portrait); // phone: 30 FPS, 1K tex; PC: 60 FPS, 2K
    const renderer = new THREE.WebGLRenderer({ antialias: quality.antialias, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality.pixelRatioCap));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
    renderer.shadowMap.type = portrait ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    mount.appendChild(renderer.domElement);

    // Look 360 da dentro: trascina (touch/mouse) per girare davanti/dietro/lati.
    // WASD/frecce muovono piano dentro la struttura, sempre restando dentro.
    let yaw = 0; // 0 = vetrata davanti (-Z); PI = muro dietro (+Z)
    let pitch = 0.42; let photoView = true; // vista iniziale uguale foto: alta, ovale intero, mare dietro
    let camDist = portrait ? 10 : 11; // zoom vero: rotella mouse / pinch 2 dita, vicino ai PC
    let focusTarget: THREE.Vector3 | null = null;
    let targetCamDist: number | null = null; // zoom focus morbido, niente scatti
    const pointers = new Map<number, { x: number; y: number }>();
    let pinchDist = 0;
    const keys = new Set<string>();
    let dragging = false; let lastX = 0; let lastY = 0;
    const el = renderer.domElement;
    el.style.touchAction = 'none'; el.style.cursor = 'grab';
    const onPointerDown = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinchDist = Math.hypot(a.x - b.x, a.y - b.y); }
      photoView = false; focusTarget = null; targetCamDist = null; dragging = true; lastX = e.clientX; lastY = e.clientY; downX = e.clientX; downY = e.clientY;
      el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing';
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) { // pinch zoom vicino/lontano PC e persone
        const [a, b] = [...pointers.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchDist > 0) camDist = THREE.MathUtils.clamp(camDist * (pinchDist / Math.max(20, d)), 2.2, 20);
        pinchDist = d; lastX = e.clientX; lastY = e.clientY; return;
      }
      yaw -= (e.clientX - lastX) * 0.0042;
      pitch = THREE.MathUtils.clamp(pitch + (e.clientY - lastY) * 0.0032, -0.12, 1.15);
      lastX = e.clientX; lastY = e.clientY;
    };
    const onWheel = (e: WheelEvent) => { e.preventDefault(); photoView = false; camDist = THREE.MathUtils.clamp(camDist * (e.deltaY > 0 ? 1.12 : 0.89), 2.2, 20); };
    let downX = 0; let downY = 0;
    const onPointerUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId); pinchDist = 0;
      if (pointers.size === 0) dragging = false;
      el.style.cursor = 'grab';
      if (e.type === 'pointercancel') return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 7) return; // era trascinamento camera
      const rect = el.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(photoScene.clickTargets, false)[0];
      const agent = hit ? propsRef.current.agents.find((a) => a.id === hit.object.userData.agentId) : undefined;
      if (agent) propsRef.current.onSelectAgent(agent);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (/^(Key[WASD]|Arrow|Shift)/.test(e.code)) { keys.add(e.code); photoView = false; focusTarget = null; if (e.code.startsWith('Arrow')) e.preventDefault(); }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    const onBlur = () => { keys.clear(); dragging = false; pointers.clear(); };
    window.addEventListener('blur', onBlur);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Baked-light recipe: hemisphere = baked ambient bounce, ONE dynamic
    // light only (the sun, with shadows). No other per-frame lights.
    scene.add(new THREE.HemisphereLight(0xdff2ff, 0x8a6f4d, 0.92));
    // Reflection probe (cubemap) baked ONCE from a tiny sky/sea/wood room:
    // glass, marble and metal reflect it at zero per-frame cost, exactly
    // like Unity Reflection Probes / Unreal Reflection Captures.
    {
      const probeScene = new THREE.Scene();
      const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 16, 12),
        new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: 0x9fd4f2 }));
      probeScene.add(sky);
      const seaBand = new THREE.Mesh(new THREE.CylinderGeometry(49, 49, 18, 24, 1, true),
        new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: 0x1b7fae }));
      seaBand.position.y = -6; probeScene.add(seaBand);
      const woodFloor = new THREE.Mesh(new THREE.CircleGeometry(49, 24),
        new THREE.MeshBasicMaterial({ color: 0xb98a5a }));
      woodFloor.rotation.x = -Math.PI / 2; woodFloor.position.y = -14; probeScene.add(woodFloor);
      const sunBall = new THREE.Mesh(new THREE.SphereGeometry(4, 12, 8),
        new THREE.MeshBasicMaterial({ color: 0xfff3d6 }));
      sunBall.position.set(14, 22, -40); probeScene.add(sunBall);
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(probeScene, 0.04).texture;
      pmrem.dispose();
    }
    const sun = new THREE.DirectionalLight(0xfff1dd, 2.6);
    sun.position.set(18, 26, -160); sun.target.position.set(0, 2, 45); scene.add(sun.target); sun.castShadow = true;
    sun.shadow.mapSize.set(portrait ? 1024 : quality.shadowMapSize, portrait ? 1024 : quality.shadowMapSize);
    sun.shadow.camera.left = -60; sun.shadow.camera.right = 60;
    sun.shadow.camera.top = 55; sun.shadow.camera.bottom = -55; sun.shadow.camera.far = 320;
    scene.add(sun);

    // Fuori vetrata: NESSUNA foto incollata a caso. Solo mare/cielo/spiaggia
    // continui diurni come foto riferimento, shader animato onde/schiuma.
    const seaUniforms = { uTime: { value: 0 } };
    const seaMat = new THREE.ShaderMaterial({
      uniforms: seaUniforms,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `
        uniform float uTime; varying vec2 vUv;
        void main(){
          float horizon = 0.66;
          vec3 sky = mix(vec3(0.82,0.93,0.99), vec3(0.42,0.73,0.94), smoothstep(horizon,1.0,vUv.y));
          // nuvole leggere continue
          float cloud = sin(vUv.x*14.0 + uTime*0.05)*sin(vUv.y*22.0)*0.5+0.5;
          sky += smoothstep(0.72,0.95,cloud)*0.05*smoothstep(horizon,0.85,vUv.y);
          float wave = sin(vUv.x*90.0 + vUv.y*160.0 + uTime*1.4)*0.5+0.5;
          float foam = smoothstep(0.86,0.98,sin(vUv.y*95.0 - uTime*1.1 + sin(vUv.x*22.0)*1.4)*0.5+0.5);
          vec3 sea = mix(vec3(0.03,0.34,0.55), vec3(0.16,0.62,0.70), smoothstep(0.18,horizon,vUv.y));
          sea += wave*0.025 + foam*0.16*smoothstep(0.52,0.30,vUv.y);
          vec3 beach = vec3(0.94,0.86,0.68);
          vec3 col = vUv.y > horizon ? sky : (vUv.y > 0.30 ? sea : mix(beach, sea, smoothstep(0.16,0.30,vUv.y)));
          col = pow(col, vec3(0.85)) * 1.12; gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const seaBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(W * 2.2, H * 1.5), seaMat);
    seaBackdrop.position.set(0, H * 0.62, -D / 2 - 34);
    scene.add(seaBackdrop);

    // Pavimento unico, piatto, dritto, marmo pulito.
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(W, 0.35, D),
      new THREE.MeshStandardMaterial({ map: marbleTexture(portrait ? 512 : 1024), envMapIntensity: 0.55, color: 0xdcc7a8, roughness: 0.35, metalness: 0.03 }),
    );
    floor.position.y = -0.175; floor.receiveShadow = true; scene.add(floor);

    // Tetto/soffitto tutto chiuso, piatto e dritto.
    const ceiling = new THREE.Mesh(
      new THREE.BoxGeometry(W + 1.2, 0.55, 34),
      new THREE.MeshStandardMaterial({ color: 0xf7f7f4, roughness: 0.55 }),
    );
    ceiling.position.set(0, H + 0.275, D / 2 - 17); ceiling.castShadow = true; scene.add(ceiling); // cupola vetro davanti, soffitto solo dietro
    const ceilingInner = new THREE.Mesh(
      new THREE.PlaneGeometry(W, 34),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide }),
    );
    ceilingInner.rotation.x = Math.PI / 2; ceilingInner.position.set(0, H - 0.02, D / 2 - 17); scene.add(ceilingInner);

    // Luci soffitto dritte e pulite.
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff6dd });
    for (let ix = -4; ix <= 4; ix++) { // solo dietro, sopra sale: cupola libera davanti
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 30), lightMat);
      strip.position.set(ix * 10, H - 0.08, D / 2 - 16); scene.add(strip);
    }

    // Vetrate dritte su tutti i lati + montanti puliti.
    const glassMat = new THREE.MeshStandardMaterial({ // PBR glass: low roughness, probe reflections
      color: 0xcfefff, transparent: true, opacity: 0.10, roughness: 0.04, metalness: 0.1,
      envMapIntensity: 1.7, side: THREE.DoubleSide, depthWrite: false,
    });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x2b3a46, roughness: 0.35, metalness: 0.65 }); // montanti scuri sottili: profondita vetro
    const addGlassWall = (w: number, x: number, z: number, rotY: number) => {
      const g = new THREE.Group();
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, H), glassMat);
      glass.position.y = H / 2; g.add(glass);
      const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, 0.28), frameMat); top.position.y = H; g.add(top);
      const bottom = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, 0.28), frameMat); bottom.position.y = 0.14; g.add(bottom);
      const count = Math.round(w / 4.5);
      for (let i = 0; i <= count; i++) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.09, H, 0.09), frameMat);
        m.position.set(-w / 2 + (i * w) / count, H / 2, 0); m.castShadow = true; g.add(m);
      }
      const mid = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.08), frameMat); mid.position.y = H * 0.55; g.add(mid);
      g.position.set(x, 0, z); g.rotation.y = rotY; scene.add(g);
    };
    // Solo davanti vetro. Dietro e lati: muri solidi puliti.
    addGlassWall(W, 0, -D / 2, 0);
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf8f5ee, roughness: 0.72 });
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
    addGlassWall(D, -W / 2, 0, Math.PI / 2);
    addGlassWall(D, W / 2, 0, -Math.PI / 2);
    const columnMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd2, roughness: 0.45 });
    for (let iz = -4; iz <= 4; iz++) for (const sx of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.9, H, 0.9), columnMat);
      col.position.set(sx * (W / 2 - 0.8), H / 2, iz * 11); col.castShadow = true; col.receiveShadow = true; scene.add(col);
    }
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

    const photoScene = buildPhotoScene({ mobile: portrait, agents: props.agents, markets: props.markets, workTasks: props.workTasks, studies: props.studies, paperTrades: props.paperTrades, mt5Label: props.mt5Connected ? 'DEMO COLLEGATO' : 'NON COLLEGATO' });
    scene.add(photoScene.group);
    // Caricamento a fasi: prima struttura/scale/luci (ordine di creazione),
    // poi arredi e agenti in ~0,9 s. Niente crollo FPS al primo frame telefono.
    const phaseChildren = photoScene.group.children;
    let revealed = Math.ceil(phaseChildren.length * 0.35);
    phaseChildren.forEach((c, i) => { if (i >= revealed) c.visible = false; });
    const revealStart = performance.now();
    sceneApiRef.current = {
      setData: (d) => photoScene.setData(d as never),
      resetPhoto: () => { photoView = true; focusTarget = null; },
      focusAgent: (id) => {
        const pos = photoScene.agentPositions.get(id);
        if (pos) { photoView = false; focusTarget = new THREE.Vector3(pos.x, pos.y + 1.3, pos.z); targetCamDist = 4.2; } // inquadratura morbida
      },
    };

    // Personaggio padrone: capelli scuri ondulati, barba, felpa nera con
    // cappuccio, orologio oro polso sinistro, scarpe bianche (sue foto).
    const owner = buildOwnerCharacter();
    owner.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = true; });
    owner.group.position.set(-4, 0, 16);
    owner.group.rotation.y = Math.PI; // guarda la vetrata (-Z)
    scene.add(owner.group);
    let ownerHeading = Math.PI;
    let walkPhase = 0;
    let lastStepIndex = 0;
    // Footstep decals: pooled fading shoe prints (max 36, zero allocation).
    const printPool: Array<{ mesh: THREE.Mesh; life: number }> = [];
    {
      const printGeo = new THREE.PlaneGeometry(0.11, 0.29);
      for (let i = 0; i < 36; i++) {
        const m = new THREE.Mesh(printGeo, new THREE.MeshBasicMaterial({ color: 0x2a2118, transparent: true, opacity: 0, depthWrite: false }));
        m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m);
        printPool.push({ mesh: m, life: 0 });
      }
    }
    let printCursor = 0;

    const resize = () => {
      const w = mount.clientWidth || 1, h = mount.clientHeight || 1;
      camera.aspect = w / h; camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(mount);
    let raf = 0; let lastT = performance.now();
    let frameNo = 0; let fpsEma = 60; let qualityTier = 0; let lastQualityCheck = performance.now();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) { lastT = performance.now(); return; } // consumo zero a scheda nascosta
      const now = performance.now(); seaUniforms.uTime.value = now / 1000;
      const rawDt = (now - lastT) / 1000; const dt = Math.min(0.05, rawDt); lastT = now;
      if (rawDt > 0) fpsEma = fpsEma * 0.95 + (1 / rawDt) * 0.05;
      frameNo++;
      if (now - lastQualityCheck > 2500) { // qualità adattiva vera: lag -> meno pixel/ombre
        lastQualityCheck = now;
        const nextTier = nextQualityTier(qualityTier, fpsEma, quality.targetFps);
        if (nextTier !== qualityTier) {
          qualityTier = nextTier;
          renderer.setPixelRatio(pixelRatioForTier(qualityTier, quality.pixelRatioCap));
          renderer.shadowMap.enabled = qualityTier < 2;
          renderer.shadowMap.needsUpdate = true;
          resize();
        }
        if (showPerfRef.current && perfRef.current) {
          perfRef.current.textContent = `FPS ${fpsEma.toFixed(0)}/${quality.targetFps} · draw ${renderer.info.render.calls} · tri ${(renderer.info.render.triangles / 1000).toFixed(0)}k · qualità ${qualityTier} · 1 luce`;
        }
      }
      if (frameNo % 2 === 0) renderer.shadowMap.needsUpdate = true;
      // Movimento padrone relativo alla camera: WASD/frecce + joystick mobile.
      const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      let ix = ((keys.has('KeyD') || keys.has('ArrowRight')) ? 1 : 0) - ((keys.has('KeyA') || keys.has('ArrowLeft')) ? 1 : 0) + joyRef.current.x;
      let iz = ((keys.has('KeyW') || keys.has('ArrowUp')) ? 1 : 0) - ((keys.has('KeyS') || keys.has('ArrowDown')) ? 1 : 0) - joyRef.current.y;
      const mag = Math.hypot(ix, iz);
      if (mag > 1) { ix /= mag; iz /= mag; }
      const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || mag > 0.93; // joystick tutto fuori = corsa anche telefono
      const speed = (run ? 7.2 : 3.4) * Math.min(1, mag); // camminata/corsa umane, non scivolata
      const move = new THREE.Vector3().addScaledVector(fwd, iz).addScaledVector(right, ix);
      if (mag > 0.08 && move.lengthSq() > 0) {
        move.normalize();
        // Sotto-passi ≤0,08 m: corsa/lag non saltano pedate (0,30 m), scale vere salibili.
        const steps = Math.max(1, Math.ceil((speed * dt) / 0.08));
        for (let si = 0; si < steps; si++) {
          const prevY = owner.group.position.y;
          // Asse per asse: scivola lungo bordi balcone/scale invece di bloccarsi.
          for (const axis of ['x', 'z'] as const) {
            const prev = owner.group.position[axis];
            owner.group.position[axis] += move[axis] * ((speed * dt) / steps);
            const groundY = resolveGroundY(owner.group.position.x, owner.group.position.z, prevY);
            if (prevY - groundY > 1.2 || stairBlockAt(owner.group.position.x, owner.group.position.z, prevY)) owner.group.position[axis] = prev;
            else owner.group.position.y = groundY;
          }
        }
        // Collisioni: muri laterali/dietro e vetrata davanti.
        owner.group.position.x = THREE.MathUtils.clamp(owner.group.position.x, -W / 2 + 1.2, W / 2 - 1.2);
        owner.group.position.z = THREE.MathUtils.clamp(owner.group.position.z, -D / 2 + 1.2, D / 2 - 1.2);
        // Collisioni colonne laterali.
        for (let cz = -44; cz <= 44; cz += 11) for (const sx of [-1, 1]) {
          const cx = sx * (W / 2 - 0.8);
          const dx = owner.group.position.x - cx, dz = owner.group.position.z - cz;
          const d = Math.hypot(dx, dz);
          if (d < 1.1 && d > 0.001) { owner.group.position.x = cx + (dx / d) * 1.1; owner.group.position.z = cz + (dz / d) * 1.1; }
        }
        for (const c of photoScene.colliders) {
          const dx = owner.group.position.x - c.x, dz = owner.group.position.z - c.z;
          const d = Math.hypot(dx, dz);
          if (Math.abs(owner.group.position.y - (c.y ?? 0)) < 2.2 && d < c.r && d > 0.001) { owner.group.position.x = c.x + (dx / d) * c.r; owner.group.position.z = c.z + (dz / d) * c.r; }
        }
        const targetHeading = Math.atan2(move.x, move.z);
        let dh = targetHeading - ownerHeading;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        ownerHeading += dh * Math.min(1, dt * 10);
        owner.group.rotation.y = ownerHeading;
        walkPhase += (speed * dt) / (run ? 1.05 : 0.78) * Math.PI; // un passo = mezza oscillazione
        // Foot IK input: ground height 0.55 m ahead vs under the body (stairs).
        const aheadY = resolveGroundY(owner.group.position.x + move.x * 0.55, owner.group.position.z + move.z * 0.55, owner.group.position.y);
        owner.setWalk(walkPhase, speed, aheadY - owner.group.position.y);
        // Footstep event each half-cycle: decal + surface sound.
        const stepIndex = Math.floor(walkPhase / Math.PI);
        if (stepIndex !== lastStepIndex) {
          lastStepIndex = stepIndex;
          const side = stepIndex % 2 === 0 ? -0.11 : 0.11;
          const px = owner.group.position.x + Math.cos(ownerHeading) * side;
          const pz = owner.group.position.z - Math.sin(ownerHeading) * side;
          const slot = printPool[printCursor++ % printPool.length];
          slot.mesh.position.set(px, owner.group.position.y + 0.02, pz);
          slot.mesh.rotation.z = -ownerHeading;
          slot.mesh.visible = true; slot.life = 1;
          officeAudio.playFootstep(surfaceAt(owner.group.position.y, Math.abs(aheadY - owner.group.position.y) > 0.05), run);
        }
      } else {
        owner.setWalk(now / 1000, 0);
      }
      // Camera segue dietro il padrone, gira 360 con trascinamento.
      if (joyRef.current.x || joyRef.current.y) { photoView = false; focusTarget = null; }
      const lookBase = focusTarget ?? new THREE.Vector3(owner.group.position.x, owner.group.position.y + 1.55, owner.group.position.z);
      const horiz = Math.cos(pitch) * camDist;
      const camTarget = new THREE.Vector3(
        lookBase.x - fwd.x * horiz,
        lookBase.y + Math.sin(pitch) * camDist + 0.6,
        lookBase.z - fwd.z * horiz,
      );
      camTarget.x = THREE.MathUtils.clamp(camTarget.x, -W / 2 + 1.2, W / 2 - 1.2);
      camTarget.z = THREE.MathUtils.clamp(camTarget.z, -D / 2 + 1.2, D / 2 - 1.2);
      camTarget.y = THREE.MathUtils.clamp(camTarget.y, 0.6, 32);
      if (photoView) {
        camera.position.lerp(new THREE.Vector3(portrait ? -6 : -11, portrait ? 22 : 21, portrait ? 44 : 42), 1 - Math.exp(-dt * 4));
        camera.lookAt(5, 1.0, -9);
      } else {
        camera.position.lerp(camTarget, 1 - Math.exp(-dt * 8));
        camera.lookAt(lookBase.x + fwd.x * 2.5, lookBase.y + 0.25, lookBase.z + fwd.z * 2.5);
      }
      for (const slot of printPool) {
        if (slot.life > 0) {
          slot.life = Math.max(0, slot.life - dt / 6);
          (slot.mesh.material as THREE.MeshBasicMaterial).opacity = slot.life * 0.32;
          if (slot.life === 0) slot.mesh.visible = false;
        }
      }
      if (revealed < phaseChildren.length) {
        const frac = Math.min(1, 0.35 + ((now - revealStart) / 900) * 0.65);
        const target = Math.ceil(phaseChildren.length * frac);
        while (revealed < target) phaseChildren[revealed++].visible = true;
      }
      if (targetCamDist !== null) {
        camDist += (targetCamDist - camDist) * (1 - Math.exp(-dt * 5));
        if (Math.abs(targetCamDist - camDist) < 0.02) targetCamDist = null;
      }
      photoScene.update(now / 1000, camera.position);
      renderer.render(scene, camera);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf); ro.disconnect();
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerUp);
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        const mats = Array.isArray(mat) ? mat : mat ? [mat] : []; mats.forEach((m) => { (m as THREE.MeshStandardMaterial).map?.dispose?.(); m.dispose(); });
      });
      sceneApiRef.current = null;
      renderer.dispose(); renderer.forceContextLoss(); mount.removeChild(renderer.domElement);
    };
  }, [testRoom]);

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
  if (testRoom) return <TestRoom3DScene onExit={() => setTestRoom(false)} />;
  return (
    <div className="relative w-full h-full min-h-0">
      <div ref={mountRef} className="absolute inset-0" aria-label="Nexus Aurelia come foto dentro struttura 100 metri: cupola vetro mare, balconi curvi, cascate, pod vetro, piscina, globo centro, 30 agenti ai PC, padrone cammina con WASD o joystick, chat sotto" />
      <div
        role="application" aria-label="Joystick per camminare"
        className="absolute left-4 bottom-4 z-10 w-28 h-28 rounded-full border border-white/40 bg-black/25 backdrop-blur-sm touch-none select-none"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); joyPointer(e); }}
        onPointerMove={(e) => { if (e.buttons) joyPointer(e); }}
        onPointerUp={joyEnd} onPointerCancel={joyEnd}
      >
        <div ref={knobRef} className="absolute left-1/2 top-1/2 w-12 h-12 rounded-full bg-white/85 shadow" style={{ transform: 'translate(-50%,-50%)' }} />
      </div>
      <div className="absolute right-3 top-3 z-10 flex gap-2">
        <button onClick={() => sceneApiRef.current?.resetPhoto()} className="rounded-full bg-black/45 text-white text-[11px] px-3 py-1.5">Vista foto</button>
        <button onClick={() => setShowPerf((v) => !v)} className="rounded-full bg-black/45 text-white text-[11px] px-3 py-1.5">FPS</button>
        <button onClick={() => setTestRoom(true)} className="rounded-full bg-black/45 text-white text-[11px] px-3 py-1.5">Stanza test</button>
        <button onClick={(e) => { const on = officeAudio.toggle(); (e.currentTarget as HTMLButtonElement).textContent = on ? 'Passi ON' : 'Passi'; }} className="rounded-full bg-black/45 text-white text-[11px] px-3 py-1.5">Passi</button>
      </div>
      {showPerf && <div ref={perfRef} className="absolute right-3 top-12 z-10 rounded bg-black/55 text-emerald-200 text-[11px] px-2 py-1 pointer-events-none">FPS …</div>}
      <div className="absolute right-3 bottom-3 z-10 rounded-full bg-black/35 text-white/90 text-[11px] px-3 py-1 pointer-events-none select-none">WASD cammina · Shift corre · rotella/pinch zoom PC · scale salibili · clic agente</div>
    </div>
  );
}
