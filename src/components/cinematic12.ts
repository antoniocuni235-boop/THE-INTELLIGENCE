import * as THREE from 'three';

/**
 * Cinematic 12-step WebGL layer (reel method adapted to the office):
 *  1 procedural sky dome          7 volumetric light cones
 *  2 HDRI-like PMREM environment  8 light-bounce approximation
 *  3 planar floor reflection      9 dust / light particles
 *  4 PBR texture sets            10 contact AO darkening
 *  5 normal maps                 11 ACES + cinematic colour grade
 *  6 soft shadows                12 adaptive quality tiers
 *
 * Honest limits: this is Three.js rasterised WebGL. It is not Unreal
 * Engine, not MetaHuman and not path tracing; reflections/particles/AO are
 * real-time approximations chosen to stay fluid on a phone.
 */

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
}

type PbrKind = 'marble' | 'wood' | 'leather' | 'brushedMetal' | 'flutedWall';

const pbrCache = new Map<string, PbrTextureSet>();

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')!];
}

function finishTex(
  c: HTMLCanvasElement,
  maxAniso: number,
  repeatX: number,
  repeatY: number,
  srgb: boolean,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAniso);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Deterministic value-noise-ish grain: same texture every load, no flicker. */
function grain(ctx: CanvasRenderingContext2D, size: number, count: number, alpha: number, light = true) {
  for (let i = 0; i < count; i++) {
    const x = (i * 613 + ((i * i) % 127)) % size;
    const y = (i * 797 + ((i * 37) % 113)) % size;
    ctx.fillStyle = light && i % 3 !== 0
      ? `rgba(255,244,220,${alpha})`
      : `rgba(0,0,0,${alpha})`;
    ctx.fillRect(x, y, 1.4, 1.4);
  }
}

