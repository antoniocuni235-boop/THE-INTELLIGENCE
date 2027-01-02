import * as THREE from 'three';

// Gli anelli orbitali vivono sul globo vero in photoScene (2 Torus puliti
// + Fresnel). Qui niente secondo set di anelli/nodi: erano i cerchi doppi
// a scalini visti nelle foto. Gruppo vuoto, update no-op, 0 draw extra.
export function buildHoloGlobe(): { group: THREE.Group; update: (t: number) => void } {
  const g = new THREE.Group(); g.name = 'holo-globe-orbits';
  return { group: g, update: () => undefined };
}
