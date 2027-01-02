import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Agent, AgentDialogue, MarketSnapshot, NewsItem, PaperTrade, ProfitLoungeStatus, StudyRecord, AgentWorkTask } from '../shared/types';
import { FLAT_SHELL } from '../shared/flatShell';
import { buildOwnerCharacter } from './ownerWalkCity';
import { buildDesksAndAgents } from './scene/desksAndAgents';
import { buildGlobalTradingHub } from './scene/globalTradingHub';
import { constrainBalcony, getWalkableHeight } from '../shared/nexusAurelia';
import { qualityProfile, nextQualityTier, pixelRatioForTier, surfaceAt } from '../shared/renderQuality';
import { officeAudio } from './officeAudio';
import { TestRoom3DScene } from './TestRoom3DScene';
import { optimizeDrawCalls } from './scene/optimizeDrawCalls';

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
  const sceneApiRef = useRef<{ setData: (d: never) => void; resetPhoto: () => void; resetHub: () => void; focusAgent: (id: string) => void } | null>(null);
  const [showPerf, setShowPerf] = useState(false);
  const [showWall, setShowWall] = useState(false); // Zoom schermo HTML nitido
  const [wallTick, setWallTick] = useState(0);
  useEffect(() => {
    if (!showWall) return;
    const id = window.setInterval(() => setWallTick((v) => v + 1), 250);
    return () => window.clearInterval(id);
  }, [showWall]);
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
    let pitch = 0.42; let photoView = true; let hubView = true; // apertura = Vista panoramica Hub come foto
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

    // PULIZIA padrone: niente vetri dietro, niente mare/fondale, niente cose dietro.
    // Pavimento unico, piatto, dritto, marmo pulito.
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(W, 0.35, D),
      new THREE.MeshStandardMaterial({ map: marbleTexture(portrait ? 512 : 1024), envMapIntensity: 0.55, color: 0xdcc7a8, roughness: 0.35, metalness: 0.03 }),
    );
    floor.position.y = -0.175; floor.receiveShadow = true; scene.add(floor);

    // PULIZIA: via soffitto, vetrate, muri, colonne, pannello dietro.
    // Resta solo pavimento pulito + globo in mezzo + computer.
    const photoScene = buildDesksAndAgents({ mobile: portrait, agents: props.agents, markets: props.markets, workTasks: props.workTasks, studies: props.studies, paperTrades: props.paperTrades, mt5Label: props.mt5Connected ? 'DEMO COLLEGATO' : 'NON COLLEGATO' });
    const worldGroup = new THREE.Group(); worldGroup.name = 'nexus-optimized-world';
    worldGroup.add(photoScene.group); scene.add(worldGroup);
    // Global Trading Hub foto: cupola/mare, anelli, balconate, scale mobili,
    // maxischermo dati veri, cascata primo piano (moduli scene/).
    const hub = buildGlobalTradingHub(portrait);
    hub.setData(props.markets, props.mt5Connected ? 'DEMO COLLEGATO' : 'NON COLLEGATO');
    worldGroup.add(hub.group);
    // InstancedMesh agenti + mergeGeometries statico: draw ~1607 -> <300 mobile.
    const drawOptimizer = optimizeDrawCalls(worldGroup);
    const allColliders = [...photoScene.colliders, ...hub.colliders];
    // Caricamento a fasi: prima struttura/luci (ordine di creazione),
    // poi arredi e agenti in ~0,9 s. Niente crollo FPS al primo frame telefono.
    sceneApiRef.current = {
      setData: (d) => { photoScene.setData(d as never); const dd = d as unknown as { markets?: MarketSnapshot[]; mt5Label?: string }; hub.setData(dd.markets ?? [], dd.mt5Label ?? 'NON COLLEGATO'); },
      resetPhoto: () => { photoView = true; hubView = false; focusTarget = null; },
      resetHub: () => { photoView = true; hubView = true; focusTarget = null; },
      focusAgent: (id) => {
        const pos = photoScene.agentPositions.get(id);
        if (pos) { photoView = false; focusTarget = new THREE.Vector3(pos.x, pos.y + 1.3, pos.z); targetCamDist = 4.2; } // inquadratura morbida
      },
    };

    // Personaggio padrone: capelli scuri ondulati, barba, felpa nera con
    // cappuccio, orologio oro polso sinistro, scarpe bianche (sue foto).
    const owner = buildOwnerCharacter();
    owner.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { const sc = new THREE.Vector3(); m.getWorldScale(sc); m.castShadow = Math.max(sc.x, sc.y, sc.z) >= 0.25; } });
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
      const now = performance.now();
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
          perfRef.current.textContent = `${fpsEma.toFixed(0)} FPS · draw ${renderer.info.render.calls} · tri ${(renderer.info.render.triangles / 1000).toFixed(0)}k · Q${qualityTier} · 1 luce`;
        }
      }
      if (frameNo % 4 === 0) renderer.shadowMap.needsUpdate = true; // ombre 1 luce, update rado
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
        // Sotto-passi ≤0,08 m: quota da getWalkableHeight (floor, rampe
        // scale mobili lineari, balconata 6.5). Salita continua, mai
        // teletrasporto: aggancia solo superfici entro +0,6 m.
        const steps = Math.max(1, Math.ceil((speed * dt) / 0.08));
        for (let si = 0; si < steps; si++) {
          for (const axis of ['x', 'z'] as const) {
            owner.group.position[axis] += move[axis] * ((speed * dt) / steps);
            const targetY = getWalkableHeight(owner.group.position.x, owner.group.position.z, owner.group.position.y);
            // In rampa/balconata segue la superficie; se la superficie
            // cade (uscita laterale), la quota resta e cade sotto (gravita').
            if (targetY >= owner.group.position.y - 0.55) owner.group.position.y = targetY;
          }
        }
        // Parapetto balconata: niente attraversamenti (corsia scala libera).
        const clamped = constrainBalcony(owner.group.position.x, owner.group.position.z, owner.group.position.y);
        if (clamped) { owner.group.position.x = clamped.x; owner.group.position.z = clamped.z; }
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
        for (const c of allColliders) {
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
        // Foot IK input: quota avanti vera (rampa scala inclusa).
        const aheadY = getWalkableHeight(owner.group.position.x + move.x * 0.55, owner.group.position.z + move.z * 0.55, owner.group.position.y);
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
      // Gravita': se la superficie sotto e' caduta (uscita laterale rampa),
      // scende dolce fino alla quota vera, mai restare sospeso.
      {
        const groundY = getWalkableHeight(owner.group.position.x, owner.group.position.z, owner.group.position.y);
        if (owner.group.position.y > groundY + 0.55) {
          owner.group.position.y = Math.max(groundY, owner.group.position.y - 10 * dt);
        }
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
        // Vista panoramica Hub = foto: alta fronte, globo centro, scale
        // mobili laterali, maxischermo retro, cascata in primo piano.
        const target = hubView
          ? new THREE.Vector3(0, portrait ? 30 : 26, portrait ? 52 : 48)
          : new THREE.Vector3(portrait ? -6 : -11, portrait ? 22 : 21, portrait ? 44 : 42);
        camera.position.lerp(target, 1 - Math.exp(-dt * 4));
        camera.lookAt(0, hubView ? 4.5 : 1.0, -8);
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
      if (targetCamDist !== null) {
        camDist += (targetCamDist - camDist) * (1 - Math.exp(-dt * 5));
        if (Math.abs(targetCamDist - camDist) < 0.02) targetCamDist = null;
      }
      photoScene.update(now / 1000, camera.position); hub.update(now / 1000, camera.position); drawOptimizer.update();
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
  if (testRoom) return <TestRoom3DScene onExit={() => setTestRoom(false)} markets={props.markets} paperTrades={props.paperTrades} mt5StatusLabel={props.mt5StatusLabel} mt5Connected={props.mt5Connected} agentsCount={props.agents.length} />;
  return (
    <div className="relative w-full h-full min-h-0">
      <div ref={mountRef} className="absolute inset-0" aria-label="Nexus Aurelia Global Trading Hub: cupola vetro sul mare, maxischermo, due balconate, due scale mobili, globo olografico centrale, anelli oro ciano, scrivanie curve con 30 agenti ai computer, cascata primo piano, padrone cammina con WASD o joystick e sale le scale mobili fino alla balconata, chat sotto" />
      <div
        role="application" aria-label="Joystick per camminare"
        className="absolute left-4 bottom-4 z-10 w-28 h-28 rounded-full border border-white/40 bg-black/25 backdrop-blur-sm touch-none select-none"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); joyPointer(e); }}
        onPointerMove={(e) => { if (e.buttons) joyPointer(e); }}
        onPointerUp={joyEnd} onPointerCancel={joyEnd}
      >
        <div ref={knobRef} className="absolute left-1/2 top-1/2 w-12 h-12 rounded-full bg-white/85 shadow" style={{ transform: 'translate(-50%,-50%)' }} />
      </div>
      {/* Bottoni compatti, sempre UNA riga: etichette corte, niente wrap,
          su schermi stretti la riga scorre in orizzontale senza andare a capo. */}
      <div className="absolute right-2 top-2 z-30 flex flex-nowrap gap-1.5 max-w-[calc(100%_-_1rem)] overflow-x-auto rounded-full bg-[#0b1220]/95 p-1 shadow-lg ring-1 ring-white/15 backdrop-blur-[8px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button onClick={() => sceneApiRef.current?.resetHub()} title="Vista panoramica Hub" aria-label="Vista panoramica Hub" className="shrink-0 whitespace-nowrap rounded-full bg-white/10 text-white ring-1 ring-white/10 text-[10px] sm:text-[11px] leading-none px-2.5 py-1.5">Hub</button>
        <button onClick={() => sceneApiRef.current?.resetPhoto()} title="Vista foto" aria-label="Vista foto" className="shrink-0 whitespace-nowrap rounded-full bg-white/10 text-white ring-1 ring-white/10 text-[10px] sm:text-[11px] leading-none px-2.5 py-1.5">Foto</button>
        <button onClick={() => setShowWall((v) => !v)} title="Zoom schermo maxischermo" aria-label="Zoom schermo maxischermo" className="shrink-0 whitespace-nowrap rounded-full bg-white/10 text-white ring-1 ring-white/10 text-[10px] sm:text-[11px] leading-none px-2.5 py-1.5">Schermo</button>
        <button onClick={() => setShowPerf((v) => !v)} title="Mostra FPS e draw call" aria-label="Mostra FPS e draw call" className="shrink-0 whitespace-nowrap rounded-full bg-white/10 text-white ring-1 ring-white/10 text-[10px] sm:text-[11px] leading-none px-2.5 py-1.5">FPS</button>
        <button onClick={() => setTestRoom(true)} title="Stanza test" aria-label="Stanza test" className="shrink-0 whitespace-nowrap rounded-full bg-white/10 text-white ring-1 ring-white/10 text-[10px] sm:text-[11px] leading-none px-2.5 py-1.5">Test</button>
        <button onClick={(e) => { const on = officeAudio.toggle(); (e.currentTarget as HTMLButtonElement).textContent = on ? 'Passi ON' : 'Passi'; }} title="Audio passi" aria-label="Audio passi" className="shrink-0 whitespace-nowrap rounded-full bg-white/10 text-white ring-1 ring-white/10 text-[10px] sm:text-[11px] leading-none px-2.5 py-1.5">Passi</button>
      </div>
      {/* Badge statistiche compatto in alto a sinistra, sotto la nav:
          mai sopra il titolo del maxischermo al centro. */}
      {showPerf && <div ref={perfRef} className="absolute left-2 top-2 z-10 max-w-[calc(100%_-_1rem)] truncate whitespace-nowrap rounded-full bg-[#0b1220]/95 text-emerald-200 ring-1 ring-white/15 backdrop-blur-[8px] text-[10px] leading-none px-2 py-1.5 pointer-events-none">FPS …</div>}
      {showWall && (
        <div className="absolute inset-x-2 top-11 bottom-16 z-40 overflow-auto rounded-2xl bg-[#081426]/95 text-white p-3 shadow-2xl" role="dialog" aria-label="Zoom maxischermo Nexus Aurelia">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-serif font-bold text-base sm:text-xl">NEXUS AURELIA - GLOBAL TRADING HUB</div>
              <div className="text-[11px] text-cyan-200">MT5 {props.mt5Connected ? 'DEMO COLLEGATO' : 'NON COLLEGATO'} · PAPER NON PROVATO · mercati veri server · tick {wallTick}</div>
            </div>
            <button onClick={() => setShowWall(false)} aria-label="Chiudi zoom schermo" className="shrink-0 rounded-full bg-white/15 px-3 py-1 text-xs">Chiudi</button>
          </div>
          <div className="mt-3 grid grid-cols-5 gap-1.5 text-center">
            {([['NEW YORK', 'America/New_York'], ['LONDRA', 'Europe/London'], ['ATENE', 'Europe/Athens'], ['TOKYO', 'Asia/Tokyo'], ['SYDNEY', 'Australia/Sydney']] as const).map(([label, tz]) => (
              <div key={tz} className="rounded-xl bg-white/5 px-1 py-2">
                <div className="text-[9px] sm:text-[10px] text-cyan-200 font-bold">{label}</div>
                <div className="font-mono font-bold text-[11px] sm:text-base">{new Intl.DateTimeFormat('it-IT', { timeZone: tz, hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date())}</div>
              </div>
            ))}
          </div>
          <table className="mt-3 w-full text-left font-mono text-[11px] sm:text-sm">
            <thead><tr className="text-cyan-200"><th className="py-1">Ticker</th><th>Prezzo</th><th>24h %</th><th>Spread dic.</th></tr></thead>
            <tbody>
              {props.markets.filter((m) => typeof m.price === 'number' && m.price > 0).slice(0, 12).map((m) => (
                <tr key={m.symbol} className="border-t border-white/10">
                  <td className="py-1 font-bold">{m.symbol}</td>
                  <td>{m.price!.toLocaleString('it-IT', { maximumFractionDigits: m.price! < 10 ? 4 : 2 })}</td>
                  <td className={typeof m.change24hPct === 'number' && m.change24hPct < 0 ? 'text-red-300' : 'text-emerald-300'}>{typeof m.change24hPct === 'number' ? `${m.change24hPct >= 0 ? '+' : ''}${m.change24hPct.toFixed(2)}%` : 'n/d'}</td>
                  <td>{(m.spreadPctDeclared ?? 0).toFixed(3)}%</td>
                </tr>
              ))}
              {!props.markets.some((m) => typeof m.price === 'number' && m.price > 0) && (
                <tr><td colSpan={4} className="py-2 text-amber-300">MERCATI DATA UNAVAILABLE · nessun prezzo inventato</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {/* Hint tastiera: nascosto su touch (pointer coarse), resta il joystick. */}
      <div className="absolute right-3 bottom-3 z-10 rounded-full bg-black/35 text-white/90 text-[11px] px-3 py-1 pointer-events-none select-none [@media(pointer:coarse)]:hidden">WASD cammina · Shift corre · rotella zoom PC · clic agente</div>
    </div>
  );
}
