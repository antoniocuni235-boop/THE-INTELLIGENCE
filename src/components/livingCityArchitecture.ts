import * as THREE from 'three';

/**
 * Outer campus expansion for CENTRAMIND Living Intelligence City.
 *
 * The existing operational trading floor stays intact at the centre: its
 * desks, agent rigs, live monitor textures, database bindings and navigation
 * coordinates are deliberately not moved. This module adds the much larger
 * oceanfront campus around it, so existing backend-linked work remains valid.
 */
export interface LivingCityCampusOptions {
  mobile: boolean;
}

export function buildLivingCityCampus({ mobile }: LivingCityCampusOptions): THREE.Group {
  const campus = new THREE.Group();
  campus.name = 'CENTRAMIND_LIVING_CITY_CAMPUS';

  const marble = new THREE.MeshPhysicalMaterial({
    color: '#e7e9ec', roughness: 0.28, metalness: 0.12,
    clearcoat: 0.8, clearcoatRoughness: 0.18,
  });
  const darkStone = new THREE.MeshPhysicalMaterial({
    color: '#101722', roughness: 0.3, metalness: 0.38,
    clearcoat: 0.7, clearcoatRoughness: 0.2,
  });
  const gold = new THREE.MeshStandardMaterial({
    color: '#c9a23b', metalness: 0.88, roughness: 0.24,
    emissive: '#6f4b0d', emissiveIntensity: 0.28,
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#a9d8ee', roughness: 0.08, metalness: 0.05,
    transparent: true, opacity: 0.2, transmission: 0.35,
    thickness: 0.18, clearcoat: 1, side: THREE.DoubleSide,
    depthWrite: false,
  });
  const water = new THREE.MeshPhysicalMaterial({
    color: '#1b7194', roughness: 0.12, metalness: 0.2,
    transparent: true, opacity: 0.72, transmission: 0.42,
    clearcoat: 1, clearcoatRoughness: 0.04,
  });
  const foliage = new THREE.MeshStandardMaterial({ color: '#1e6048', roughness: 0.88 });
  const trunk = new THREE.MeshStandardMaterial({ color: '#75563c', roughness: 0.92 });
  const led = new THREE.MeshBasicMaterial({ color: '#f5d477' });

  const addBox = (
    width: number, height: number, depth: number,
    x: number, y: number, z: number,
    material: THREE.Material,
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    campus.add(mesh);
    return mesh;
  };

  const addPillar = (x: number, z: number, height: number, radius = 0.42) => {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.08, height, 16), marble);
    pillar.position.set(x, height / 2 - 0.35, z);
    pillar.castShadow = true;
    campus.add(pillar);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.18, radius * 1.18, 0.12, 16), gold);
    collar.position.set(x, height - 0.42, z);
    campus.add(collar);
  };

  // Large pale stone campus deck extends well beyond the existing command hub.
  addBox(104, 0.52, 82, 0, -0.55, 7, marble);
  addBox(98, 0.05, 76, 0, -0.265, 7, darkStone);

  // Broad east/west wings with independent work and collaboration floors.
  for (const side of [-1, 1]) {
    const x = side * 29;
    addBox(27, 0.42, 48, x, -0.02, 5, marble);
    addBox(27, 0.12, 48, x, 0.23, 5, darkStone);
    addBox(27, 0.36, 45, x, 4.25, 4, marble);
    addBox(27, 0.12, 45, x, 4.49, 4, darkStone);
    addBox(27, 0.36, 40, x, 8.5, 2, marble);
    addBox(27, 0.12, 40, x, 8.74, 2, darkStone);

    for (let z = -15; z <= 25; z += 8) {
      addPillar(x - 11.5, z, 4.4, 0.34);
      addPillar(x + 11.5, z, 4.4, 0.34);
      addPillar(x - 11.5, z, 4.4, 0.34);
      addPillar(x + 11.5, z, 4.4, 0.34);
    }

    // Open glass balustrades, gold rails and the upper balcony edge.
    for (const level of [0.45, 4.72, 8.98]) {
      const railY = level + 1.0;
      const rail = addBox(26.5, 0.055, 0.08, x, railY, 27.1, gold);
      rail.castShadow = false;
      const panel = addBox(26.2, 0.92, 0.045, x, level + 0.5, 27.1, glass);
      panel.castShadow = false;
      panel.receiveShadow = false;
    }

    // Glass-fronted office suites facing the central atrium.
    for (let z = -12; z <= 20; z += 8) {
      addBox(0.12, 3.25, 6.6, side * 16.8, 1.65, z, gold);
      addBox(0.08, 2.9, 6.2, side * 16.72, 1.62, z, glass);
      addBox(0.14, 3.2, 6.6, side * 41.8, 1.6, z, gold);
      addBox(0.08, 2.9, 6.2, side * 41.72, 1.6, z, glass);
    }
  }

  // Ocean-facing curved glass façade: segmented panels follow a shallow arc.
  const oceanRadius = 48;
  const oceanCenterZ = 13;
  const segments = mobile ? 18 : 32;
  for (let i = 0; i < segments; i += 1) {
    const a0 = -Math.PI * 0.43 + (i / segments) * Math.PI * 0.86;
    const a1 = -Math.PI * 0.43 + ((i + 1) / segments) * Math.PI * 0.86;
    const mid = (a0 + a1) / 2;
    const chord = 2 * oceanRadius * Math.sin((a1 - a0) / 2);
    const panel = addBox(chord + 0.08, 17.5, 0.12,
      Math.sin(mid) * oceanRadius, 8.4, oceanCenterZ + Math.cos(mid) * oceanRadius,
      glass);
    panel.rotation.y = mid;
    panel.castShadow = false;
    panel.receiveShadow = false;
    const mullion = addBox(0.12, 17.8, 0.18,
      Math.sin(a0) * oceanRadius, 8.4, oceanCenterZ + Math.cos(a0) * oceanRadius,
      gold);
    mullion.rotation.y = a0;
  }
  addBox(100, 0.22, 0.24, 0, 17.2, 60, gold);

  // Signature stepped galleries flank (rather than cover) the central
  // command atrium, preserving the original operational floor sightlines.
  for (let level = 0; level < 3; level += 1) {
    const y = 4.1 + level * 4.25;
    for (const side of [-1, 1]) {
      const x = side * (24 + level * 1.8);
      addBox(12.5, 0.38, 35 - level * 3, x, y, 3, marble);
      addBox(12.2, 0.08, 34.7 - level * 3, x, y + 0.22, 3, darkStone);
      addBox(12.5, 0.08, 0.12, x, y + 1.05, 20 - level * 1.5, gold);
      addBox(12.2, 0.95, 0.055, x, y + 0.55, 20 - level * 1.5, glass);
    }
  }

  // Twin cascading water gardens in the west and east courtyards.
  for (const side of [-1, 1]) {
    const x = side * 24;
    addBox(13, 0.22, 24, x, -0.08, 23, darkStone);
    const pool = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.12, 23.4), water);
    pool.position.set(x, 0.08, 23);
    campus.add(pool);
    for (let tier = 0; tier < 3; tier += 1) {
      const cascade = new THREE.Mesh(
        new THREE.BoxGeometry(7.5, 0.045, 2.4),
        new THREE.MeshPhysicalMaterial({
          color: '#75d9ed', transparent: true, opacity: 0.5,
          roughness: 0.08, metalness: 0.1, clearcoat: 1,
        }),
      );
      cascade.position.set(x, 3.9 - tier * 0.92, 17.5 + tier * 2.2);
      campus.add(cascade);
    }
  }

  // Tropical landscape islands with restrained, low-poly instanced foliage.
  const treeCount = mobile ? 18 : 48;
  for (let i = 0; i < treeCount; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (19 + (i % 5) * 4.6);
    const z = -22 + (i % 12) * 4.1;
    if (Math.abs(x) < 18 && z < 12) continue;
    const height = 2.8 + (i % 4) * 0.42;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, height, 8), trunk);
    stem.position.set(x, height / 2 - 0.22, z);
    campus.add(stem);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(1.05 + (i % 3) * 0.2, 10, 8), foliage);
    crown.scale.set(1, 1.35, 1);
    crown.position.set(x, height + 0.6, z);
    campus.add(crown);
  }

  // Multi-storey bridge promenades connecting the research, social and work wings.
  for (const y of [2.4, 6.65, 10.9]) {
    for (const side of [-1, 1]) {
      const bridge = addBox(16, 0.22, 3.8, side * 19.2, y, 4, marble);
      bridge.rotation.z = side * -0.055;
      addBox(16, 0.06, 0.08, side * 19.2, y + 0.62, 5.9, gold);
    }
  }

  // Grand staircase and escalator-like parallel ramps in the front atrium.
  for (let lane = 0; lane < 3; lane += 1) {
    const ramp = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.34, 17),
      new THREE.MeshPhysicalMaterial({ color: '#c9cdd4', metalness: 0.5, roughness: 0.25 }),
    );
    ramp.position.set((lane - 1) * 4.2, 1.8 + lane * 0.25, 28);
    ramp.rotation.x = -0.16;
    campus.add(ramp);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.2, 17), gold);
    rail.position.set((lane - 1) * 4.2 + 1.55, 2.45 + lane * 0.25, 28);
    rail.rotation.x = -0.16;
    campus.add(rail);
  }

  // Holographic garden pavilion at the entrance.
  const pavilion = new THREE.Mesh(
    new THREE.SphereGeometry(5.2, mobile ? 16 : 28, mobile ? 10 : 18, 0, Math.PI * 2, 0, Math.PI * 0.5),
    glass,
  );
  pavilion.position.set(0, 0.05, 36);
  pavilion.scale.set(1.7, 0.8, 1.15);
  campus.add(pavilion);

  // Low-profile gold light seams guide the eye across the campus at night.
  for (let z = -31; z <= 45; z += 12) {
    const seam = addBox(94, 0.035, 0.07, 0, -0.22, z, led);
    seam.castShadow = false;
  }
  for (const x of [-47, -31, -15, 15, 31, 47]) {
    const seam = addBox(0.07, 0.035, 72, x, -0.22, 7, led);
    seam.castShadow = false;
  }

  // Reusable materials are shared across meshes; all geometries are disposed
  // with the parent scene's normal renderer lifecycle.
  return campus;
}
