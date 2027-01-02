import * as THREE from 'three';
import { HUB_CENTER, MAT, box, cyl, cylSegment, ringSlab, signPlane } from './common';
import {
  BALCONY2_LOUNGE_ANGLES, BALCONY_A0, BALCONY_A1, BALCONY_LOUNGE_ANGLES,
  BALCONY_R_IN, BALCONY_R_OUT, BALCONY_RAIL_R, BALCONY_Y,
  ESC_BOT_Y, ESC_HALF_W, ESC_R, ESC_RUN, ESC_TOP_Z, escalatorHeightAt,
  isInEscalatorLandingNoSpawn,
} from '../../shared/nexusAurelia';

// Due livelli curvi con balconate (retro, verso maxischermo), targhe
// leggibili, porte, divani/piante sui balconi e 2 scale mobili laterali
// simmetriche agganciate all'estremita' della balconata 1 (y=6.5) e al
// floor (y=0). Niente colonne bianche isolate: solette a sbalzo dalla
// parete curva. Parapetti continui con ritorni radiali + end cap alle
// estremita' (niente buchi). Scale mobili SALIBILI: corsia centrale libera
// (getWalkableHeight in shared/nexusAurelia, stessa geometria), collisori
// solo sulle balaustre laterali e sui piedi di supporto.
export interface ArchRefs {
  group: THREE.Group;
  colliders: Array<{ x: number; z: number; r: number; y?: number }>;
  counts: { balconies: number; escalators: number };
}

const BACK_A0 = BALCONY_A0, BACK_A1 = BALCONY_A1; // arco retro (sin<0 => -Z)
const BALC_R_IN = BALCONY_R_IN, BALC_R_OUT = BALCONY_R_OUT, RAIL_R = BALCONY_RAIL_R;
const BALC1_Y = BALCONY_Y;
// Centro scala mobile sul bordo di estremita' balconata: larghezza 2.6,
// span radiale 29.5..32.1, parapetto (r=26.9) resta continuo di fianco.

