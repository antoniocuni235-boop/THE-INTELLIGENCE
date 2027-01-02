import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Three.js puro, 3 trucchi anti-lag telefono:
// 1) InstancedMesh per le parti dinamiche ripetute (30 agenti articolati:
//    stessa geometria+materiale = 1 draw call per tipo, matrici aggiornate
//    ogni frame dai rig veri, animazioni intatte).
// 2) mergeGeometries per tutto lo statico (scrivanie, sedie, costole,
//    parapetti, gradini, architettura): 1 draw call per materiale.
// 3) Schermi CanvasTexture: quelli con materiale condiviso (monitor
//    mercato stesso simbolo, tastiere, insegne) fusi per materiale;
//    texture uniche vere (codice live agente, maxischermo) restano
//    1 draw ciascuna, aggiornate throttled, mai ogni frame tutte.
// Target: da ~1607 draw a <300 su mobile.
export interface DrawOptimizer {
  update: () => void;
  stats: { staticMerged: number; staticDraws: number; dynamicInstanced: number; dynamicDraws: number; skipped: number };
}

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

function geometryKey(geo: THREE.BufferGeometry): string {
  if (!geo.boundingBox) geo.computeBoundingBox();
  const s = new THREE.Vector3();
  geo.boundingBox!.getSize(s);
  const attrs = Object.keys(geo.attributes).sort().join(',');
  return `${geo.type}|${attrs}|${s.x.toFixed(3)},${s.y.toFixed(3)},${s.z.toFixed(3)}|${geo.attributes.position.count}`;
}

function chainVisible(o: THREE.Object3D, root: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = o;
  while (cur && cur !== root) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

export function optimizeDrawCalls(root: THREE.Group): DrawOptimizer {
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const staticByMat = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; cast: boolean }>();
  const dynamicByType = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material; meshes: THREE.Mesh[] }>();
  let skipped = 0;
  let staticMerged = 0;
  let dynamicInstanced = 0;

  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh) meshes.push(m);
  });

  for (const mesh of meshes) {
    const mat = mesh.material as THREE.Material;
    // Salta: proxy invisibili click, multi-materiale, materiali shader acqua.
    const basic = mat as THREE.MeshBasicMaterial;
    if (Array.isArray(mesh.material) || mat.visible === false || (mat as THREE.ShaderMaterial).isShaderMaterial) {
      skipped++;
      continue;
    }
    let anc: THREE.Object3D | null = mesh;
    let dynamic = false;
    while (anc && anc !== root) {
      if (anc.userData?.dynamic) { dynamic = true; break; }
      anc = anc.parent;
    }
    if (dynamic || (basic.isMeshBasicMaterial && !basic.map)) { // basic senza texture: ventole/stato/glow istanziati
      const key = `${geometryKey(mesh.geometry)}|${mat.uuid}`;
      let bucket = dynamicByType.get(key);
      if (!bucket) { bucket = { geo: mesh.geometry, mat, meshes: [] }; dynamicByType.set(key, bucket); }
      bucket.meshes.push(mesh);
      dynamicInstanced++;
    } else {
      let bucket = staticByMat.get(mat.uuid);
      if (!bucket) { bucket = { mat, geos: [], cast: false }; staticByMat.set(mat.uuid, bucket); }
      let geo = mesh.geometry.clone();
      if (geo.index) geo = geo.toNonIndexed();
      // Attributi uniformi per merge: position/normal/uv soltanto.
      for (const name of Object.keys(geo.attributes)) {
        if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name);
      }
      if (!geo.attributes.uv) {
        const n = geo.attributes.position.count;
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      }
      const mtx = new THREE.Matrix4().multiplyMatrices(rootInv, mesh.matrixWorld);
      geo.applyMatrix4(mtx);
      bucket.geos.push(geo);
      if (mesh.castShadow) bucket.cast = true;
      staticMerged++;
      mesh.layers.set(31); // fuori camera, niente draw
      mesh.userData.mergedStatic = true;
    }
  }

  let staticDraws = 0;
  for (const { mat, geos, cast } of staticByMat.values()) {
    if (!geos.length) continue;
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (!merged) { skipped += geos.length; continue; }
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = 'merged-static';
    mesh.castShadow = cast && !mat.transparent;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    root.add(mesh);
    staticDraws++;
  }

  const instanced: Array<{ inst: THREE.InstancedMesh; meshes: THREE.Mesh[] }> = [];
  for (const { geo, mat, meshes: list } of dynamicByType.values()) {
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    inst.name = 'instanced-dynamic';
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    inst.frustumCulled = false;
    inst.castShadow = false; // ombre agenti: le scrivanie fuse le danno già
    inst.receiveShadow = false;
    root.add(inst);
    for (const m of list) m.layers.set(31); // rig anima, istanza disegna
    instanced.push({ inst, meshes: list });
  }

  const tmp = new THREE.Matrix4();
  const update = () => {
    root.updateMatrixWorld(true);
    for (const { inst, meshes: list } of instanced) {
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        // LOD dita/faccia: se il rig nasconde la parte, istanza a scala 0.
        // (mesh.visible è false per costruzione: controllo gli antenati.)
        let vis = m.visible;
        let cur: THREE.Object3D | null = m.parent;
        while (cur && cur !== root) {
          if (!cur.visible) { vis = false; break; }
          cur = cur.parent;
        }
        if (vis) {
          tmp.multiplyMatrices(rootInv, m.matrixWorld);
          inst.setMatrixAt(i, tmp);
        } else {
          inst.setMatrixAt(i, ZERO);
        }
      }
      inst.instanceMatrix.needsUpdate = true;
    }
  };
  update();

  return {
    update,
    stats: { staticMerged, staticDraws, dynamicInstanced, dynamicDraws: instanced.length, skipped },
  };
}
