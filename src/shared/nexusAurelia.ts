// NEXUS AURELIA — ruoli, modelli NVIDIA assegnati e Hub salibile.
// Ultimo ordine padrone 2027-01-02: foto Global Trading Hub con balconate
// e scale mobili SALIBILI fino alla balconata 1 (getWalkableHeight).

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

// --- Hub salibile: piano terra + scale mobili + balconata 1 ---
// Ordine padrone 2027-01-02 (ultimo): scale mobili SALIBILI col joystick,
// sbarco allineato alla balconata. Geometria condivisa scena/movimento:
// un'unica fonte di verita', cosi' rampa visiva e quota camminabile
// coincidono sempre.
export const NEXUS_GROUND_ONLY = false;
export const NEXUS_FLOORS = ['piano-terra', 'balconata-1'] as const;

export const HUB_CENTER = { x: 0, z: -2 } as const;
export const BALCONY_Y = 6.5;
export const BALCONY_R_IN = 26.5;
export const BALCONY_R_OUT = 35.5;
export const BALCONY_RAIL_R = 26.9;
export const BALCONY_A0 = -Math.PI + 0.32;
export const BALCONY_A1 = -0.32;
export const ESC_R = 30.8;          // raggio centro scala sul bordo balconata
export const ESC_HALF_W = 1.3;      // meta' larghezza scala
export const ESC_LANE_HALF_W = 1.12; // corsia camminabile tra le balaustre
export const ESC_TOP_Z = 0.9;       // z locale inizio discesa (pianerottolo alto)
export const ESC_RUN = 12;          // corsa orizzontale rampa
export const ESC_BOT_Y = 0.14;      // quota pianerottolo basso
export const ESC_BOT_Z = ESC_TOP_Z + ESC_RUN; // 12.9

export const ESC_LANDING_CLEAR_RADIUS = 3;
export const BALCONY_LOUNGE_ANGLES = [-2.32, -1.82, -1.32, -0.82] as const;
export const BALCONY2_LOUNGE_ANGLES = [-2.32, -0.82] as const;
export interface EscalatorFrame { side: 1 | -1; originX: number; originZ: number; rotY: number }
/** Frame mondo di una scala mobile: origine sul bordo balconata (y=6.5),
 *  +Z locale discendente verso il floor, +X locale trasversale. */
export function escalatorFrame(side: 1 | -1): EscalatorFrame {
  const aEnd = side > 0 ? BALCONY_A1 : BALCONY_A0;
  return {
    side,
    originX: HUB_CENTER.x + Math.cos(aEnd) * ESC_R,
    originZ: HUB_CENTER.z + Math.sin(aEnd) * ESC_R,
    rotY: side * 0.32,
  };
}
/** Punto di sbarco in cima alla scala, coordinate mondo. */
export function escalatorLandingPoint(side: 1 | -1): { x: number; z: number } {
  const f = escalatorFrame(side);
  return { x: f.originX, z: f.originZ };
}
/** No-spawn arredi: almeno 3 m liberi attorno a entrambi gli sbarchi. */
export function isInEscalatorLandingNoSpawn(x: number, z: number): boolean {
  return ([-1, 1] as const).some((side) => {
    const p = escalatorLandingPoint(side);
    return Math.hypot(x - p.x, z - p.z) < ESC_LANDING_CLEAR_RADIUS;
  });
}
/** Coordinate locali scala (lx trasversale, lz lungo la discesa). */
export function escalatorLocal(side: 1 | -1, x: number, z: number): { lx: number; lz: number } {
  const f = escalatorFrame(side);
  const dx = x - f.originX, dz = z - f.originZ;
  const c = Math.cos(f.rotY), s = Math.sin(f.rotY);
  return { lx: dx * c - dz * s, lz: dx * s + dz * c };
}
/** Quota della superficie scala a z locale: pianerottolo alto 6.5,
 *  rampa lineare, pianerottolo basso 0.14, raccordo al floor 0. */
