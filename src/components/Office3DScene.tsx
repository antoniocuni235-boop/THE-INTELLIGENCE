import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Agent, AgentDialogue, MarketSnapshot, NewsItem, PaperTrade, ProfitLoungeStatus, StudyRecord, AgentWorkTask } from '../shared/types';
import { FLAT_SHELL } from '../shared/flatShell';
import windowPhotoUrl from '../assets/window-photo.webp';
import { buildOwnerCharacter } from './ownerWalkCity';
import { buildPhotoScene } from './photoScene';
import { resolveGroundY } from '../shared/nexusAurelia';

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
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  return t;
}


export function Office3DScene(props: Office3DSceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const joyRef = useRef({ x: 0, y: 0 });
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const { width: W, depth: D, height: H } = FLAT_SHELL;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xbfe6f7);
    const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 500);
    const portrait = mount.clientHeight > mount.clientWidth;
    camera.fov = portrait ? 76 : 64; camera.updateProjectionMatrix();
    camera.position.set(0, 3.4, 46); // dietro il padrone, guarda la vetrata a 88 m

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, portrait ? 1.5 : 1.85));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.32;
    mount.appendChild(renderer.domElement);

    // Look 360 da dentro: trascina (touch/mouse) per girare davanti/dietro/lati.
    // WASD/frecce muovono piano dentro la struttura, sempre restando dentro.
    let yaw = 0; // 0 = vetrata davanti (-Z); PI = muro dietro (+Z)
    let pitch = 0.58; // vista alta monumentale come foto riferimento
    const keys = new Set<string>();
    let dragging = false; let lastX = 0; let lastY = 0;
    const el = renderer.domElement;
    el.style.touchAction = 'none'; el.style.cursor = 'grab';
    const onPointerDown = (e: PointerEvent) => { dragging = true; lastX = e.clientX; lastY = e.clientY; downX = e.clientX; downY = e.clientY; el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      yaw -= (e.clientX - lastX) * 0.0042;
      pitch = THREE.MathUtils.clamp(pitch - (e.clientY - lastY) * 0.0032, -0.55, 0.95);
      lastX = e.clientX; lastY = e.clientY;
    };
    let downX = 0; let downY = 0;
    const onPointerUp = (e: PointerEvent) => {
      dragging = false; el.style.cursor = 'grab';
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 7) return; // era trascinamento camera
      const rect = el.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(photoScene.group.children, true).find((h) => h.object.userData.agentId);
      const agent = hit ? props.agents.find((a) => a.id === hit.object.userData.agentId) : undefined;
      if (agent) props.onSelectAgent(agent);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (/^(Key[WASD]|Arrow|Shift)/.test(e.code)) keys.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    scene.add(new THREE.HemisphereLight(0xeaf6ff, 0xcbb99a, 1.65));
    const sun = new THREE.DirectionalLight(0xfff1dd, 3.6);
    sun.position.set(18, 26, -160); sun.target.position.set(0, 2, 45); scene.add(sun.target); sun.castShadow = true;
    sun.shadow.mapSize.set(portrait ? 1024 : 2048, portrait ? 1024 : 2048);
    sun.shadow.camera.left = -60; sun.shadow.camera.right = 60;
    sun.shadow.camera.top = 55; sun.shadow.camera.bottom = -55; sun.shadow.camera.far = 320;
    scene.add(sun);

    // Fuori vetrata: foto originale padrone, grande, pulita, non deformata
    // (aspect 736x1313 rispettato). Animazione leggera shader: acqua/riflessi
    // sotto, palme/cielo sopra, centro stabile. Distorsione UV minima.
    const photoTex = new THREE.TextureLoader().load(windowPhotoUrl);
    photoTex.colorSpace = THREE.SRGBColorSpace; photoTex.anisotropy = 8;
    const photoUniforms = { uMap: { value: photoTex }, uTime: { value: 0 } };
    const photoMat = new THREE.ShaderMaterial({
      uniforms: photoUniforms,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `
        uniform sampler2D uMap; uniform float uTime; varying vec2 vUv;
        vec3 samplePhoto(vec2 uv){
          float water = smoothstep(0.52, 0.08, uv.y);
          uv.x += sin(uv.y*110.0 + uTime*1.25) * 0.0018 * water;
          uv.y += sin(uv.x*80.0 + uTime*0.8) * 0.0010 * water;
          float palms = smoothstep(0.58, 0.92, uv.y);
          uv.x += sin(uTime*0.65 + uv.y*9.0 + uv.x*4.0) * 0.0016 * palms;
          float sky = smoothstep(0.72, 1.0, uv.y);
          uv.x += uTime * 0.00035 * sky;
          float shimmer = 1.0 + sin(uv.x*190.0 + uv.y*140.0 + uTime*2.2) * 0.022 * water;
          return texture2D(uMap, clamp(uv, 0.001, 0.999)).rgb * shimmer;
        }
        void main(){
          // Foto INTERA senza crop/stretch: proporzione originale 736x1313,
          // altezza = vetrata 36 m, larghezza reale 20,2 m centrata.
          // Ai lati estensione sfumata dai bordi veri della foto (cielo/acqua/
          // spiaggia continuano), nessun pannello blu/fake.
          float photoAspect = 736.0 / 1313.0;
          float photoWidthFrac = (36.0 * photoAspect) / 90.0; // 0.224
          float x0 = 0.5 - photoWidthFrac * 0.5;
          float x1 = 0.5 + photoWidthFrac * 0.5;
          vec3 col;
          if (vUv.x >= x0 && vUv.x <= x1) {
            vec2 puv = vec2((vUv.x - x0) / photoWidthFrac, vUv.y);
            col = samplePhoto(puv);
          } else {
            // Mare diurno luminoso come foto riferimento: cielo, mare
            // turchese con onde animate, spiaggia chiara. Foto originale
            // resta intera al centro, senza stretch.
            float horizon = 0.58;
            vec3 sky = mix(vec3(0.78,0.91,0.98), vec3(0.45,0.75,0.94), smoothstep(horizon,1.0,vUv.y));
            float wave = sin(vUv.x*90.0 + vUv.y*160.0 + uTime*1.4)*0.5+0.5;
            float foam = smoothstep(0.86,0.98,sin(vUv.y*95.0 - uTime*1.1 + sin(vUv.x*22.0)*1.4)*0.5+0.5);
            vec3 sea = mix(vec3(0.05,0.55,0.72), vec3(0.25,0.85,0.88), smoothstep(0.18,horizon,vUv.y));
            sea += wave*0.025 + foam*0.16*smoothstep(0.52,0.30,vUv.y);
            vec3 beach = vec3(0.94,0.86,0.68);
            col = vUv.y > horizon ? sky : (vUv.y > 0.30 ? sea : mix(beach, sea, smoothstep(0.16,0.30,vUv.y)));
            float edgeFade = smoothstep(0.0,0.05, min(abs(vUv.x-x0),abs(vUv.x-x1)));
            col = mix(samplePhoto(vec2(vUv.x < x0 ? 0.02 : 0.98, vUv.y)), col, 0.35+0.65*edgeFade);
          }
          col = pow(col, vec3(0.68)) * 1.38; gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const photo = new THREE.Mesh(new THREE.PlaneGeometry(W, H), photoMat);
    photo.position.set(0, H / 2, -D / 2 - 0.8);
    scene.add(photo);

    // Pavimento unico, piatto, dritto, marmo pulito.
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(W, 0.35, D),
      new THREE.MeshPhysicalMaterial({ map: marbleTexture(), color: 0xdcc7a8, roughness: 0.3, metalness: 0.03, clearcoat: 0.85, clearcoatRoughness: 0.12, envMapIntensity: 0.7 }),
    );
    floor.position.y = -0.175; floor.receiveShadow = true; scene.add(floor);
    const sunsetGlow = new THREE.Mesh(new THREE.PlaneGeometry(22, D * 0.92), new THREE.MeshBasicMaterial({ color: 0xff9a3d, transparent: true, opacity: 0.035, blending: THREE.AdditiveBlending, depthWrite: false }));
    sunsetGlow.rotation.x = -Math.PI / 2; sunsetGlow.position.set(3, 0.03, -2); scene.add(sunsetGlow);

    // Tetto/soffitto tutto chiuso, piatto e dritto.
    const ceiling = new THREE.Mesh(
      new THREE.BoxGeometry(W + 1.2, 0.55, 34),
      new THREE.MeshStandardMaterial({ color: 0xf7f7f4, roughness: 0.55 }),
    );
    ceiling.position.set(0, H + 0.275, D / 2 - 17); ceiling.castShadow = true; scene.add(ceiling);
    const ceilingInner = new THREE.Mesh(
      new THREE.PlaneGeometry(W, 34),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide }),
    );
    ceilingInner.rotation.x = Math.PI / 2; ceilingInner.position.set(0, H - 0.02, D / 2 - 17); scene.add(ceilingInner);

    // Luci soffitto dritte e pulite.
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff6dd });
    for (let ix = -4; ix <= 4; ix++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, D - 6), lightMat);
      strip.position.set(ix * 10, H - 0.08, 0); scene.add(strip);
    }
    for (let iz = -4; iz <= 4; iz++) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(W, 0.55, 0.55), new THREE.MeshStandardMaterial({ color: 0xe8e2d6, roughness: 0.6 }));
      beam.position.set(0, H - 0.35, iz * 11); scene.add(beam);
    }

    // Vetrate dritte su tutti i lati + montanti puliti.
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xcfefff, transparent: true, opacity: 0.10, roughness: 0.05, metalness: 0,
      transmission: 0.35, side: THREE.DoubleSide,
    });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x2f3b44, roughness: 0.35, metalness: 0.65 });
    const addGlassWall = (w: number, x: number, z: number, rotY: number) => {
      const g = new THREE.Group();
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, H), glassMat);
      glass.position.y = H / 2; g.add(glass);
      const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, 0.28), frameMat); top.position.y = H; g.add(top);
      const bottom = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, 0.28), frameMat); bottom.position.y = 0.14; g.add(bottom);
      const count = Math.round(w / 6);
      for (let i = 0; i <= count; i++) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, H, 0.12), frameMat);
        m.position.set(-w / 2 + (i * w) / count, H / 2, 0); m.castShadow = true; g.add(m);
      }
      const mid = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.08), frameMat); mid.position.y = H * 0.55; g.add(mid);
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

    // Personaggio padrone: capelli scuri ondulati, barba, felpa nera con
    // cappuccio, orologio oro polso sinistro, scarpe bianche (sue foto).
    const owner = buildOwnerCharacter();
    owner.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = true; });
    owner.group.position.set(6, 0, 29);
    owner.group.rotation.y = Math.PI; // guarda la vetrata (-Z)
    scene.add(owner.group);
    let ownerHeading = Math.PI;
    let walkPhase = 0;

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
      // Movimento padrone relativo alla camera: WASD/frecce + joystick mobile.
      const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      let ix = ((keys.has('KeyD') || keys.has('ArrowRight')) ? 1 : 0) - ((keys.has('KeyA') || keys.has('ArrowLeft')) ? 1 : 0) + joyRef.current.x;
      let iz = ((keys.has('KeyW') || keys.has('ArrowUp')) ? 1 : 0) - ((keys.has('KeyS') || keys.has('ArrowDown')) ? 1 : 0) - joyRef.current.y;
      const mag = Math.hypot(ix, iz);
      if (mag > 1) { ix /= mag; iz /= mag; }
      const run = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const speed = (run ? 7.2 : 3.4) * Math.min(1, mag); // camminata/corsa umane, non scivolata
      const move = new THREE.Vector3().addScaledVector(fwd, iz).addScaledVector(right, ix);
      if (mag > 0.08 && move.lengthSq() > 0) {
        move.normalize();
        const prevX = owner.group.position.x, prevZ = owner.group.position.z, prevY = owner.group.position.y;
        owner.group.position.addScaledVector(move, speed * dt);
        // Scale/balconi salibili: quota dal suolo vero (gradini/piani).
        // Bordo balcone senza scala = parapetto: passo bloccato, niente cadute.
        const groundY = resolveGroundY(owner.group.position.x, owner.group.position.z, prevY);
        if (prevY - groundY > 1.2) { owner.group.position.x = prevX; owner.group.position.z = prevZ; }
        else owner.group.position.y += (groundY - owner.group.position.y) * Math.min(1, dt * 14);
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
        owner.setWalk(walkPhase, speed);
      } else {
        owner.setWalk(now / 1000, 0);
      }
      // Camera segue dietro il padrone, gira 360 con trascinamento.
      const dist = portrait ? 11 : 13.5;
      const camTarget = new THREE.Vector3(
        owner.group.position.x - fwd.x * dist,
        owner.group.position.y + 4.0 + pitch * 9.5,
        owner.group.position.z - fwd.z * dist,
      );
      camTarget.x = THREE.MathUtils.clamp(camTarget.x, -W / 2 + 1.5, W / 2 - 1.5);
      camTarget.z = THREE.MathUtils.clamp(camTarget.z, -D / 2 + 1.5, D / 2 - 1.5);
      camTarget.y = THREE.MathUtils.clamp(camTarget.y, 0.7, 30);
      camera.position.lerp(camTarget, 1 - Math.exp(-dt * 7));
      camera.lookAt(owner.group.position.x - 3, owner.group.position.y + 1.1 + pitch * 1.1, owner.group.position.z - 6);
      photoScene.update(now / 1000);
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

  const joyPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    joyRef.current = { x: dx, y: dy };
    setKnob({ x: dx * 34, y: dy * 34 });
  };
  const joyEnd = () => { joyRef.current = { x: 0, y: 0 }; setKnob({ x: 0, y: 0 }); };
  return (
    <div className="relative w-full h-full min-h-0">
      <div ref={mountRef} className="absolute inset-0" aria-label="Centramind come foto dentro struttura 100 metri: cupola vetro mare, balconi curvi, cascate, pod vetro, piscina, globo centro, 30 agenti ai PC, padrone cammina con WASD o joystick, chat sotto" />
      <div
        role="application" aria-label="Joystick per camminare"
        className="absolute left-4 bottom-4 z-10 w-28 h-28 rounded-full border border-white/40 bg-black/25 backdrop-blur-sm touch-none select-none"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); joyPointer(e); }}
        onPointerMove={(e) => { if (e.buttons) joyPointer(e); }}
        onPointerUp={joyEnd} onPointerCancel={joyEnd}
      >
        <div className="absolute left-1/2 top-1/2 w-12 h-12 rounded-full bg-white/85 shadow" style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }} />
      </div>
      <div className="absolute right-3 bottom-3 z-10 rounded-full bg-black/35 text-white/90 text-[11px] px-3 py-1 pointer-events-none select-none">WASD cammina · Shift corre · scale salibili · clic PC/agente dettaglio</div>
    </div>
  );
}