function balconyLevel(
  y: number,
  signs: Array<[string, number]>,
  mobile: boolean,
  escalatorEnds: boolean,
  centerGap: [number, number] | null = null,
  loungeAngles: readonly number[] = BALCONY_LOUNGE_ANGLES,
): { group: THREE.Group; colliders: ArchRefs['colliders'] } {
  const g = new THREE.Group();
  const colliders: ArchRefs['colliders'] = [];
  // Livello 2: apertura centrale davanti al maxischermo, come foto.
  // Restano due balconate laterali; la fascia non taglia piu' il display.
  const arcs: Array<[number, number]> = centerGap
    ? [[BACK_A0, centerGap[0]], [centerGap[1], BACK_A1]]
    : [[BACK_A0, BACK_A1]];
  for (const [arcA0, arcA1] of arcs) {
    const slab = ringSlab(MAT.white, BALC_R_IN, BALC_R_OUT, y, 0.55, arcA0, arcA1, mobile ? 40 : 60);
    g.add(slab);
    const woodTop = ringSlab(MAT.woodDark, 26.6, 35.4, y + 0.03, 0.05, arcA0, arcA1, mobile ? 40 : 60);
    g.add(woodTop);
    // Fascia bianca curva + profilo oro sotto.
    g.add(cylSegment(MAT.white, BALC_R_IN, 0.9, y - 0.45, arcA0, arcA1));
    const trim = cylSegment(MAT.gold, 26.52, 0.12, y - 0.92, arcA0, arcA1);
    g.add(trim);
    // Parapetto vetro + corrimano metallo, continui su ogni arco presente.
    const rail = cylSegment(MAT.glassRail, RAIL_R, 1.05, y + 0.55, arcA0, arcA1);
    g.add(rail);
    const hand = cylSegment(MAT.steel, RAIL_R, 0.09, y + 1.1, arcA0, arcA1);
    g.add(hand);
    // Chiusura perimetro: battipiede continuo sotto il vetro, profilo LED
    // ciano sul bordo interno della soletta, trim oro sul bordo esterno a
    // filo parete: niente buchi ne' tagli a raso gambe girando l'anello.
    g.add(cylSegment(MAT.darkMetal, RAIL_R, 0.2, y + 0.1, arcA0, arcA1));
    g.add(cylSegment(MAT.cyanGlow, BALC_R_IN + 0.04, 0.05, y + 0.03, arcA0, arcA1));
    g.add(cylSegment(MAT.gold, BALC_R_OUT - 0.06, 0.07, y + 0.035, arcA0, arcA1));
  }
  // Montanti parapetto regolari (statici: fusi dall'optimizer, 0 draw extra).
  const postGeo = new THREE.BoxGeometry(0.07, 1.1, 0.07);
  const postAngles: number[] = [];
  for (const [arcA0, arcA1] of arcs) {
    const count = Math.max(2, Math.round(33 * ((arcA1 - arcA0) / (BACK_A1 - BACK_A0))));
    for (let i = 0; i < count; i++) postAngles.push(arcA0 + (arcA1 - arcA0) * (i / (count - 1)));
  }
  const posts = new THREE.InstancedMesh(postGeo, MAT.darkMetal, postAngles.length);
  posts.name = 'balcony-rail-posts';
  {
    const d = new THREE.Object3D();
    postAngles.forEach((a, i) => {
      d.position.set(Math.cos(a) * RAIL_R, y + 0.55, Math.sin(a) * RAIL_R);
      d.rotation.set(0, -a, 0); d.updateMatrix(); posts.setMatrixAt(i, d.matrix);
    });
  }
  g.add(posts);
  // Chiusure di estremita': end cap soletta/fascia + ritorno radiale del
  // parapetto (vetro+corrimano) + montanti di chiusura. Al livello 1 resta
  // aperta solo la luce della scala mobile, riempita dal suo pianerottolo.
  const edges: Array<{ a: number; out: 1 | -1; escalatorEnd: boolean }> = [
    { a: BACK_A0, out: -1, escalatorEnd: escalatorEnds },
    ...(centerGap
      ? [
          { a: centerGap[0], out: 1 as const, escalatorEnd: false },
          { a: centerGap[1], out: -1 as const, escalatorEnd: false },
        ]
      : []),
    { a: BACK_A1, out: 1, escalatorEnd: escalatorEnds },
  ];
  for (const { a, out, escalatorEnd } of edges) {
    const tx = -Math.sin(a), tz = Math.cos(a); // tangente (a crescente)
    // Box radiale: lunghezza lungo x locale ruotata su direzione radiale,
    // spessore tangenziale, offset tangenziale dal piano di estremita'.
    const radialBox = (
      mat: THREE.Material, r0: number, r1: number,
      y0: number, y1: number, thick: number, offset: number,
    ) => {
      const rMid = (r0 + r1) / 2;
      const m = box(
        mat, r1 - r0, y1 - y0, thick,
        Math.cos(a) * rMid + tx * out * offset, (y0 + y1) / 2,
        Math.sin(a) * rMid + tz * out * offset, -a,
      );
      g.add(m);
      return m;
    };
    const escR0 = ESC_R - ESC_HALF_W - 0.02, escR1 = ESC_R + ESC_HALF_W - 0.02;
    // End cap soletta+fascia+trim (faccia interna a filo piano estremita').
    if (escalatorEnd) {
      radialBox(MAT.white, BALC_R_IN - 0.1, escR0, y - 0.98, y + 0.06, 0.18, 0.09);
      radialBox(MAT.white, escR1, BALC_R_OUT + 0.1, y - 0.98, y + 0.06, 0.18, 0.09);
      // Sotto il pianerottolo scala (piastra y-0.35..y): chiusura bassa.
      radialBox(MAT.white, escR0, escR1, y - 0.98, y - 0.3, 0.18, 0.09);
    } else {
      radialBox(MAT.white, BALC_R_IN - 0.1, BALC_R_OUT + 0.1, y - 0.98, y + 0.06, 0.18, 0.09);
    }
    // Ritorno parapetto lungo il bordo di estremita' (appena dentro l'arco).
    const returns: Array<[number, number]> = escalatorEnd
      ? [[RAIL_R - 0.05, escR0 + 0.04], [escR1 - 0.04, BALC_R_OUT - 0.05]]
      : [[RAIL_R - 0.05, BALC_R_OUT - 0.05]];
    for (const [r0, r1] of returns) {
      radialBox(MAT.glassRail, r0, r1, y + 0.02, y + 1.07, 0.08, -0.04);
      radialBox(MAT.steel, r0, r1, y + 1.07, y + 1.16, 0.14, -0.04);
    }
    // Montante chiusura parapetto ad arco + montante chiusura parete curva.
    radialBox(MAT.darkMetal, RAIL_R - 0.17, RAIL_R + 0.17, y, y + 1.16, 0.2, 0);
    radialBox(MAT.white, BALC_R_OUT - 0.17, BALC_R_OUT + 0.17, y, y + 5.2, 0.3, 0);
  }
  // Parete curva dietro il balcone con porte e vetrate uffici.
  const wall = cylSegment(new THREE.MeshStandardMaterial({ color: 0xf3ede0, roughness: 0.7, side: THREE.DoubleSide }), BALC_R_OUT, 5.2, y + 2.6, BACK_A0, BACK_A1);
  g.add(wall);
  for (let i = 0; i < 7; i++) {
    const a = BACK_A0 + 0.35 + i * ((BACK_A1 - BACK_A0 - 0.7) / 6);
    const px = Math.cos(a) * 35.2, pz = Math.sin(a) * 35.2;
    const ry = Math.atan2(-px, -pz);
    if (i % 2 === 0) {
      g.add(box(MAT.woodDark, 1.15, 2.5, 0.12, px, y + 1.25, pz, ry)); // porta legno
    } else {
      const win = box(MAT.glassRail, 2.6, 2.7, 0.1, px, y + 1.55, pz, ry); // vetrata ufficio
      g.add(win);
      g.add(box(MAT.darkMetal, 2.7, 0.1, 0.14, px, y + 2.92, pz, ry));
    }
  }
  // Targhe leggibili sulla fascia (testo nitido, non crop impastato).
  for (const [text, a] of signs) {
    const sign = signPlane(text, 5.4);
    sign.position.set(Math.cos(a) * 26.35, y - 0.45, Math.sin(a) * 26.35);
    sign.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
    g.add(sign);
  }
  // Isole lounge ordinate e tangenziali all'arco: tappeto scuro piatto,
  // divano verso il centro, tavolino basso, 2 poltrone laterali e pianta
  // di fianco vicino alla parete. Mai davanti allo sbarco: ogni arredo
  // viene generato solo fuori dalla no-spawn zone di 3 m (entrambe scale).
  // Materiali gia' presenti: statico fuso dall'optimizer, 0 draw extra.
  const makeSeat = (width: number) => {
    const seat = new THREE.Group();
    seat.add(box(MAT.sofa, width, 0.48, 0.95, 0, 0.34, 0));
    seat.add(box(MAT.sofa, width, 0.78, 0.26, 0, 0.74, -0.42));
    seat.add(box(MAT.sofa, 0.28, 0.62, 0.95, -width / 2, 0.55, 0));
    seat.add(box(MAT.sofa, 0.28, 0.62, 0.95, width / 2, 0.55, 0));
    seat.add(box(MAT.gold, width * 0.72, 0.08, 0.08, 0, 0.12, 0.48));
    return seat;
  };
  for (const a of loungeAngles) {
    const px = Math.cos(a) * 32, pz = Math.sin(a) * 32, ry = Math.atan2(-px, -pz);
    const island = new THREE.Group();
    island.name = 'balcony-lounge-island';
    island.position.set(px, y + 0.06, pz);
    island.rotation.y = ry;
    const c = Math.cos(ry), s = Math.sin(ry);
    const archPoint = (lx: number, lz: number) => ({
      x: px + lx * c + lz * s,
      z: pz - lx * s + lz * c,
    });
    const clear = (lx: number, lz: number) => {
      const p = archPoint(lx, lz);
      return !isInEscalatorLandingNoSpawn(p.x, p.z + HUB_CENTER.z);
    };
    const addCollider = (lx: number, lz: number, r: number) => {
      const p = archPoint(lx, lz);
      colliders.push({ x: p.x, z: p.z, r, y });
    };

    // Tappeto piatto scuro con bordo oro: tiene insieme l'isola.
    if (clear(0, 0.45)) {
      const rug = box(MAT.darkMetal, 5.1, 0.03, 3.0, 0, 0.02, 0.45);
      rug.castShadow = false;
      island.add(rug);
      island.add(box(MAT.gold, 5.16, 0.035, 0.07, 0, 0.025, 1.95));
      island.add(box(MAT.gold, 5.16, 0.035, 0.07, 0, 0.025, -1.05));
    }
    // Divano principale vicino alla parete, fronte verso globo/centro.
    if (clear(0, -0.78)) {
      const sofa = makeSeat(2.7);
      sofa.position.set(0, 0.03, -0.78);
      island.add(sofa);
      addCollider(0, -0.78, 1.45);
    }
    // Tavolino basso centrale.
    if (clear(0, 0.58)) {
      const table = new THREE.Group();
      table.add(box(MAT.woodDark, 1.55, 0.09, 0.78, 0, 0.42, 0));
      table.add(box(MAT.gold, 1.35, 0.04, 0.58, 0, 0.49, 0));
      for (const tx of [-0.62, 0.62]) {
        for (const tz of [-0.27, 0.27]) table.add(box(MAT.darkMetal, 0.07, 0.42, 0.07, tx, 0.21, tz));
      }
      table.position.set(0, 0.03, 0.58);
      island.add(table);
      addCollider(0, 0.58, 0.82);
    }
    // Poltrone ai lati, rivolte verso il tavolino.
    for (const side of [-1, 1] as const) {
      const lx = side * 2.08, lz = 0.58;
      if (!clear(lx, lz)) continue;
      const chair = makeSeat(1.05);
      chair.position.set(lx, 0.03, lz);
      chair.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      island.add(chair);
      addCollider(lx, lz, 0.72);
    }
    // Pianta laterale vicino alla parete, mai sul passaggio dello sbarco.
    if (clear(2.92, -1.0)) {
      const plant = new THREE.Group();
      plant.add(cyl(MAT.whiteMatte, 0.32, 0.55, 0, 0.28, 0, 12));
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), MAT.leaf);
      leaf.position.y = 1.05; leaf.scale.y = 1.25; leaf.castShadow = true; plant.add(leaf);
      plant.position.set(2.92, 0.03, -1.0);
      island.add(plant);
      addCollider(2.92, -1.0, 0.55);
    }
    if (island.children.length) g.add(island);
  }
  return { group: g, colliders };
}

