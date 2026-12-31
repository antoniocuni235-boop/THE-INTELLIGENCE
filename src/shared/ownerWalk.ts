export interface Vec2 { x: number; z: number }
export interface OwnerKeys { forward?: boolean; back?: boolean; left?: boolean; right?: boolean; run?: boolean }
export const OWNER_BOUNDS = { minX: -24, maxX: 24, minZ: -13.5, maxZ: 17.5 } as const;
/** Solid city features the owner walks around (globe, ponds, pool, pods). */
export const OWNER_OBSTACLES: ReadonlyArray<{ x: number; z: number; r: number; label: string }> = [
  { x: 4.5, z: 7.5, r: 3.1, label: 'globo' },
  { x: -5, z: 4.2, r: 3.4, label: 'cascata' },
  { x: -1.5, z: 8.6, r: 2.4, label: 'stagno' },
  { x: 15.5, z: 8.5, r: 3.6, label: 'piscina' },
  { x: 9, z: -1.5, r: 2.2, label: 'pod' },
  { x: 13.5, z: 1.5, r: 2.4, label: 'pod' },
];
export function ownerMoveVector(keys: OwnerKeys, joystick: Vec2 = { x: 0, z: 0 }): Vec2 {
  let x = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + joystick.x;
  let z = (keys.back ? 1 : 0) - (keys.forward ? 1 : 0) + joystick.z;
  const len = Math.hypot(x, z);
  if (len > 1) { x /= len; z /= len; }
  if (Math.hypot(x, z) < 0.08) return { x: 0, z: 0 };
  return { x, z };
}
export function clampOwnerPosition(pos: Vec2): Vec2 {
  let x = Math.min(OWNER_BOUNDS.maxX, Math.max(OWNER_BOUNDS.minX, pos.x));
  let z = Math.min(OWNER_BOUNDS.maxZ, Math.max(OWNER_BOUNDS.minZ, pos.z));
  for (const o of OWNER_OBSTACLES) {
    const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz);
    if (d < o.r) {
      const a = d < 0.001 ? 0 : Math.atan2(dz, dx);
      x = o.x + Math.cos(a) * o.r; z = o.z + Math.sin(a) * o.r;
    }
  }
  return {
    x: Math.min(OWNER_BOUNDS.maxX, Math.max(OWNER_BOUNDS.minX, x)),
    z: Math.min(OWNER_BOUNDS.maxZ, Math.max(OWNER_BOUNDS.minZ, z)),
  };
}
export function stepOwner(pos: Vec2, keys: OwnerKeys, joystick: Vec2, dt: number): { pos: Vec2; moving: boolean; heading: number | null; speed: number } {
  const v = ownerMoveVector(keys, joystick);
  const mag = Math.hypot(v.x, v.z);
  if (!mag || dt <= 0) return { pos: clampOwnerPosition(pos), moving: false, heading: null, speed: 0 };
  const speed = (keys.run ? 5.2 : 2.7) * mag;
  const next = clampOwnerPosition({ x: pos.x + v.x * speed * dt, z: pos.z + v.z * speed * dt });
  return { pos: next, moving: true, heading: Math.atan2(v.x, v.z), speed };
}
export const CITY_FEATURES = ['cupola-vetro','oceano-spiaggia','palme','cascate','stagni-koi','balconi-curvi','scale','scale-mobili','pod-vetro','piscina-lounge','globo-terra','scrivanie-circolari','file-pc','insegna-centramind','executive-algorithmic','profit-lounge-billiardo','risk-compliance','data-analysis','ponte-stagno','file-pc-curve','insegna-mt5'] as const;
