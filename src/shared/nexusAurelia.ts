// NEXUS AURELIA — ruoli, modelli NVIDIA assegnati e geometria scale salibili.
// Geometria condivisa scena+movimento: le scale visive e la superficie
// camminabile sono gli stessi numeri, niente scale decorative a caso.

export const NEXUS_ROLES = [
  'Chief Executive AI', 'Chief Trading Director', 'Chief Risk Officer',
  'Senior Quantitative Analyst', 'Senior Gold Specialist', 'Bitcoin Specialist',
  'Ethereum Specialist', 'Forex Specialist', 'Technical Analyst',
  'Price Action Specialist', 'Market Structure Specialist', 'Order Flow Specialist',
  'Macroeconomic Analyst', 'Financial News Analyst', 'Machine Learning Engineer',
  'Deep Learning Researcher', 'Reinforcement Learning Researcher', 'MQL5 Developer',
  'MetaTrader 5 Specialist', 'Algorithmic Trading Engineer', 'Backtesting Specialist',
  'Portfolio Manager', 'Statistical Researcher', 'Market Data Engineer',
  'Strategy Discovery Researcher', 'Cybersecurity Specialist', 'Software Engineer',
  'Database and Memory Engineer', 'Independent Trading Auditor', 'Chief Research Director',
] as const;

export const NVIDIA_MODELS = [
  { id: 'kimi', label: 'Kimi K3.1 Pro', model: 'moonshotai/kimi-k3.1-pro', job: 'architettura, codice lungo, revisione' },
  { id: 'minimax', label: 'MiniMax M3.1 Flash', model: 'minimaxai/minimax-m3.1-flash', job: 'visuale, multimodale, composizione foto' },
  { id: 'glm', label: 'GLM 5.3 Flash', model: 'z-ai/glm-5.3-flash', job: 'ragionamento, tool, controlli rischio' },
  { id: 'nemotron', label: 'Nemotron 3 Ultra 550B', model: 'nvidia/nemotron-3-ultra-550b-a55b', job: 'pianificazione veloce, bozze codice, sintesi' },
] as const;

export interface NexusAssignment { index: number; role: string; modelId: string; modelLabel: string; model: string; modelJob: string }
export function nexusAssignment(index: number): NexusAssignment {
  const m = NVIDIA_MODELS[index % NVIDIA_MODELS.length];
  return { index, role: NEXUS_ROLES[index % NEXUS_ROLES.length], modelId: m.id, modelLabel: m.label, model: m.model, modelJob: m.job };
}
export function nexusAssignments(count = 30): NexusAssignment[] {
  return Array.from({ length: count }, (_, i) => nexusAssignment(i));
}

// --- Scale dritte allineate, salibili dal personaggio ---
// Alzata reale 0,175 m, pedata 0,30 m (scala comoda, rapporto 2a+p = 65 cm).
export const STEP_RISE = 0.175;
export const STEP_TREAD = 0.30;
export interface StairFlight {
  id: string; x: number; width: number; zStart: number; zEnd: number;
  yStart: number; yEnd: number; steps: number; escalator?: boolean;
}
function flight(id: string, x: number, zStart: number, yStart: number, yEnd: number, dir: 1 | -1, escalator = false): StairFlight {
  const steps = Math.round(Math.abs(yEnd - yStart) / STEP_RISE);
  const run = steps * STEP_TREAD;
  return { id, x, width: escalator ? 2.2 : 3.2, zStart, zEnd: zStart + dir * run, yStart, yEnd: yStart + Math.sign(yEnd - yStart) * steps * STEP_RISE, steps, escalator };
}
// Livelli balcone scena foto: sinistra 7 / 14 / 21 m, destra 7,5 / 15 m
// (piano calpestabile = quota slab + 0,35). Ogni rampa arriva a un pianerottolo
// sul bordo del balcone corrispondente; niente salti, niente gradini a caso.
export const STAIR_FLIGHTS: StairFlight[] = [
  flight('sinistra-terra-L1', -26, 24, 0, 7.35, -1),        // 40 gradini, arriva z=12 sul balcone L1
  flight('sinistra-L1-L2', -26, 10, 7.35, 14.35, -1),   // dal piano L1 al piano L2, stessa linea x=-26
  flight('sinistra-L2-L3', -26, -2, 14.35, 21.35, -1),  // dal piano L2 al piano L3 (arrivo sulla fascia balcone)
  flight('destra-terra-L1', 26, 16, 0, 7.875, 1),         // 43 gradini, arriva sul balcone destro L1
  flight('scala-mobile-destra', 18, 20, 0, 7.875, 1, true),
  flight('scala-mobile-sinistra', -20, 36, 0, 7.35, -1, true),
  flight('destra-L1-L2', 24, 45, 7.85, 15.35, -1),       // balcone destro L1 -> L2
  flight('destra-L2-L3-a', 24, 40.6, 15.35, 19.1, -1),    // L2 -> pianerottolo
  flight('destra-L2-L3-b', 28, 34.3, 19.025, 22.85, -1),  // pianerottolo -> L3
];
// Pianerottoli/passerelle piatte che collegano scale mobili e balconi.
export const WALKWAYS = [
  { x0: 16, x1: 27, z0: 31, z1: 34.5, y: 7.85 },
  { x0: -31, x1: -18, z0: 22.5, z1: 26, y: 7.35 },
  { x0: 22, x1: 30, z0: 32.8, z1: 35.8, y: 19.025 }, // pianerottolo destra L2->L3
] as const;
export const BALCONY_DECKS = [
  { cx: -58, cz: 6, r: 34, y: 7.35, start: -0.5, len: 2.05 },
  { cx: -60, cz: 4, r: 36, y: 14.35, start: -0.45, len: 2.25 },
  { cx: -62, cz: 2, r: 40, y: 21.35, start: -0.4, len: 2.5 },
  { cx: 58, cz: 34, r: 36, y: 7.85, start: 2.2, len: 2.9 },
  { cx: 60, cz: 36, r: 38, y: 15.35, start: 2.25, len: 2.9 },
  { cx: 62, cz: 38, r: 40, y: 22.85, start: 2.3, len: 2.9 },
] as const;