// Scala mobile: UNICO Group per scala. Frame locale: origine sul piano di
// estremita' balconata 1 (r=ESC_R), +Z tangente discendente verso il floor,
// +Y su, X trasversale (radiale). Pianerottolo alto a filo y=6.5 con
// sovrapposizione dentro la soletta, pianerottolo basso con base y=0.
function escalator(side: 1 | -1, mobile: boolean): { group: THREE.Group; colliders: ArchRefs['colliders'] } {
  const g = new THREE.Group();
  g.name = side > 0 ? 'escalator-right' : 'escalator-left';
  const aEnd = side > 0 ? BACK_A1 : BACK_A0;
  const px = Math.cos(aEnd) * ESC_R, pz = Math.sin(aEnd) * ESC_R;
  g.position.set(px, 0, pz);
  g.rotation.y = side * 0.32; // +Z locale -> tangente uscente dall'arco

  const TOP_Y = BALC1_Y, BOT_Y = ESC_BOT_Y, RUN = ESC_RUN, Z_TOP = ESC_TOP_Z;
  const Z_BOT = Z_TOP + RUN; // 12.9
  const rise = TOP_Y - BOT_Y;
  const ang = Math.atan2(rise, RUN); // inclinazione rampa ~27.9 gradi
  const slopeLen = Math.hypot(RUN, rise);
  const midZ = (Z_TOP + Z_BOT) / 2, midY = (TOP_Y + BOT_Y) / 2;
  // Parte inclinata lungo la linea gradini: rotation.x=+ang abbassa
  // l'estremita' +Z (discendente). offsetY verticale dal centro linea.
  const inclined = (
    mat: THREE.Material, w: number, h: number, len: number,
    x: number, offsetY: number,
  ) => {
    const m = box(mat, w, h, len, x, midY + offsetY, midZ);
    m.rotation.x = ang;
    g.add(m);
    return m;
  };

  // Pianerottoli collegati: alto a filo soletta (top y=6.5, entra 1.2
  // dentro la balconata), basso base y=0 sul floor (top y=0.14).
  g.add(box(MAT.white, 2.6, 0.35, 2.3, 0, TOP_Y - 0.175, -0.05)); // z -1.2..1.1
  g.add(box(MAT.darkMetal, 1.9, 0.04, 0.5, 0, TOP_Y - 0.02, 0.85)); // pettine alto
  g.add(box(MAT.white, 2.6, BOT_Y, 2.2, 0, BOT_Y / 2, Z_BOT + 0.9)); // z 12.7..14.9
  g.add(box(MAT.darkMetal, 1.9, 0.04, 0.5, 0, BOT_Y - 0.02, Z_BOT + 0.1)); // pettine basso

  // Corpo rampa sotto i gradini: estremita' alta dentro il pianerottolo
  // alto, bassa sotto il floor/pianerottolo basso. Mai flottante.
  inclined(MAT.white, 2.6, 0.75, slopeLen + 0.6, 0, -0.68);
  // Fianchi pieni (deck laterali) + vetro + corrimano inclinati.
  for (const s of [-1, 1]) {
    inclined(MAT.white, 0.16, 1.1, slopeLen + 0.6, s * 1.22, -0.25);
    inclined(MAT.glassRail, 0.08, 0.95, slopeLen + 0.4, s * 1.25, 0.78);
    inclined(MAT.darkMetal, 0.16, 0.1, slopeLen + 0.7, s * 1.25, 1.3);
    // Balaustra orizzontale sopra i pianerottoli, sovrapposta agli
    // inclinati alle giunzioni + newel di chiusura alle estremita'.
    g.add(box(MAT.glassRail, 0.08, 1.25, 2.5, s * 1.25, TOP_Y + 0.625, 0.05)); // z -1.2..1.3
    g.add(box(MAT.darkMetal, 0.16, 0.1, 2.5, s * 1.25, TOP_Y + 1.3, 0.05));
    g.add(box(MAT.darkMetal, 0.2, 1.3, 0.2, s * 1.25, TOP_Y + 0.65, -1.1)); // newel alto
    g.add(box(MAT.glassRail, 0.08, 1.25, 2.4, s * 1.25, BOT_Y + 0.625, Z_BOT + 0.9)); // z 12.6..15.0
    g.add(box(MAT.darkMetal, 0.16, 0.1, 2.4, s * 1.25, BOT_Y + 1.3, Z_BOT + 0.9));
    g.add(box(MAT.darkMetal, 0.2, 1.3, 0.2, s * 1.25, BOT_Y + 0.65, Z_BOT + 1.9)); // newel basso
  }

  // Gradini: pedate orizzontali sulla linea rampa, altezza dy+0.22 cosi'
  // ogni gradino si sovrappone al successivo e affonda nel corpo rampa:
  // niente gradini flottanti, alzate chiuse.
  const steps = mobile ? 16 : 24;
  const dz = RUN / steps, dy = rise / steps;
  const stepH = dy + 0.22;
  const stepMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.9, stepH, dz + 0.08), MAT.darkMetal, steps,
  );
  stepMesh.name = 'escalator-steps';
  const dummy = new THREE.Object3D();
  for (let i = 0; i < steps; i++) {
    const topY = TOP_Y - (i + 0.5) * dy;
    dummy.position.set(0, topY - stepH / 2, Z_TOP + (i + 0.5) * dz);
    dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); stepMesh.setMatrixAt(i, dummy.matrix);
  }
  stepMesh.castShadow = true; stepMesh.receiveShadow = true;
  g.add(stepMesh);

  // Supporto intermedio snello sotto il corpo rampa, piedi sul floor.
  for (const s of [-1, 1]) {
    g.add(box(MAT.darkMetal, 0.18, 1.45, 0.18, s * 1.05, 0.725, 8.6));
    g.add(box(MAT.darkMetal, 0.5, 0.08, 0.5, s * 1.05, 0.04, 8.6));
  }
  g.add(box(MAT.darkMetal, 2.28, 0.14, 0.14, 0, 0.5, 8.6));

  // Corsia centrale LIBERA (salibile): collisori solo sulle balaustre
  // laterali (lx=+-1.45, quota = superficie rampa) e sui piedi supporto.
  // Coordinate locali architettura (buildArchitecture aggiunge HUB_CENTER.z).
  const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y);
  const toLocal = (lx: number, lz: number) => ({
    x: px + lx * c + lz * s,
    z: pz - lx * s + lz * c,
  });
  const colliders: ArchRefs['colliders'] = [];
  for (const lz of [-0.6, 1.2, 3, 4.8, 6.6, 8.4, 10.2, 12, 13.8, 14.8]) {
    for (const lx of [-1.48, 1.48]) {
      colliders.push({ ...toLocal(lx, lz), r: 0.42, y: escalatorHeightAt(lz) });
    }
  }
  for (const lx of [-1.05, 1.05]) colliders.push({ ...toLocal(lx, 8.6), r: 0.3, y: 0 });
  return { group: g, colliders };
}

