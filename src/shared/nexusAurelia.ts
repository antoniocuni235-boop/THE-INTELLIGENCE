// NEXUS AURELIA — ruoli, modelli NVIDIA assegnati e SOLO PIANO TERRA.
// Ordine padrone 2027-01-02: tolte tutte le scale e il posto di sopra
// (balconi/livelli/passerelle); resta solo il posto sotto, quota 0.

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

// --- Solo piano terra: niente scale, niente livelli sopra ---
export const NEXUS_GROUND_ONLY = true;
export const NEXUS_FLOORS = ['piano-terra'] as const;
/** Quota suolo personaggio: sempre piano terra (0), ovunque nella struttura. */
export function resolveGroundY(_x: number, _z: number, _currentY: number): number {
  return 0;
}