export function escalatorHeightAt(lz: number): number {
  if (lz <= ESC_TOP_Z) return BALCONY_Y;
  if (lz <= ESC_BOT_Z) return BALCONY_Y + (ESC_BOT_Y - BALCONY_Y) * ((lz - ESC_TOP_Z) / ESC_RUN);
  if (lz <= ESC_BOT_Z + 2.0) return ESC_BOT_Y;
  if (lz <= ESC_BOT_Z + 2.7) return ESC_BOT_Y * (1 - (lz - ESC_BOT_Z - 2.0) / 0.7);
  return 0;
}
export function onEscalatorLane(x: number, z: number): boolean {
  for (const side of [-1, 1] as const) {
    const { lx, lz } = escalatorLocal(side, x, z);
    if (Math.abs(lx) <= ESC_LANE_HALF_W && lz >= -1.8 && lz <= ESC_BOT_Z + 2.7) return true;
  }
  return false;
}

/**
 * Quota camminabile sotto (x,z): floor 0, rampe scale mobili lineari,
 * balconata 1 a y=6.5. Anti-teletrasporto: una superficie piu' alta di
 * 0.6 m sopra la quota attuale non viene agganciata (niente salti entrando
 * di lato a meta' rampa o sotto la balconata); salendo la rampa a
 * sotto-passi la quota cresce continua da 0 a 6.5.
 */
export function getWalkableHeight(x: number, z: number, currentY = 0): number {
  let best: number | null = null;
  for (const side of [-1, 1] as const) {
    const { lx, lz } = escalatorLocal(side, x, z);
    if (Math.abs(lx) <= ESC_LANE_HALF_W && lz >= -1.8 && lz <= ESC_BOT_Z + 2.7) {
      const h = escalatorHeightAt(lz);
      if (best === null || Math.abs(h - currentY) < Math.abs(best - currentY)) best = h;
    }
  }
  const dx = x - HUB_CENTER.x, dz = z - HUB_CENTER.z;
  const r = Math.hypot(dx, dz);
  const a = Math.atan2(dz, dx);
  if (r >= BALCONY_R_IN && r <= BALCONY_R_OUT && a >= BALCONY_A0 && a <= BALCONY_A1) {
    if (best === null || Math.abs(BALCONY_Y - currentY) < Math.abs(best - currentY)) best = BALCONY_Y;
  }
  if (best === null) return 0;
  if (best > currentY + 0.6) return currentY; // superficie sopra la testa: non agganciare
  return best;
}
/** Compatibilita': stessa funzione, nome storico. */
export function resolveGroundY(x: number, z: number, currentY: number): number {
  return getWalkableHeight(x, z, currentY);
}

/**
 * Parapetto balconata: chi e' sopra (y>3) non attraversa il parapetto
 * interno (r=26.9), la parete esterna (r=35.5) ne' le chiusure di
 * estremita', salvo la corsia della scala mobile (ingresso/sbarco).
 * Ritorna la posizione corretta, o null se nessuna correzione serve.
 */
export function constrainBalcony(x: number, z: number, y: number): { x: number; z: number } | null {
  if (y <= 3 || onEscalatorLane(x, z)) return null;
  const dx = x - HUB_CENTER.x, dz = z - HUB_CENTER.z;
  const r = Math.hypot(dx, dz);
  if (r < 1) return null;
  let a = Math.atan2(dz, dx);
  let rr = r;
  const inArc = a >= BALCONY_A0 - 0.06 && a <= BALCONY_A1 + 0.06;
  if (!inArc && r >= BALCONY_R_IN - 2 && r <= BALCONY_R_OUT + 2) {
    // Oltre la chiusura di estremita' ma a quota balconata: rientra nell'arco.
    a = Math.min(BALCONY_A1, Math.max(BALCONY_A0, a));
  }
  if (a >= BALCONY_A0 && a <= BALCONY_A1) {
    rr = Math.min(BALCONY_R_OUT - 0.55, Math.max(BALCONY_RAIL_R + 0.45, r));
  }
  if (rr === r && a === Math.atan2(dz, dx)) return null;
  return { x: HUB_CENTER.x + Math.cos(a) * rr, z: HUB_CENTER.z + Math.sin(a) * rr };
}
