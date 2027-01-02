import * as THREE from 'three';
import { HUB_CENTER, MAT, canvasTex, loadTex } from './common';

// Cupola vetrata a costole + panorama mare/palme/cielo fuori (texture foto,
// niente oceano 3D pesante). Una sola luce dinamica resta in Office3DScene.
export function buildDomeAndOcean(mobile: boolean): THREE.Group {
  const g = new THREE.Group(); g.name = 'dome-and-ocean';
  const { x: cx, z: cz } = HUB_CENTER;

  // Panorama esterno: cilindro BackSide con ritaglio mare/palme della foto.
  const panoTex = loadTex('/textures/ocean_sky_panorama.jpg', () => canvasTex(512, 192, (x) => {
    const grad = x.createLinearGradient(0, 0, 0, 192);
    grad.addColorStop(0, '#bfe6f7'); grad.addColorStop(0.45, '#7ec8e8');
    grad.addColorStop(0.55, '#1b7fae'); grad.addColorStop(0.8, '#2a9ec4'); grad.addColorStop(1, '#e8d9b0');
    x.fillStyle = grad; x.fillRect(0, 0, 512, 192);
  }));
  panoTex.wrapS = THREE.RepeatWrapping; panoTex.repeat.set(3, 1);
  const pano = new THREE.Mesh(
    new THREE.CylinderGeometry(78, 78, 62, mobile ? 32 : 48, 1, true),
    new THREE.MeshBasicMaterial({ map: panoTex, side: THREE.BackSide, fog: false }),
  );
  pano.position.set(cx, 20, cz); g.add(pano);
  // Spiaggia/sabbia fuori dalla vetrata.
  const sand = new THREE.Mesh(new THREE.CircleGeometry(78, 40),
    new THREE.MeshStandardMaterial({ color: 0xe6d3a3, roughness: 1 }));
  sand.rotation.x = -Math.PI / 2; sand.position.set(cx, -0.32, cz); g.add(sand);

  // Guscio cupola: semisfera schiacciata, vetro leggero senza rifrazioni.
  const R = 40, domeH = 27;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(R, mobile ? 36 : 52, mobile ? 16 : 22, 0, Math.PI * 2, 0, Math.PI / 2),
    MAT.glass,
  );
  dome.scale.y = domeH / R; dome.position.set(cx, 0, cz); g.add(dome);

  // Costole meridiane scure (tubi lungo arco ellittico), istanziate per rotazione.
  const ribPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 20; i++) {
    const t = (i / 20) * (Math.PI / 2);
    ribPts.push(new THREE.Vector3(Math.cos(t) * R, Math.sin(t) * domeH, 0));
  }
  const ribGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ribPts), 24, 0.16, 6);
  const ribCount = mobile ? 16 : 24;
  const ribs = new THREE.InstancedMesh(ribGeo, MAT.darkMetal, ribCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < ribCount; i++) {
    dummy.position.set(cx, 0, cz); dummy.rotation.set(0, (i / ribCount) * Math.PI * 2, 0);
    dummy.updateMatrix(); ribs.setMatrixAt(i, dummy.matrix);
  }
  g.add(ribs);
  // Anelli orizzontali della cupola.
  for (const t of [0.32, 0.58, 0.82]) {
    const r = Math.cos(t * Math.PI / 2) * R, y = Math.sin(t * Math.PI / 2) * domeH;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.13, 6, mobile ? 48 : 72), MAT.darkMetal);
    ring.rotation.x = Math.PI / 2; ring.position.set(cx, y, cz); g.add(ring);
  }
  // Anello di base + montanti verticali vetrata.
  const base = new THREE.Mesh(new THREE.TorusGeometry(R, 0.3, 8, 72), MAT.white);
  base.rotation.x = Math.PI / 2; base.position.set(cx, 0.3, cz); g.add(base);
  const postGeo = new THREE.CylinderGeometry(0.14, 0.14, 7, 8);
  const posts = new THREE.InstancedMesh(postGeo, MAT.darkMetal, ribCount);
  for (let i = 0; i < ribCount; i++) {
    const a = (i / ribCount) * Math.PI * 2;
    dummy.position.set(cx + Math.cos(a) * R, 3.5, cz + Math.sin(a) * R);
    dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); posts.setMatrixAt(i, dummy.matrix);
  }
  g.add(posts);
  return g;
}