// Debug opzionale (default OFF): bounding box magenta di scale mobili e
// balconate. Attivo solo con ?debug-bbox=1, oppure chiamata esplicita.
export function addArchitectureDebugBoundingBoxes(root: THREE.Group): THREE.Group {
  const dbg = new THREE.Group();
  dbg.name = 'debug-bounding-boxes';
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const targets: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (/^(escalator-(left|right)|balcony-level-\d+)$/.test(o.name)) targets.push(o);
  });
  for (const t of targets) {
    const box3 = new THREE.Box3().setFromObject(t).applyMatrix4(inv);
    const helper = new THREE.Box3Helper(box3, 0xff00ff);
    helper.name = `debug-bbox-${t.name}`;
    dbg.add(helper);
  }
  root.add(dbg);
  return dbg;
}

function debugBboxEnabled(): boolean {
  return typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('debug-bbox') === '1';
}

export function buildArchitecture(mobile: boolean): ArchRefs {
  const g = new THREE.Group(); g.name = 'architecture-and-escalators';
  g.position.set(HUB_CENTER.x, 0, HUB_CENTER.z);
  const l1 = balconyLevel(BALC1_Y, [['MANAGEMENT SUITES', -2.35], ['CAFETERIA / CO-WORKING', -0.8]], mobile, true);
  l1.group.name = 'balcony-level-1';
  const l2 = balconyLevel(
    12,
    [['RESEARCH & TECH ACADEMY', -2.35], ['VECTOR CENTER', -0.8]],
    mobile,
    false,
    [-2.12, -1.02],
    BALCONY2_LOUNGE_ANGLES,
  );
  l2.group.name = 'balcony-level-2';
  g.add(l1.group); g.add(l2.group);
  // Portale centrale sotto maxischermo: porte vetro verso mare.
  const portal = new THREE.Group();
  portal.add(box(MAT.white, 11, 0.8, 0.6, 0, 5.6, -34.6));
  for (const s of [-1, 1]) portal.add(box(MAT.white, 0.8, 5.6, 0.6, s * 5.2, 2.8, -34.6));
  for (let i = -1; i <= 1; i++) {
    const door = box(MAT.glassRail, 3.1, 5.2, 0.12, i * 3.35, 2.6, -34.6);
    portal.add(door);
    portal.add(box(MAT.darkMetal, 0.09, 1.1, 0.09, i * 3.35 + 0.5, 2.4, -34.45));
  }
  g.add(portal);
  // Collider: portale + balaustre scale mobili + arredi balconata 1.
  // Corsia scale e sbarco liberi: il padrone sale fino alla balconata.
  const colliders: ArchRefs['colliders'] = [{ x: 0, z: HUB_CENTER.z - 34.6, r: 5.6 }];
  for (const c of l1.colliders) colliders.push({ x: c.x, z: c.z + HUB_CENTER.z, r: c.r, y: c.y });
  for (const side of [-1, 1] as const) {
    const esc = escalator(side, mobile);
    g.add(esc.group);
    for (const c of esc.colliders) colliders.push({ x: c.x, z: c.z + HUB_CENTER.z, r: c.r, y: c.y });
  }
  if (debugBboxEnabled()) addArchitectureDebugBoundingBoxes(g);
  return { group: g, colliders, counts: { balconies: 2, escalators: 2 } };
}
