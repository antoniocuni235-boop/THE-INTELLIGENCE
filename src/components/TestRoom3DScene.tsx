import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { buildOwnerCharacter } from './ownerWalkCity';
import { makeWaterMaterial, waterClock } from './waterShader';
import { qualityProfile, nextQualityTier, pixelRatioForTier } from '../shared/renderQuality';
import { TEST_ROOM, testRoomBudget, frameStats, fpsVerdict, testRoomGroundY } from '../shared/testRoom';

/**
 * Stanza test Nexus: partire piccolo prima della città intera.
 * Una finestra vetro, una pozzanghera shader, una lampada (unica luce
 * dinamica), reflection probe cotta una volta, 3 gradini per Foot IK,
 * padrone che cammina, FPS veri con 1% low e budget asset sullo schermo.
 */
export function TestRoom3DScene({ onExit }: { onExit: () => void }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const joyRef = useRef({ x: 0, y: 0 });
  const knobRef = useRef<HTMLDivElement>(null);
  const statsRef = useRef<HTMLDivElement>(null);
  const resetStatsRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const portrait = mount.clientHeight > mount.clientWidth;
    const quality = qualityProfile(portrait);
    const budget = testRoomBudget(portrait);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xa8d8ef);
    const camera = new THREE.PerspectiveCamera(portrait ? 68 : 58, 1, 0.1, 80);
    const renderer = new THREE.WebGLRenderer({ antialias: quality.antialias, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality.pixelRatioCap));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = portrait ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    mount.appendChild(renderer.domElement);
    const el = renderer.domElement;
    el.style.touchAction = 'none';

    // Baked ambient + ONE dynamic light (the lamp). Reflection probe once.
    scene.add(new THREE.HemisphereLight(0xe8f4ff, 0x8a6f4d, 0.85));
    {
      const probe = new THREE.Scene();
      const sky = new THREE.Mesh(new THREE.SphereGeometry(30, 16, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: 0x9fd4f2 }));
      probe.add(sky);
      const sea = new THREE.Mesh(new THREE.CylinderGeometry(29, 29, 10, 24, 1, true), new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: 0x1b7fae }));
      sea.position.y = -4; probe.add(sea);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(29, 24), new THREE.MeshBasicMaterial({ color: 0xb98a5a }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = -8; probe.add(floor);
      const lampBall = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffdf9e }));
      lampBall.position.set(-10, 10, 8); probe.add(lampBall);
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(probe, 0.04).texture;
      pmrem.dispose();
    }

    const woodTex = (() => {
      const size = portrait ? 512 : 1024;
      const c = document.createElement('canvas'); c.width = c.height = size;
      const x = c.getContext('2d')!;
      x.fillStyle = '#bd9264'; x.fillRect(0, 0, size, size);
      const rows = 10;
      for (let r = 0; r < rows; r++) {
        x.fillStyle = r % 2 ? '#b3895a' : '#c79e6e';
        x.fillRect(0, (r * size) / rows, size, size / rows);
        x.strokeStyle = 'rgba(105,72,38,.45)'; x.lineWidth = 2;
        x.strokeRect(-2, (r * size) / rows, size + 4, size / rows);
        for (let i = 0; i < 14; i++) {
          x.strokeStyle = `rgba(130,88,45,${0.1 + (i % 3) * 0.05})`; x.lineWidth = 1;
          const y = (r * size) / rows + ((i * 37) % (size / rows));
          x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(size * 0.3, y + 3, size * 0.7, y - 3, size, y + 2); x.stroke();
        }
      }
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1.5);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      return t;
    })();

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.82 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 });
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.42, envMapIntensity: 0.55 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x23262d, roughness: 0.55, metalness: 0.25 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xc9a45c, roughness: 0.3, metalness: 0.8, envMapIntensity: 1.2 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xcfefff, transparent: true, opacity: 0.13, roughness: 0.04, metalness: 0.1,
      envMapIntensity: 1.8, side: THREE.DoubleSide, depthWrite: false,
    });
    const box = (w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z); m.castShadow = false; m.receiveShadow = true; scene.add(m); return m;
    };
    const cyl = (rt: number, rb: number, h: number, mat: THREE.Material, x = 0, y = 0, z = 0, seg = 20) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
      m.position.set(x, y, z); m.castShadow = false; m.receiveShadow = true; scene.add(m); return m;
    };

    const W = TEST_ROOM.widthM, D = TEST_ROOM.depthM, H = TEST_ROOM.heightM;
    // Floor, ceiling, side/back walls. Front wall is built around the window.
    const floor = box(W, 0.12, D, woodMat, 0, -0.06, 0); floor.castShadow = false;
    box(W, 0.12, D, trimMat, 0, H + 0.06, 0).castShadow = false;
    box(0.14, H, D, wallMat, -W / 2, H / 2, 0);
    box(0.14, H, D, wallMat, W / 2, H / 2, 0);
    box(W, H, 0.14, wallMat, 0, H / 2, D / 2);
    const win = TEST_ROOM.window;
    const sideW = (W - win.widthM) / 2;
    box(sideW, H, 0.14, wallMat, -(win.widthM / 2 + sideW / 2), H / 2, -D / 2);
    box(sideW, H, 0.14, wallMat, win.widthM / 2 + sideW / 2, H / 2, -D / 2);
    box(win.widthM, win.sillM, 0.14, wallMat, 0, win.sillM / 2, -D / 2);
    box(win.widthM, H - win.sillM - win.heightM, 0.14, wallMat, 0, (H + win.sillM + win.heightM) / 2, -D / 2);
    // Window frame + PBR glass + outside sky/sea (procedural, no photo).
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(win.widthM, win.heightM), glassMat);
    glass.position.set(0, win.sillM + win.heightM / 2, -D / 2); scene.add(glass);
    for (const fx of [-win.widthM / 2, -win.widthM / 6, win.widthM / 6, win.widthM / 2]) {
      box(0.07, win.heightM, 0.09, trimMat, fx, win.sillM + win.heightM / 2, -D / 2);
    }
    box(win.widthM + 0.14, 0.08, 0.1, trimMat, 0, win.sillM, -D / 2);
    box(win.widthM + 0.14, 0.08, 0.1, trimMat, 0, win.sillM + win.heightM, -D / 2);
    box(win.widthM, 0.06, 0.08, trimMat, 0, win.sillM + win.heightM / 2, -D / 2);
    {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
      const x = c.getContext('2d')!;
      const sky = x.createLinearGradient(0, 0, 0, 512);
      sky.addColorStop(0, '#79bde8'); sky.addColorStop(0.52, '#cdeefb'); sky.addColorStop(0.54, '#1b7fae'); sky.addColorStop(0.88, '#55b6cc'); sky.addColorStop(1, '#ecd9ae');
      x.fillStyle = sky; x.fillRect(0, 0, 1024, 512);
      x.fillStyle = 'rgba(255,255,255,.8)';
      for (let i = 0; i < 90; i++) x.fillRect((i * 113) % 1024, 285 + ((i * 37) % 150), 34 + (i % 5) * 12, 2);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const outside = new THREE.Mesh(new THREE.PlaneGeometry(18, 7), new THREE.MeshBasicMaterial({ map: tex }));
      outside.position.set(0, 2.4, -D / 2 - 4.5); scene.add(outside);
    }

    // Puddle: water shader, Fresnel + foam edge, no physics simulation.
    const puddle = cyl(1, 1, 0.025, makeWaterMaterial(0.5, 0.5, 0x14506e, 0x4db8cc), -0.9, 0.018, -0.55, 36);
    puddle.scale.set(TEST_ROOM.puddle.widthM / 2, 1, TEST_ROOM.puddle.depthM / 2);
    puddle.castShadow = false;

    // Lamp: emissive shade + the ONE dynamic light (spot with shadow).
    cyl(0.22, 0.28, 0.05, darkMat, -3.25, 0.025, 1.9);
    cyl(0.025, 0.025, 1.55, goldMat, -3.25, 0.8, 1.9, 10);
    const shade = cyl(0.24, 0.34, 0.42, new THREE.MeshStandardMaterial({ color: 0xffe2ae, emissive: 0xffb85c, emissiveIntensity: 1.6, roughness: 0.6 }), -3.25, 1.72, 1.9, 24);
    shade.castShadow = false;
    const lamp = new THREE.SpotLight(0xffd9a0, 55, 12, Math.PI / 3.2, 0.55, 1.6);
    lamp.position.set(-3.25, 1.78, 1.9);
    lamp.target.position.set(-0.6, 0, -0.2);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(budget.shadowMapPx, budget.shadowMapPx);
    scene.add(lamp, lamp.target);

    // Small desk + PC screen (asset scale reference), plant, rug.
    box(1.7, 0.06, 0.72, trimMat, -2.65, 0.74, -2.35).castShadow = true;
    for (const [lx, lz] of [[-3.4, -2.62], [-1.9, -2.62], [-3.4, -2.08], [-1.9, -2.08]] as const) box(0.06, 0.72, 0.06, darkMat, lx, 0.36, lz);
    box(0.78, 0.48, 0.04, darkMat, -2.65, 1.12, -2.48);
    const screen = box(0.72, 0.42, 0.015, new THREE.MeshBasicMaterial({ color: 0x10233d }), -2.65, 1.12, -2.455);
    screen.castShadow = false;
    box(0.62, 0.025, 0.22, darkMat, -2.65, 0.79, -2.22);
    cyl(0.24, 0.19, 0.38, trimMat, 3.45, 0.19, 2.25);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2e7d46, roughness: 0.85, side: THREE.DoubleSide });
    for (let i = 0; i < 9; i++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.85, 5), leafMat);
      leaf.scale.z = 0.22;
      leaf.position.set(3.45 + Math.cos(i * 0.7) * 0.14, 0.78, 2.25 + Math.sin(i * 0.7) * 0.14);
      leaf.rotation.z = Math.cos(i * 0.7) * 0.5; leaf.rotation.x = -Math.sin(i * 0.7) * 0.5;
      leaf.castShadow = true; scene.add(leaf);
    }
    const rug = cyl(1.15, 1.15, 0.018, new THREE.MeshStandardMaterial({ color: 0x33566e, roughness: 0.95 }), 0.7, 0.012, 1.35, 32);
    rug.castShadow = false;

    // Three real steps + landing for Foot IK (rise 0.175, tread 0.30).
    const st = TEST_ROOM.steps;
    for (let i = 0; i < st.count; i++) {
      const topY = (i + 1) * st.riseM;
      box(st.widthM, topY, st.treadM, trimMat, 2.15 + st.widthM / 2, topY / 2, -1.15 - st.treadM * (i + 0.5)).castShadow = true;
    }
    box(st.widthM, st.count * st.riseM, 0.95, woodMat, 2.15 + st.widthM / 2, (st.count * st.riseM) / 2, -1.15 - st.treadM * st.count - 0.475);
    box(0.05, 0.85, 1.75, glassMat, 2.12, 0.72, -1.95).castShadow = false;

    const owner = buildOwnerCharacter();
    owner.group.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()); m.castShadow = Math.max(size.x, size.y, size.z) > 0.18 && Math.min(size.x, size.y, size.z) > 0.035; });
    owner.group.position.set(0.7, 0, 0.85);
    owner.group.rotation.y = Math.PI;
    scene.add(owner.group);

    // Footstep decals, pooled.
    const prints: Array<{ mesh: THREE.Mesh; life: number }> = [];
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.29), new THREE.MeshBasicMaterial({ color: 0x2a2118, transparent: true, opacity: 0, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); prints.push({ mesh: m, life: 0 });
    }
    let printCursor = 0;

    let yaw = 0, pitch = 0.3, camDist = portrait ? 4.8 : 4.4, heading = Math.PI, walkPhase = 0, lastStep = 0;
    let introView = true; // prima vista: finestra, pozzanghera, lampada, gradini e padrone insieme
    camera.position.set(portrait ? 3.1 : 3.45, 2.35, 2.55);
    const keys = new Set<string>();
    const pointers = new Map<number, { x: number; y: number }>();
    let pinch = 0, lastX = 0, lastY = 0, dragging = false;
    const onPointerDown = (e: PointerEvent) => { introView = false; pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); dragging = true; lastX = e.clientX; lastY = e.clientY; el.setPointerCapture(e.pointerId); };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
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
    const onWheel = (e: WheelEvent) => { e.preventDefault(); camDist = THREE.MathUtils.clamp(camDist * (e.deltaY > 0 ? 1.12 : 0.89), 2.2, 8); };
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

    const resize = () => {
      const w = mount.clientWidth || 1, h = mount.clientHeight || 1;
      camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(mount);

    const samples: number[] = [];
    resetStatsRef.current = () => { samples.length = 0; };
    let raf = 0, lastT = performance.now(), lastStats = 0, lastQuality = performance.now(), tier = 0, fpsEma = 60;
    const colliders = [
      { x: -3.25, z: 1.9, r: 0.42 }, { x: -2.65, z: -2.35, r: 0.95 }, { x: 3.45, z: 2.25, r: 0.45 },
    ];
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

      const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      let ix = ((keys.has('KeyD') || keys.has('ArrowRight')) ? 1 : 0) - ((keys.has('KeyA') || keys.has('ArrowLeft')) ? 1 : 0) + joyRef.current.x;
      let iz = ((keys.has('KeyW') || keys.has('ArrowUp')) ? 1 : 0) - ((keys.has('KeyS') || keys.has('ArrowDown')) ? 1 : 0) - joyRef.current.y;
      const mag = Math.hypot(ix, iz);
      if (mag > 1) { ix /= mag; iz /= mag; }
      const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || mag > 0.93;
      const speed = (run ? 4.6 : 2.4) * Math.min(1, mag);
      const move = new THREE.Vector3().addScaledVector(fwd, iz).addScaledVector(right, ix);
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
      const look = new THREE.Vector3(owner.group.position.x, owner.group.position.y + 1.45, owner.group.position.z);
      const horiz = Math.cos(pitch) * camDist;
      const camTarget = new THREE.Vector3(look.x - fwd.x * horiz, look.y + Math.sin(pitch) * camDist + 0.35, look.z - fwd.z * horiz);
      camTarget.x = THREE.MathUtils.clamp(camTarget.x, -W / 2 + 0.35, W / 2 - 0.35);
      camTarget.z = THREE.MathUtils.clamp(camTarget.z, -D / 2 + 0.35, D / 2 - 0.35);
      camTarget.y = THREE.MathUtils.clamp(camTarget.y, 0.55, H - 0.18);
      if (introView) {
        camera.position.lerp(new THREE.Vector3(portrait ? 3.1 : 3.45, 2.35, 2.55), 1 - Math.exp(-dt * 5));
        camera.lookAt(-0.55, 0.75, -1.25);
      } else {
        camera.position.lerp(camTarget, 1 - Math.exp(-dt * 8));
        camera.lookAt(look.x + fwd.x * 1.6, look.y + 0.12, look.z + fwd.z * 1.6);
      }

      for (const slot of prints) {
        if (slot.life > 0) {
          slot.life = Math.max(0, slot.life - dt / 5);
          (slot.mesh.material as THREE.MeshBasicMaterial).opacity = slot.life * 0.3;
          if (slot.life === 0) slot.mesh.visible = false;
        }
      }
      renderer.render(scene, camera);
      if (statsRef.current && now - lastStats > 500) {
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
      cancelAnimationFrame(raf); ro.disconnect();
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

  return (
    <div className="relative w-full h-full min-h-0">
      <div ref={mountRef} className="absolute inset-0" aria-label="Stanza test Nexus: finestra vetro, pozzanghera acqua shader, lampada unica luce dinamica, tre gradini Foot IK, padrone cammina, FPS e budget asset veri" />
      <div className="absolute left-3 top-3 z-10 rounded-xl bg-black/55 text-white px-3 py-2 text-[12px] leading-snug pointer-events-none select-none">
        <div className="font-semibold">Stanza test · asset + FPS</div>
        <div className="text-white/80">Finestra vetro · pozzanghera · lampada · 3 gradini</div>
        <div ref={statsRef} className="whitespace-pre-line text-emerald-200 mt-1">FPS …</div>
      </div>
      <div className="absolute right-3 top-3 z-10 flex gap-2">
        <button onClick={() => resetStatsRef.current()} className="rounded-full bg-black/50 text-white text-[11px] px-3 py-1.5">Reset FPS</button>
        <button onClick={onExit} className="rounded-full bg-black/50 text-white text-[11px] px-3 py-1.5">Nexus grande</button>
      </div>
      <div
        role="application" aria-label="Joystick stanza test"
        className="absolute left-4 bottom-4 z-10 w-28 h-28 rounded-full border border-white/40 bg-black/25 backdrop-blur-sm touch-none select-none"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); joyPointer(e); }}
        onPointerMove={(e) => { if (e.buttons) joyPointer(e); }}
        onPointerUp={joyEnd} onPointerCancel={joyEnd}
      >
        <div ref={knobRef} className="absolute left-1/2 top-1/2 w-12 h-12 rounded-full bg-white/85 shadow" style={{ transform: 'translate(-50%,-50%)' }} />
      </div>
      <div className="absolute right-3 bottom-3 z-10 rounded-full bg-black/40 text-white/90 text-[11px] px-3 py-1 pointer-events-none select-none">WASD/joystick · trascina camera · pinch zoom · sali 3 gradini</div>
    </div>
  );
}