function stairHeightAt(f: StairFlight, x: number, z: number): number | null {
  if (Math.abs(x - f.x) > f.width / 2) return null;
  const lo = Math.min(f.zStart, f.zEnd), hi = Math.max(f.zStart, f.zEnd);
  if (z < lo - 0.6 || z > hi + 0.6) return null; // pianerottoli alle due estremità
  const t = Math.min(1, Math.max(0, (z - f.zStart) / (f.zEnd - f.zStart)));
  // quota a gradini veri: sale di un'alzata per pedata, non rampa liscia
  const stepIndex = Math.min(f.steps, Math.floor(t * f.steps) + (t > 0 ? 1 : 0));
  return f.yStart + (f.yEnd - f.yStart) * (stepIndex / f.steps);
}
function deckHeightAt(x: number, z: number): number[] {
  const out: number[] = [];
  for (const d of BALCONY_DECKS) {
    const dx = x - d.cx, dz = z - d.cz;
    const dist = Math.hypot(dx, dz); if (dist > d.r || dist < d.r - 8.5) continue; // fascia balcone vera, non disco pieno
    // settore THREE CylinderGeometry: theta da +Z verso +X; angolo piano:
    let a = Math.atan2(dx, dz);
    let rel = a - d.start;
    while (rel < 0) rel += Math.PI * 2;
    while (rel >= Math.PI * 2) rel -= Math.PI * 2;
    if (rel <= d.len) out.push(d.y);
  }
  return out;
}
/** Superfici camminabili in (x,z): terra, gradini, piani balcone. */
export function walkableHeightsAt(x: number, z: number): number[] {
  const hs = [0, ...deckHeightAt(x, z), ...WALKWAYS.filter((w) => x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1).map((w) => w.y)];
  for (const f of STAIR_FLIGHTS) { const h = stairHeightAt(f, x, z); if (h !== null) hs.push(h); }
  return hs.sort((a, b) => a - b);
}
/**
 * Quota suolo per il personaggio: la superficie più alta raggiungibile dalla
 * quota attuale (salita max un gradino = gradino/pianerottolo). Sotto un balcone
 * resta a terra; salendo le scale segue i gradini; sul balcone cammina sul
 * piano. Se esce dal bordo senza scala, la quota cade: il chiamante blocca
 * il passo (parapetto) invece di far cadere il personaggio.
 */
export function resolveGroundY(x: number, z: number, currentY: number): number {
  // Discesa vera: dentro l'impronta di una rampa, se la quota attuale è vicina
  // ai gradini, il suolo è il gradino — non il piano balcone che si sovrappone
  // in pianta (apertura scala). Sotto un balcone alto resta sul piano/terra.
  const stairHs = STAIR_FLIGHTS.map((f) => stairHeightAt(f, x, z)).filter((h): h is number => h !== null);
  const onStair = stairHs.filter((h) => h <= currentY + STEP_RISE + 0.03 && h >= currentY - 0.5);
  if (onStair.length) return Math.max(...onStair);
  const hs = walkableHeightsAt(x, z);
  const reachable = hs.filter((h) => h <= currentY + STEP_RISE + 0.03);
  return reachable.length ? Math.max(...reachable) : 0;
}
/** Lato solido scala: superficie gradini tra testa e piedi = muro, non attraversare. */
export function stairBlockAt(x: number, z: number, currentY: number): boolean {
  return STAIR_FLIGHTS.some((f) => {
    const lo = Math.min(f.zStart, f.zEnd), hi = Math.max(f.zStart, f.zEnd);
    if (z < lo || z > hi) return false; // pianerottoli liberi, lato solido solo rampa vera
    const h = stairHeightAt(f, x, z);
    return h !== null && h > currentY + STEP_RISE + 0.03 && h < currentY + 1.9;
  });
}
export function isOnStair(x: number, z: number): boolean {
  return STAIR_FLIGHTS.some((f) => stairHeightAt(f, x, z) !== null);
}
