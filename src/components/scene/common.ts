import * as THREE from 'three';

// Nexus Aurelia "Global Trading Hub" — moduli scena dalla foto padrone
// 2027-01-02. Centro scena: globo (0,-2). Retro/maxischermo verso -Z,
// cascate in primo piano verso +Z (camera "Vista panoramica Hub").
export const HUB_CENTER = { x: 0, z: -2 };

export const MAT = {
  white: new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 0.5, metalness: 0.04 }),
  whiteMatte: new THREE.MeshStandardMaterial({ color: 0xede6d8, roughness: 0.78 }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x6e4525, roughness: 0.62 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xc9a45c, roughness: 0.28, metalness: 0.82, envMapIntensity: 1.1 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x8fa3b0, roughness: 0.3, metalness: 0.85, envMapIntensity: 1.1 }),
  darkMetal: new THREE.MeshStandardMaterial({ color: 0x2b3a46, roughness: 0.38, metalness: 0.7 }),
  glass: new THREE.MeshStandardMaterial({
    color: 0xcfeef8, transparent: true, opacity: 0.09, roughness: 0.04, metalness: 0.1,
    envMapIntensity: 1.7, side: THREE.DoubleSide, depthWrite: false,
  }),
  glassRail: new THREE.MeshStandardMaterial({
    color: 0xd6f2fa, transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.1,
    envMapIntensity: 1.5, side: THREE.DoubleSide, depthWrite: false,
  }),
  cyanGlow: new THREE.MeshBasicMaterial({ color: 0x63dcff, transparent: true, opacity: 0.85 }),
  rock: new THREE.MeshStandardMaterial({ color: 0x8d867c, roughness: 0.95, flatShading: true }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x2e7d46, roughness: 0.9 }),
  sofa: new THREE.MeshStandardMaterial({ color: 0xe3dac9, roughness: 0.88 }),
};

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
export function box(mat: THREE.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0) {
  const m = new THREE.Mesh(boxGeo, mat);
  m.scale.set(w, h, d); m.position.set(x, y, z); m.rotation.y = ry;
  m.castShadow = Math.max(w, h, d) >= 0.4; m.receiveShadow = true;
  return m;
}
export function cyl(mat: THREE.Material, r: number, h: number, x = 0, y = 0, z = 0, seg = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat);
  m.position.set(x, y, z); m.castShadow = h >= 0.4; m.receiveShadow = true;
  return m;
}

export function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
  return t;
}

// Texture da /public/textures (ritagli foto). Se manca il file, fallback
// procedurale: il build/scena non si rompe mai.
export function loadTex(url: string, fallback: () => THREE.Texture): THREE.Texture {
  const tex = fallback();
  new THREE.TextureLoader().load(url, (loaded) => {
    tex.image = loaded.image; tex.needsUpdate = true;
  }, undefined, () => { /* resta il fallback procedurale */ });
  return tex;
}

export function signPlane(text: string, w: number, h = 0.62) {
  const tex = canvasTex(1024, 128, (x) => {
    x.fillStyle = '#141a22'; x.fillRect(0, 0, 1024, 128);
    x.strokeStyle = '#c9a45c'; x.lineWidth = 6; x.strokeRect(8, 8, 1008, 112);
    x.fillStyle = '#f3e9cf'; x.font = 'bold 54px Georgia,serif'; x.textAlign = 'center';
    x.fillText(text, 512, 84);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
}

// Lastra anulare (balconata) tra rIn e rOut, angoli a0..a1 (x=cos*r, z=sin*r).
export function ringSlab(mat: THREE.Material, rIn: number, rOut: number, y: number, thick: number, a0: number, a1: number, seg = 56) {
  const pos: number[] = []; const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const a = a0 + (a1 - a0) * (i / seg); const c = Math.cos(a), s = Math.sin(a);
    pos.push(c * rIn, y, s * rIn, c * rOut, y, s * rOut, c * rIn, y - thick, s * rIn, c * rOut, y - thick, s * rOut);
    if (i < seg) {
      const b = i * 4;
      idx.push(b, b + 4, b + 1, b + 1, b + 4, b + 5);          // sopra
      idx.push(b + 2, b + 3, b + 6, b + 3, b + 7, b + 6);      // sotto
      idx.push(b, b + 2, b + 4, b + 2, b + 6, b + 4);          // bordo interno
      idx.push(b + 1, b + 5, b + 3, b + 3, b + 5, b + 7);      // bordo esterno
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// Segmento cilindrico aperto (fascia balconata, parapetto vetro, parete curva).
// theta THREE: x = r*sin(theta), z = r*cos(theta). Convertiamo da angolo a
// (x=cos*r, z=sin*r): theta = PI/2 - a.
export function cylSegment(mat: THREE.Material, r: number, h: number, y: number, a0: number, a1: number, seg = 56) {
  const thetaStart = Math.PI / 2 - a1;
  const geo = new THREE.CylinderGeometry(r, r, h, seg, 1, true, thetaStart, a1 - a0);
  const m = new THREE.Mesh(geo, mat);
  m.position.y = y; m.receiveShadow = true;
  return m;
}