function paintHeight(ctx: CanvasRenderingContext2D, kind: PbrKind, size: number) {
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  if (kind === 'marble') {
    // Slab seams cut into the height field + raised calcite veins.
    ctx.strokeStyle = '#202020';
    ctx.lineWidth = Math.max(2, size / 170);
    for (let i = 0; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo((i * size) / 2, 0); ctx.lineTo((i * size) / 2, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, (i * size) / 2); ctx.lineTo(size, (i * size) / 2); ctx.stroke();
    }
    for (let v = 0; v < 22; v++) {
      ctx.strokeStyle = v % 3 === 0 ? '#b8b8b8' : '#969696';
      ctx.lineWidth = 0.8 + (v % 3) * 0.5;
      ctx.beginPath();
      let x = (v * 167) % size;
      let y = (v * 113) % size;
      ctx.moveTo(x, y);
      for (let s = 0; s < 14; s++) {
        x += size / 18 + Math.sin(v * 1.7 + s) * size / 30;
        y += size / 26 + Math.cos(v + s * 1.2) * size / 34;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (kind === 'wood') {
    for (let y = 0; y < size; y += 2) {
      const wave = Math.sin(y * 0.11) * 18 + Math.sin(y * 0.023 + 2) * 26;
      const v = 118 + wave + ((y * 37) % 13);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, size, 2);
    }
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = i % 2 ? 'rgba(52,52,52,0.55)' : 'rgba(196,196,196,0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const y0 = (i * 89) % size;
      ctx.moveTo(0, y0);
      for (let x = 0; x <= size; x += size / 8) {
        ctx.lineTo(x, y0 + Math.sin(x * 0.02 + i) * 5);
      }
      ctx.stroke();
    }
  } else if (kind === 'leather') {
    // Pebbled cells: overlapping soft bumps with dark creases between them.
    const cell = Math.max(10, size / 34);
    for (let gy = 0; gy < size / cell + 1; gy++) {
      for (let gx = 0; gx < size / cell + 1; gx++) {
        const x = gx * cell + ((gy * 37 + gx * 17) % 7) - 3;
        const y = gy * cell + ((gx * 29 + gy * 11) % 7) - 3;
        const rg = ctx.createRadialGradient(x, y, 0, x, y, cell * 0.72);
        rg.addColorStop(0, '#a8a8a8');
        rg.addColorStop(0.72, '#7c7c7c');
        rg.addColorStop(1, '#3c3c3c');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(x, y, cell * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (kind === 'brushedMetal') {
    for (let x = 0; x < size; x += 1) {
      const v = 112 + ((x * 53) % 41) + Math.sin(x * 0.7) * 10;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, 0, 1, size);
    }
    for (let i = 0; i < 34; i++) {
      ctx.strokeStyle = i % 2 ? 'rgba(210,210,210,0.35)' : 'rgba(40,40,40,0.35)';
      ctx.lineWidth = 0.7;
      const x = (i * 197) % size;
      ctx.beginPath(); ctx.moveTo(x, (i * 61) % size); ctx.lineTo(x + 8, ((i * 61) % size) + size / 3); ctx.stroke();
    }
  } else {
    // Fluted wall: vertical ribs with a shadow gap at each joint.
    const rib = size / 16;
    for (let x = 0; x < size; x += rib) {
      const grad = ctx.createLinearGradient(x, 0, x + rib, 0);
      grad.addColorStop(0, '#2e2e2e');
      grad.addColorStop(0.42, '#b4b4b4');
      grad.addColorStop(0.68, '#8a8a8a');
      grad.addColorStop(1, '#242424');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, rib, size);
    }
    ctx.fillStyle = 'rgba(24,24,24,0.8)';
    ctx.fillRect(0, size * 0.08, size, 3);
  }
  grain(ctx, size, Math.round(size * 2.4), 0.1);
}

/** Sobel height -> tangent-space normal map (real normal detail, no asset). */
function heightToNormal(height: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const size = height.width;
  const src = height.getContext('2d')!.getImageData(0, 0, size, size).data;
  const [out, ctx] = canvas(size);
  const img = ctx.createImageData(size, size);
  const h = (x: number, y: number) => src[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const o = (y * size + x) * 4;
      img.data[o] = ((-dx * inv) * 0.5 + 0.5) * 255;
      img.data[o + 1] = ((dy * inv) * 0.5 + 0.5) * 255;
      img.data[o + 2] = inv * 255;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function paintAlbedo(ctx: CanvasRenderingContext2D, kind: PbrKind, size: number) {
  if (kind === 'marble') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#10151e');
    grad.addColorStop(0.5, '#161d29');
    grad.addColorStop(1, '#0a0e15');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    for (let v = 0; v < 18; v++) {
      ctx.strokeStyle = v % 5 === 0 ? 'rgba(216,190,138,0.16)' : 'rgba(210,226,245,0.09)';
      ctx.lineWidth = v % 4 === 0 ? 1.6 : 0.8;
      ctx.beginPath();
      let x = (v * 167) % size;
      let y = (v * 113) % size;
      ctx.moveTo(x, y);
      for (let s = 0; s < 14; s++) {
        x += size / 18 + Math.sin(v * 1.7 + s) * size / 30;
        y += size / 26 + Math.cos(v + s * 1.2) * size / 34;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (kind === 'wood') {
    ctx.fillStyle = '#2a1c12';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) {
      const wave = Math.sin(y * 0.11) * 0.5 + Math.sin(y * 0.023 + 2) * 0.5;
      ctx.fillStyle = wave > 0 ? `rgba(122,82,48,${0.12 + wave * 0.16})` : `rgba(8,4,2,${0.14 - wave * 0.18})`;
      ctx.fillRect(0, y, size, 2);
    }
  } else if (kind === 'leather') {
    ctx.fillStyle = '#8f8f8f'; // neutral: material colour tints it
    ctx.fillRect(0, 0, size, size);
    grain(ctx, size, size * 5, 0.14);
  } else if (kind === 'brushedMetal') {
    ctx.fillStyle = '#9a9a9a'; // neutral: gold/alu colour comes from material
    ctx.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 2) {
      ctx.fillStyle = (x * 53) % 41 > 20 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(x, 0, 1, size);
    }
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#131c2b');
    grad.addColorStop(0.55, '#0d1523');
    grad.addColorStop(1, '#090f19');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const rib = size / 16;
    for (let x = 0; x < size; x += rib) {
      const g = ctx.createLinearGradient(x, 0, x + rib, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.45)');
      g.addColorStop(0.42, 'rgba(255,240,214,0.08)');
      g.addColorStop(1, 'rgba(0,0,0,0.48)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, rib, size);
    }
    ctx.fillStyle = 'rgba(212,175,55,0.18)';
    ctx.fillRect(0, 0, 2, size);
  }
}

function paintRoughness(ctx: CanvasRenderingContext2D, kind: PbrKind, size: number) {
  const base = kind === 'marble' ? '#4a4a4a'
    : kind === 'wood' ? '#6e6e6e'
      : kind === 'leather' ? '#a8a8a8'
        : kind === 'brushedMetal' ? '#565656' : '#626262';
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  grain(ctx, size, size * 4, 0.16);
  if (kind === 'marble') {
    ctx.strokeStyle = '#b8b8b8';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo((i * size) / 2, 0); ctx.lineTo((i * size) / 2, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, (i * size) / 2); ctx.lineTo(size, (i * size) / 2); ctx.stroke();
    }
  }
  if (kind === 'brushedMetal') {
    for (let x = 0; x < size; x += 2) {
      ctx.fillStyle = (x * 53) % 41 > 20 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.14)';
      ctx.fillRect(x, 0, 1, size);
    }
  }
}

function paintAo(ctx: CanvasRenderingContext2D, kind: PbrKind, size: number) {
  ctx.fillStyle = '#f2f2f2';
  ctx.fillRect(0, 0, size, size);
  if (kind === 'marble' || kind === 'flutedWall') {
    ctx.strokeStyle = 'rgba(30,30,30,0.75)';
    ctx.lineWidth = Math.max(3, size / 110);
    if (kind === 'marble') {
      for (let i = 0; i <= 2; i++) {
        ctx.beginPath(); ctx.moveTo((i * size) / 2, 0); ctx.lineTo((i * size) / 2, size); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, (i * size) / 2); ctx.lineTo(size, (i * size) / 2); ctx.stroke();
      }
    } else {
      const rib = size / 16;
      for (let x = 0; x < size; x += rib) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, size); ctx.stroke();
      }
    }
  }
  grain(ctx, size, size * 3, 0.1, false);
}

/** Cached procedural PBR set: albedo + normal + roughness + AO. */
export function getPbrTextureSet(
  kind: PbrKind,
  maxAniso: number,
  size = 512,
  repeatX = 1,
  repeatY = 1,
): PbrTextureSet {
  const key = `${kind}:${size}:${repeatX}x${repeatY}`;
  const cached = pbrCache.get(key);
  if (cached) return cached;
  const [albedo, albedoCtx] = canvas(size);
  paintAlbedo(albedoCtx, kind, size);
  const [height, heightCtx] = canvas(size);
  paintHeight(heightCtx, kind, size);
  const normal = heightToNormal(height, kind === 'leather' ? 2.2 : kind === 'flutedWall' ? 2.6 : 1.6);
  const [rough, roughCtx] = canvas(size);
  paintRoughness(roughCtx, kind, size);
  const [ao, aoCtx] = canvas(size);
  paintAo(aoCtx, kind, size);
  const set: PbrTextureSet = {
    map: finishTex(albedo, maxAniso, repeatX, repeatY, true),
    normalMap: finishTex(normal, maxAniso, repeatX, repeatY, false),
    roughnessMap: finishTex(rough, maxAniso, repeatX, repeatY, false),
    aoMap: finishTex(ao, maxAniso, repeatX, repeatY, false),
  };
  pbrCache.set(key, set);
  return set;
}

/** Apply a PBR set to an existing standard/physical material in place. */
export function applyPbrSet(
  mat: THREE.MeshStandardMaterial,
  set: PbrTextureSet,
  opts: { normalScale?: number; aoIntensity?: number; useMap?: boolean } = {},
) {
  if (opts.useMap !== false) mat.map = set.map;
  mat.normalMap = set.normalMap;
  mat.normalScale.setScalar(opts.normalScale ?? 0.55);
  mat.roughnessMap = set.roughnessMap;
  mat.aoMap = set.aoMap;
  mat.aoMapIntensity = opts.aoIntensity ?? 0.65;
  mat.needsUpdate = true;
}

/**
 * HDRI-like environment built from the office itself: warm ceiling strips,
 * blue north screens, gold side coves and a dark floor, PMREM-filtered so
 * marble/glass/metal reflect the room's own light colours.
 */
export function buildOfficeEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const env = new THREE.Scene();
  env.background = new THREE.Color('#05080f');
  const addPanel = (
    w: number, h: number, color: string, intensity: number,
    pos: [number, number, number], rot: [number, number, number],
  ) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    env.add(mesh);
  };
  // Warm ceiling light field
  addPanel(18, 10, '#ffe2b0', 5.2, [0, 8, 0], [Math.PI / 2, 0, 0]);
  addPanel(12, 1.2, '#ffd27a', 7, [-6, 7.6, 4], [Math.PI / 2, 0, 0]);
  addPanel(12, 1.2, '#bfdbfe', 5, [6, 7.6, 4], [Math.PI / 2, 0, 0]);
  // Blue hero-screen wall (north) + gold coves east/west
  addPanel(20, 6, '#2e6ea8', 3.4, [0, 3, -10], [0, 0, 0]);
  addPanel(16, 0.7, '#d4af37', 6, [-10, 5.4, 0], [0, Math.PI / 2, 0]);
  addPanel(16, 0.7, '#d4af37', 6, [10, 5.4, 0], [0, -Math.PI / 2, 0]);
  // Cool window glow south + dark reflective floor bounce
  addPanel(20, 7, '#7fb2e5', 1.7, [0, 3.4, 10], [0, Math.PI, 0]);
  addPanel(20, 12, '#1a140d', 1.1, [0, -3, 0], [-Math.PI / 2, 0, 0]);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.06).texture;
  pmrem.dispose();
  env.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  return tex;
}

