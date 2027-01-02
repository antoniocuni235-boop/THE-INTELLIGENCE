import * as THREE from 'three';
import { HUB_CENTER, MAT, canvasTex } from './common';

// Cupola vetrata a costole + sfondo leggero cielo/orizzonte/mare/sabbia:
// niente foto ripetuta (cupola/insegna finte nella texture), solo gradienti
// procedurali su 3 mesh (fondale, suolo radiale, velo d'orizzonte) = 3 draw.
// Una sola luce dinamica resta in Office3DScene.
export function buildDomeAndOcean(mobile: boolean): THREE.Group {
  const g = new THREE.Group(); g.name = 'dome-and-ocean';
  const { x: cx, z: cz } = HUB_CENTER;

  // Fondale: cilindro BackSide, gradiente verticale cielo -> bagliore
  // all'orizzonte (y mondo ~3) -> mare lontano. Altezza 72 centrata a 22:
  // orizzonte a (58-3)/72 = 0.764 della texture dall'alto.
  const skyTex = canvasTex(1024, 512, (x) => {
    const grad = x.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#6fb4e2');      // zenit
    grad.addColorStop(0.34, '#a5d7f1');
    grad.addColorStop(0.58, '#d8eff7');
    grad.addColorStop(0.72, '#eef7f1');   // aria chiara prima dell'orizzonte
    grad.addColorStop(0.764, '#f7f3e2');  // bagliore orizzonte
    grad.addColorStop(0.782, '#8fc3cd');  // mare lontano, velato
    grad.addColorStop(0.84, '#4393b6');
    grad.addColorStop(1, '#24719e');      // mare profondo in basso
    x.fillStyle = grad; x.fillRect(0, 0, 1024, 512);
    // Bagliore sole morbido (disegnato anche fuori bordo: cucitura invisibile).
    for (const sx of [-286, 738, 1762]) {
      const sun = x.createRadialGradient(sx, 150, 8, sx, 150, 190);
      sun.addColorStop(0, 'rgba(255,248,220,0.55)');
      sun.addColorStop(0.35, 'rgba(255,244,205,0.18)');
      sun.addColorStop(1, 'rgba(255,244,205,0)');
      x.fillStyle = sun; x.fillRect(sx - 190, 0, 380, 512);
    }
    // Nuvole velate, ellissi molto trasparenti (wrap-safe con copie +-1024).
    x.fillStyle = 'rgba(255,255,255,0.16)';
    for (let i = 0; i < 26; i++) {
      const px = (i * 173) % 1024, py = 34 + ((i * 67) % 210), w = 42 + (i % 5) * 22;
      for (const ox of [-1024, 0, 1024]) {
        x.beginPath(); x.ellipse(px + ox, py, w, 9 + (i % 3) * 5, 0, 0, 7); x.fill();
      }
    }
    // Scintille orizzontali sul mare sotto l'orizzonte: profondita' leggera.
    for (let i = 0; i < 150; i++) {
      const py = 402 + ((i * 37) % 104), px = (i * 211) % 1024, w = 6 + (i % 6) * 6;
      x.fillStyle = `rgba(235,250,255,${0.05 + (i % 4) * 0.035})`;
      for (const ox of [-1024, 0, 1024]) x.fillRect(px + ox, py, w, 1.6);
    }
  });
  skyTex.wrapS = THREE.RepeatWrapping;
  const pano = new THREE.Mesh(
    new THREE.CylinderGeometry(78, 78, 72, mobile ? 32 : 48, 1, true),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, toneMapped: false }),
  );
  pano.position.set(cx, 22, cz); g.add(pano);

  // Velo atmosferico all'orizzonte: fascia trasparente con alpha a picco
  // sulla linea del mare, sfuma sopra e sotto (profondita', niente bordo duro).
  const hazeTex = canvasTex(64, 128, (x) => {
    const grad = x.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, 'rgba(240,248,248,0)');
    grad.addColorStop(0.62, 'rgba(240,248,248,0.10)');
    grad.addColorStop(0.8, 'rgba(248,248,238,0.34)'); // picco a y mondo 3
    grad.addColorStop(0.92, 'rgba(230,244,246,0.12)');
    grad.addColorStop(1, 'rgba(230,244,246,0)');
    x.fillStyle = grad; x.fillRect(0, 0, 64, 128);
  });
  const haze = new THREE.Mesh(
    new THREE.CylinderGeometry(77.4, 77.4, 10, mobile ? 32 : 48, 1, true),
    new THREE.MeshBasicMaterial({ map: hazeTex, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, toneMapped: false }),
  );
  haze.position.set(cx, 6, cz); haze.renderOrder = 1; g.add(haze);

  // Suolo fuori dalla cupola: gradiente radiale sabbia asciutta -> sabbia
  // bagnata -> schiuma -> bassofondo turchese -> mare profondo al bordo,
  // dove si salda col mare del fondale. 1 texture, 1 draw.
  const groundTex = canvasTex(512, 512, (x) => {
    const grad = x.createRadialGradient(256, 256, 0, 256, 256, 256);
    grad.addColorStop(0, '#e9d6a8');    // sabbia sotto la struttura (coperta)
    grad.addColorStop(0.5, '#eedaab');  // sabbia asciutta fuori dalla cupola
    grad.addColorStop(0.6, '#e2cb96');
    grad.addColorStop(0.66, '#d3ba84'); // sabbia bagnata
    grad.addColorStop(0.685, '#f6f0dd');// linea di schiuma
    grad.addColorStop(0.72, '#8fd0c9'); // bassofondo turchese
    grad.addColorStop(0.86, '#479cbb');
    grad.addColorStop(1, '#24719e');    // mare profondo = fondo del fondale
    x.fillStyle = grad; x.fillRect(0, 0, 512, 512);
    // Grana sabbia leggera solo nell'anello spiaggia.
    for (let i = 0; i < 900; i++) {
      const a = i * 2.39996, r = 128 + ((i * 53) % 44); // raggio 0.50-0.67
      x.fillStyle = i % 3 ? 'rgba(160,128,78,0.16)' : 'rgba(255,250,230,0.20)';
      x.fillRect(256 + Math.cos(a) * r, 256 + Math.sin(a) * r, 1.6, 1.6);
    }
    // Archi di schiuma morbidi nel bassofondo.
    x.strokeStyle = 'rgba(255,255,250,0.28)'; x.lineWidth = 2;
    for (const r of [178, 196, 218]) { x.beginPath(); x.arc(256, 256, r, 0, 7); x.stroke(); }
  });
  const sand = new THREE.Mesh(new THREE.CircleGeometry(78, mobile ? 40 : 56),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 }));
  sand.rotation.x = -Math.PI / 2; sand.position.set(cx, -0.32, cz);
  sand.receiveShadow = true; g.add(sand);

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
  // Anello di base: le costole arrivano gia' a terra (y=0, r=R) con
  // tangente verticale, quindi NIENTE montanti verticali separati: erano
  // duplicati dritti che divergevano dalla costola curva (a y=7 la costola
  // e' a r=38.6, il montante restava a r=40) creando sagome nere a V/Y.
  const base = new THREE.Mesh(new THREE.TorusGeometry(R, 0.3, 8, 72), MAT.white);
  base.rotation.x = Math.PI / 2; base.position.set(cx, 0.3, cz); g.add(base);
  return g;
}
