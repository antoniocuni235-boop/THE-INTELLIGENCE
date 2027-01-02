import * as THREE from 'three';
import { HUB_CENTER, MAT, canvasTex, cyl, loadTex } from './common';

// Pavimento legno scuro (texture foto, mirrored-repeat = niente cuciture) +
// pedana centrale a gradini + 2 anelli oro/ciano luminosi senza z-fighting.
export function buildFloorAndRings(mobile: boolean): THREE.Group {
  const g = new THREE.Group(); g.name = 'floor-and-rings';
  const { x: cx, z: cz } = HUB_CENTER;

  const woodTex = loadTex('/textures/floor_wood_albedo.jpg', () => canvasTex(256, 256, (x) => {
    x.fillStyle = '#7a4e28'; x.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 6; r++) { x.fillStyle = r % 2 ? '#835631' : '#71471f'; x.fillRect(0, r * 43, 256, 41); }
  }));
  woodTex.wrapS = woodTex.wrapT = THREE.MirroredRepeatWrapping;
  woodTex.repeat.set(mobile ? 7 : 9, mobile ? 7 : 9);
  const roughTex = loadTex('/textures/floor_wood_roughness.jpg', () => canvasTex(64, 64, (x) => {
    x.fillStyle = '#9a9a9a'; x.fillRect(0, 0, 64, 64);
  }));
  roughTex.wrapS = roughTex.wrapT = THREE.MirroredRepeatWrapping;
  roughTex.repeat.copy(woodTex.repeat);
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(40, mobile ? 48 : 72),
    new THREE.MeshStandardMaterial({ map: woodTex, roughnessMap: roughTex, roughness: 0.62, metalness: 0.03, envMapIntensity: 0.4 }),
  );
  floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0.01, cz);
  floor.receiveShadow = true; g.add(floor);

  // Anelli a pavimento: fascia ciano emissiva + bordo oro, quote separate.
  const ringAt = (r: number, y: number) => {
    const cyan = new THREE.Mesh(new THREE.RingGeometry(r - 0.42, r + 0.42, mobile ? 64 : 96), MAT.cyanGlow);
    cyan.rotation.x = -Math.PI / 2; cyan.position.set(cx, y, cz); g.add(cyan);
    for (const rr of [r - 0.58, r + 0.58]) {
      const gold = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.07, 6, mobile ? 64 : 96), MAT.gold);
      gold.rotation.x = Math.PI / 2; gold.position.set(cx, y, cz); g.add(gold);
    }
  };
  ringAt(9.5, 0.17);   // anello interno intorno al globo
  ringAt(29.5, 0.16);  // anello esterno grande (foto)

  // Pedana centrale a gradini sotto il globo.
  g.add(cyl(MAT.woodDark, 5.6, 0.22, cx, 0.11, cz, 48));
  g.add(cyl(MAT.whiteMatte, 4.4, 0.34, cx, 0.17, cz, 48));
  const trim = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.06, 6, 64), MAT.cyanGlow);
  trim.rotation.x = Math.PI / 2; trim.position.set(cx, 0.36, cz); g.add(trim);
  return g;
}