/** Twilight sky dome: navy zenith, blue horizon, gold city glow, faint stars. */
export function buildSkyDome(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform float uTime;
      float hash(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.17, 0.13));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      void main() {
        float h = clamp(vDir.y, -0.25, 1.0);
        vec3 zenith = vec3(0.012, 0.03, 0.075);
        vec3 horizon = vec3(0.075, 0.16, 0.30);
        vec3 col = mix(horizon, zenith, pow(max(h, 0.0), 0.55));
        // Warm city glow hugging the horizon, stronger toward the south
        float glow = pow(1.0 - abs(h), 7.0);
        float south = 0.55 + 0.45 * clamp(vDir.z, 0.0, 1.0);
        col += vec3(0.85, 0.55, 0.22) * glow * 0.34 * south;
        col += vec3(0.20, 0.42, 0.75) * pow(1.0 - abs(h), 3.0) * 0.12;
        // Sparse stars only high in the dome
        vec3 cell = floor(vDir * 160.0);
        float star = step(0.9985, hash(cell)) * smoothstep(0.25, 0.75, h);
        col += vec3(0.8, 0.88, 1.0) * star * (0.5 + 0.5 * sin(uTime * 0.7 + hash(cell + 4.0) * 40.0));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(95, 32, 18), mat);
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  return dome;
}

/** Fresnel-faded volumetric cone material (additive, depth-write off). */
export function makeVolumetricConeMaterial(color: string, opacity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vView;
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      void main() {
        // Bright at the fixture (uv.y = 1), dissolving toward the floor.
        float vertical = pow(clamp(vUv.y, 0.0, 1.0), 1.7);
        // Soft silhouette: fade where the cone surface turns edge-on.
        float fresnel = abs(dot(normalize(vNormal), normalize(vView)));
        float edge = smoothstep(0.0, 0.55, fresnel);
        float shimmer = 0.94 + 0.06 * sin(uTime * 0.6 + vUv.x * 25.0);
        float a = uOpacity * vertical * edge * shimmer;
        gl_FragColor = vec4(uColor, a);
      }`,
  });
}

export interface DustField {
  points: THREE.Points;
  update: (elapsed: number) => void;
  dispose: () => void;
}

/** Slow dust motes drifting in the light (one Points draw, adaptive count). */
export function buildDustField(count: number, glowTex: THREE.Texture): DustField {
  const positions = new Float32Array(count * 3);
  const base = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    // Deterministic scatter across trading floor + lounge/academy volume.
    const x = ((i * 613) % 3400) / 100 - 17;
    const y = 0.35 + ((i * 389) % 460) / 100;
    const z = ((i * 797) % 2300) / 100 - 11.5;
    base.set([x, y, z], i * 3);
    positions.set([x, y, z], i * 3);
    phase[i] = (i % 97) * 0.37;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    map: glowTex,
    color: '#ffe9bf',
    size: 0.055,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 6;
  return {
    points,
    update(elapsed: number) {
      const attr = geo.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < count; i++) {
        const o = i * 3;
        arr[o] = base[o] + Math.sin(elapsed * 0.11 + phase[i]) * 0.32;
        arr[o + 1] = base[o + 1] + Math.sin(elapsed * 0.07 + phase[i] * 1.7) * 0.2;
        arr[o + 2] = base[o + 2] + Math.cos(elapsed * 0.09 + phase[i]) * 0.32;
      }
      attr.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Instanced contact-AO discs under desks/furniture: grounds every object
 * even where the shadow map is low-res (phone) or absent (software GL).
 */
export function buildContactAo(
  spots: Array<{ x: number; z: number; w: number; d: number; rotY?: number }>,
  glowTex: THREE.Texture,
): THREE.InstancedMesh {
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: '#000000',
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  const dummy = new THREE.Object3D();
  spots.forEach((s, i) => {
    dummy.position.set(s.x, 0.008 + i * 0.00004, s.z);
    dummy.rotation.set(-Math.PI / 2, 0, s.rotY ?? 0);
    dummy.scale.set(s.w, s.d, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.renderOrder = 1;
  return mesh;
}

/** Cinematic grade shader: split-tone teal/gold, vignette, fine grain. */
export const CinematicGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uVignette: { value: 0.32 },
    uSaturation: { value: 1.09 },
    uGrain: { value: 0.012 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uSaturation;
    uniform float uGrain;
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      // Gentle S-curve contrast, blacks stay black
      col = col * col * (3.0 - 2.0 * col) * 0.22 + col * 0.78;
      // Split tone: teal shadows, warm gold highlights
      col += vec3(-0.012, 0.010, 0.022) * (1.0 - smoothstep(0.0, 0.45, luma));
      col += vec3(0.020, 0.010, -0.014) * smoothstep(0.55, 1.0, luma);
      // Vignette
      float d = distance(vUv, vec2(0.5, 0.46));
      col *= 1.0 - uVignette * smoothstep(0.42, 0.86, d);
      // Fine animated grain (subtle, never dirty)
      col += (hash(vUv * vec2(1920.0, 1080.0) + fract(uTime) * 7.0) - 0.5) * uGrain;
      gl_FragColor = vec4(col, tex.a);
    }`,
};
