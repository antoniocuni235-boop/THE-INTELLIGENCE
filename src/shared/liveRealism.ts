import type {
  AgentChosenActivity,
  AgentDirective,
  AgentMotivationState,
  LiveFeedEvent,
  LoungeActivity,
  OfficeZone,
} from './types.js';

/* -------------------------------------------------------------------------- */
/* Tooltip                                                                     */
/* -------------------------------------------------------------------------- */

export interface TooltipClampInput {
  x: number;
  y: number;
  width: number;
  height: number;
  viewportWidth: number;
  viewportHeight: number;
  margin?: number;
}

export interface ClampedTooltipPosition {
  x: number;
  y: number;
}

function finiteOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Mantiene un tooltip (coordinate del suo angolo superiore sinistro) dentro
 * il viewport. Se il tooltip è più grande dello spazio disponibile viene
 * ancorato al margine: l'overflow residuo è inevitabile e non viene nascosto
 * spostandolo fuori schermo dall'altro lato.
 */
export function clampTooltip(
  x: number,
  y: number,
  width: number,
  height: number,
  viewportWidth: number,
  viewportHeight: number,
  margin?: number,
): ClampedTooltipPosition;
export function clampTooltip(input: TooltipClampInput): ClampedTooltipPosition;
export function clampTooltip(
  xOrInput: number | TooltipClampInput,
  y?: number,
  width?: number,
  height?: number,
  viewportWidth?: number,
  viewportHeight?: number,
  margin = 8,
): ClampedTooltipPosition {
  const input: TooltipClampInput =
    typeof xOrInput === 'object'
      ? xOrInput
      : {
          x: xOrInput,
          y: y ?? 0,
          width: width ?? 0,
          height: height ?? 0,
          viewportWidth: viewportWidth ?? 0,
          viewportHeight: viewportHeight ?? 0,
          margin,
        };

  const vw = Math.max(0, finiteOr(input.viewportWidth, 0));
  const vh = Math.max(0, finiteOr(input.viewportHeight, 0));
  const w = Math.max(0, finiteOr(input.width, 0));
  const h = Math.max(0, finiteOr(input.height, 0));
  const requestedMargin = Math.max(0, finiteOr(input.margin, 8));
  const effectiveMargin = Math.min(requestedMargin, vw / 2, vh / 2);

  const maxX = Math.max(effectiveMargin, vw - w - effectiveMargin);
  const maxY = Math.max(effectiveMargin, vh - h - effectiveMargin);

  return {
    x: clampNumber(finiteOr(input.x, effectiveMargin), effectiveMargin, maxX),
    y: clampNumber(finiteOr(input.y, effectiveMargin), effectiveMargin, maxY),
  };
}

export function cleanTooltipText(text: string, maxChars = 88): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  const cut = clean.slice(0, Math.max(1, maxChars - 1));
  const boundary = cut.lastIndexOf(' ');
  return `${(boundary > maxChars * 0.55 ? cut.slice(0, boundary) : cut).trimEnd()}…`;
}

export function estimateTooltipHeight(text: string | undefined, width: number): number {
  const charsPerLine = Math.max(18, Math.floor((width - 20) / 5.4));
  const lines = text ? Math.min(3, Math.ceil(cleanTooltipText(text).length / charsPerLine)) : 0;
  return 42 + lines * 14;
}

/* -------------------------------------------------------------------------- */
/* Navigazione ufficio: griglia, ostacoli, A*, smoothing                       */
/* -------------------------------------------------------------------------- */

export interface OfficePoint {
  x: number;
  z: number;
}

export type NavPoint = OfficePoint;

export type OfficeObstacle =
  | {
      id: string;
      kind: 'rect';
      label: string;
      center: OfficePoint;
      halfWidth: number;
      halfDepth: number;
      rotationY: number;
    }
  | {
      id: string;
      kind: 'circle';
      label: string;
      center: OfficePoint;
      radius: number;
    };

export const OFFICE_BOUNDS = {
  minX: -17.5,
  maxX: 17.5,
  minZ: -11.5,
  maxZ: 11.5,
} as const;

export const CENTRAL_DOOR: OfficePoint = { x: 0, z: 1.6 };
export const DIVIDER_Z = 1.6;
export const SPINE_X = 0;
export const SPINE_Z_RANGE = { min: 3.4, max: 10.8 } as const;

function rectObstacle(
  id: string,
  label: string,
  x: number,
  z: number,
  width: number,
  depth: number,
  rotationY = 0,
): OfficeObstacle {
  return {
    id,
    kind: 'rect',
    label,
    center: { x, z },
    halfWidth: width / 2,
    halfDepth: depth / 2,
    rotationY,
  };
}

function circleObstacle(
  id: string,
  label: string,
  x: number,
  z: number,
  radius: number,
): OfficeObstacle {
  return { id, kind: 'circle', label, center: { x, z }, radius };
}

/** Le 30 scrivanie della scena 3D: centro, rotazione Y. */
export const OFFICE_DESK_SLOTS: Array<{ x: number; z: number; rotY: number }> = [
  { x: -10.8, z: -7.4, rotY: Math.PI },
  { x: -8.2, z: -7.4, rotY: Math.PI },
  { x: -5.6, z: -7.4, rotY: Math.PI },
  { x: -3.0, z: -7.4, rotY: Math.PI },
  { x: -10.8, z: -4.4, rotY: Math.PI },
  { x: -8.2, z: -4.4, rotY: Math.PI },
  { x: -5.6, z: -4.4, rotY: Math.PI },
  { x: -3.0, z: -4.4, rotY: Math.PI },
  { x: 2.2, z: -7.4, rotY: Math.PI },
  { x: 4.8, z: -7.4, rotY: Math.PI },
  { x: 7.4, z: -7.4, rotY: Math.PI },
  { x: 10.0, z: -7.4, rotY: Math.PI },
  { x: 12.6, z: -7.4, rotY: Math.PI },
  { x: 2.2, z: -4.0, rotY: Math.PI },
  { x: 4.8, z: -4.0, rotY: Math.PI },
  { x: 7.4, z: -4.0, rotY: Math.PI },
  { x: 10.0, z: -4.0, rotY: Math.PI },
  { x: 12.6, z: -4.0, rotY: Math.PI },
  { x: 5.2, z: 5.0, rotY: Math.PI * 0.72 },
  { x: 5.2, z: 8.6, rotY: Math.PI * 0.28 },
  { x: 13.8, z: 5.0, rotY: -Math.PI * 0.72 },
  { x: 13.8, z: 8.6, rotY: -Math.PI * 0.28 },
  { x: 7.4, z: 10.2, rotY: 0 },
  { x: 11.6, z: 10.2, rotY: 0 },
  { x: 3.4, z: 6.8, rotY: Math.PI / 2 },
  { x: 15.6, z: 6.8, rotY: -Math.PI / 2 },
  { x: 6.4, z: 4.2, rotY: Math.PI * 0.85 },
  { x: 12.6, z: 4.2, rotY: -Math.PI * 0.85 },
  { x: 4.4, z: 10.2, rotY: Math.PI * 0.15 },
  { x: 14.6, z: 10.2, rotY: -Math.PI * 0.15 },
];

function buildSofaObstacles(): OfficeObstacle[] {
  const obstacles: OfficeObstacle[] = [];
  const center = { x: -10.2, z: 5.6 };
  const segments = 9;
  const radius = 2.42;
  for (let i = 0; i < segments; i += 1) {
    const angle = -Math.PI * 0.94 + (i / (segments - 1)) * (Math.PI * 1.18);
    obstacles.push(
      rectObstacle(
        `divano-${i + 1}`,
        'Divano lounge',
        center.x + Math.cos(angle) * radius,
        center.z + Math.sin(angle) * radius,
        1.16,
        0.94,
        -angle - Math.PI / 2,
      ),
    );
  }
  obstacles.push(circleObstacle('tavolino-divano', 'Tavolino divano', -10.2, 5.9, 0.72));
  return obstacles;
}

/**
 * Ostacoli reali dell'ufficio nelle coordinate della scena:
 * x in [-17.5, 17.5], z in [-11.5, 11.5].
 *
 * Il divider sud lascia aperta solo la porta centrale intorno a (0, 1.6).
 * Le pareti spine x=±1.3 sono modellate nei tratti chiusi z<3.4 e z>10.8:
 * gli ingressi lounge/academy avvengono quindi dal corridoio spine x=0
 * nell'intervallo z 3.4..10.8, mai attraversando i tratti chiusi.
 */
export const OFFICE_OBSTACLES: OfficeObstacle[] = [
  // Muri perimetrali
  rectObstacle('muro-nord', 'Muro nord', 0, -11.5, 35.4, 0.4),
  rectObstacle('muro-sud', 'Muro sud', 0, 11.5, 35.4, 0.4),
  rectObstacle('muro-ovest', 'Muro ovest', -17.5, 0, 0.4, 23.4),
  rectObstacle('muro-est', 'Muro est', 17.5, 0, 0.4, 23.4),

  // Divider trading floor / stanze sud: apertura solo al centro.
  rectObstacle('divider-ovest', 'Divider ovest', -9.9, DIVIDER_Z, 16.2, 0.35),
  rectObstacle('divider-est', 'Divider est', 9.9, DIVIDER_Z, 16.2, 0.35),

  // Pareti di fondo lounge/academy dietro il divider.
  rectObstacle('fondo-lounge', 'Parete fondo lounge', -9.6, 2.08, 15.6, 0.25),
  rectObstacle('fondo-academy', 'Parete fondo academy', 9.6, 2.08, 15.8, 0.25),

  // Spine: tratti chiusi fuori dall'intervallo di ingresso 3.4..10.8.
  rectObstacle('spine-ovest-nord', 'Spine ovest (tratto chiuso nord)', -1.3, 2.55, 0.32, 1.7),
  rectObstacle('spine-est-nord', 'Spine est (tratto chiuso nord)', 1.3, 2.55, 0.32, 1.7),
  rectObstacle('spine-ovest-sud', 'Spine ovest (tratto chiuso sud)', -1.3, 11.15, 0.32, 0.7),
  rectObstacle('spine-est-sud', 'Spine est (tratto chiuso sud)', 1.3, 11.15, 0.32, 0.7),

  // Scrivanie (piano 2.15 x 0.98, con la rotazione reale di ciascuna).
  ...OFFICE_DESK_SLOTS.map((slot, index) =>
    rectObstacle(
      `scrivania-${index + 1}`,
      `Scrivania ${index + 1}`,
      slot.x,
      slot.z,
      2.15,
      0.98,
      slot.rotY,
    ),
  ),

  // Profit Lounge
  rectObstacle('acquario', 'Acquario', -2.15, 5.2, 0.98, 5.46),
  ...buildSofaObstacles(),
  rectObstacle('biliardo', 'Tavolo da biliardo', -10.2, 9.7, 4.28, 2.18),
  rectObstacle('bancone-lounge', 'Bancone lounge', -16.1, 7.0, 1.15, 6.4),
  circleObstacle('sgabello-lounge-1', 'Sgabello lounge', -15.1, 5.2, 0.2),
  circleObstacle('sgabello-lounge-2', 'Sgabello lounge', -15.1, 6.4, 0.2),
  circleObstacle('sgabello-lounge-3', 'Sgabello lounge', -15.1, 7.6, 0.2),
  circleObstacle('sgabello-lounge-4', 'Sgabello lounge', -15.1, 8.8, 0.2),
  circleObstacle('bistro-lounge-1', 'Tavolo bistro lounge', -4.3, 8.9, 1.05),
  circleObstacle('bistro-lounge-2', 'Tavolo bistro lounge', -2.6, 10.1, 1.05),
  rectObstacle('libreria-lounge', 'Libreria lounge', -4.2, 2.5, 2.8, 0.56),

  // Research Academy
  circleObstacle('globo', 'Globo olografico', 9.6, 7.0, 2.55),
  rectObstacle('libreria-academy-ovest', 'Libreria academy ovest', 1.9, 4.4, 3.4, 0.56, Math.PI / 2),
  rectObstacle('libreria-academy-est', 'Libreria academy est', 17.4, 4.8, 4.2, 0.56, -Math.PI / 2),

  // Trading floor / executive / biblioteca nord
  rectObstacle('reception', 'Reception executive', -13.8, 0.9, 7.2, 0.8),
  circleObstacle('tavolo-executive', 'Tavolo executive', -12.5, -0.6, 0.95),
  rectObstacle('libreria-nord', 'Libreria nord', 14.8, -11.5, 4.6, 0.56),

  // Piante (vaso): piccoli ostacoli puntuali.
  circleObstacle('pianta-1', 'Pianta', -16.4, -5.8, 0.34),
  circleObstacle('pianta-2', 'Pianta', -16.4, -0.4, 0.34),
  circleObstacle('pianta-3', 'Pianta', -1.8, -1.6, 0.34),
  circleObstacle('pianta-4', 'Pianta', 14.8, -1.6, 0.34),
  circleObstacle('pianta-5', 'Pianta', 16.2, -9.8, 0.34),
  circleObstacle('pianta-6', 'Pianta', -16.4, 3.4, 0.34),
  circleObstacle('pianta-7', 'Pianta', -16.4, 10.8, 0.34),
  circleObstacle('pianta-8', 'Pianta', -5.4, 3.2, 0.34),
  circleObstacle('pianta-9', 'Pianta', 2.4, 10.6, 0.34),
  circleObstacle('pianta-10', 'Pianta', 16.4, 10.8, 0.34),
];

function normalizePoint(point: OfficePoint): OfficePoint {
  return {
    x: clampNumber(finiteOr(point.x, 0), OFFICE_BOUNDS.minX, OFFICE_BOUNDS.maxX),
    z: clampNumber(finiteOr(point.z, 0), OFFICE_BOUNDS.minZ, OFFICE_BOUNDS.maxZ),
  };
}

function toObstacleLocal(point: OfficePoint, obstacle: Extract<OfficeObstacle, { kind: 'rect' }>): OfficePoint {
  const dx = point.x - obstacle.center.x;
  const dz = point.z - obstacle.center.z;
  const cos = Math.cos(obstacle.rotationY);
  const sin = Math.sin(obstacle.rotationY);
  return {
    x: cos * dx - sin * dz,
    z: sin * dx + cos * dz,
  };
}

export function isPointInObstacle(
  point: OfficePoint,
  obstacle: OfficeObstacle,
  clearance = 0,
): boolean {
  const extra = Math.max(0, clearance);
  if (obstacle.kind === 'circle') {
    return Math.hypot(point.x - obstacle.center.x, point.z - obstacle.center.z) <= obstacle.radius + extra;
  }
  const local = toObstacleLocal(point, obstacle);
  return (
    Math.abs(local.x) <= obstacle.halfWidth + extra &&
    Math.abs(local.z) <= obstacle.halfDepth + extra
  );
}

export function isPointBlocked(
  point: OfficePoint,
  obstacles: readonly OfficeObstacle[] = OFFICE_OBSTACLES,
  clearance = 0,
): boolean {
  return obstacles.some((obstacle) => isPointInObstacle(point, obstacle, clearance));
}

/**
 * Intervallo parametrico [t0,t1] del segmento dentro l'ostacolo, oppure null.
 * Usato sia dal test pubblico sia dallo smoothing (che deve accettare solo
 * segmenti liberi, salvo l'approccio terminale a una seduta dentro l'arredo).
 */
function segmentObstacleInterval(
  from: OfficePoint,
  to: OfficePoint,
  obstacle: OfficeObstacle,
  clearance = 0,
): [number, number] | null {
  const extra = Math.max(0, clearance);

  if (obstacle.kind === 'circle') {
    const radius = obstacle.radius + extra;
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const fx = from.x - obstacle.center.x;
    const fz = from.z - obstacle.center.z;
    const a = dx * dx + dz * dz;
    if (a < 1e-12) {
      return fx * fx + fz * fz <= radius * radius ? [0, 0] : null;
    }
    const b = 2 * (fx * dx + fz * dz);
    const c = fx * fx + fz * fz - radius * radius;
    const discriminant = b * b - 4 * a * c;
    if (discriminant < 0) return null;
    const root = Math.sqrt(discriminant);
    const t0 = Math.max(0, (-b - root) / (2 * a));
    const t1 = Math.min(1, (-b + root) / (2 * a));
    return t0 <= t1 ? [t0, t1] : null;
  }

  const localFrom = toObstacleLocal(from, obstacle);
  const localTo = toObstacleLocal(to, obstacle);
  const dx = localTo.x - localFrom.x;
  const dz = localTo.z - localFrom.z;
  let t0 = 0;
  let t1 = 1;

  const slabs: Array<[number, number, number]> = [
    [localFrom.x, dx, obstacle.halfWidth + extra],
    [localFrom.z, dz, obstacle.halfDepth + extra],
  ];
  for (const [start, delta, half] of slabs) {
    if (Math.abs(delta) < 1e-12) {
      if (Math.abs(start) > half) return null;
      continue;
    }
    let enter = (-half - start) / delta;
    let exit = (half - start) / delta;
    if (enter > exit) [enter, exit] = [exit, enter];
    t0 = Math.max(t0, enter);
    t1 = Math.min(t1, exit);
    if (t0 > t1) return null;
  }
  return [t0, t1];
}

export interface SegmentObstacleOptions {
  obstacles?: readonly OfficeObstacle[];
  clearance?: number;
}

function isObstacleArray(
  value: readonly OfficeObstacle[] | SegmentObstacleOptions | SmoothOfficePathOptions,
): value is readonly OfficeObstacle[] {
  return Array.isArray(value);
}

/** True se il segmento tocca/attraversa almeno un ostacolo. */
export function segmentIntersectsObstacle(
  from: OfficePoint,
  to: OfficePoint,
  obstaclesOrOptions: readonly OfficeObstacle[] | SegmentObstacleOptions = OFFICE_OBSTACLES,
  clearance = 0,
): boolean {
  const obstacles = isObstacleArray(obstaclesOrOptions)
    ? obstaclesOrOptions
    : (obstaclesOrOptions.obstacles ?? OFFICE_OBSTACLES);
  const extra = isObstacleArray(obstaclesOrOptions)
    ? clearance
    : (obstaclesOrOptions.clearance ?? clearance);
  return obstacles.some(
    (obstacle) => segmentObstacleInterval(from, to, obstacle, extra) !== null,
  );
}

/**
 * Segmento libero per lo smoothing. L'unica eccezione è l'approccio
 * terminale: partire/arrivare su una seduta che sta dentro l'ingombro
 * dell'arredo (divano, sedia alla scrivania) può attraversare quell'arredo
 * solo nel tratto iniziale/finale, mai un ostacolo diverso a metà percorso.
 */
function isSegmentFreeForSmoothing(
  from: OfficePoint,
  to: OfficePoint,
  obstacles: readonly OfficeObstacle[],
  clearance = 0.02,
): boolean {
  for (const obstacle of obstacles) {
    const interval = segmentObstacleInterval(from, to, obstacle, clearance);
    if (!interval) continue;
    const [t0, t1] = interval;
    const leavesOwnFurniture = t1 <= 0.4 && isPointInObstacle(from, obstacle, 0);
    const reachesOwnFurniture = t0 >= 0.6 && isPointInObstacle(to, obstacle, 0);
    if (!leavesOwnFurniture && !reachesOwnFurniture) return false;
  }
  return true;
}

export interface SmoothOfficePathOptions {
  obstacles?: readonly OfficeObstacle[];
  clearance?: number;
}

/**
 * String-pulling: rimuove un waypoint solo se il segmento diretto che lo
 * sostituisce è libero. Non crea mai scorciatoie attraverso muri/arredi.
 */
export function smoothOfficePath(
  points: readonly OfficePoint[],
  obstaclesOrOptions: readonly OfficeObstacle[] | SmoothOfficePathOptions = OFFICE_OBSTACLES,
  clearance = 0.02,
): OfficePoint[] {
  const obstacles = isObstacleArray(obstaclesOrOptions)
    ? obstaclesOrOptions
    : (obstaclesOrOptions.obstacles ?? OFFICE_OBSTACLES);
  const extra = isObstacleArray(obstaclesOrOptions)
    ? clearance
    : (obstaclesOrOptions.clearance ?? clearance);

  const clean: OfficePoint[] = [];
  for (const point of points) {
    const normalized = normalizePoint(point);
    const last = clean[clean.length - 1];
    if (!last || Math.hypot(last.x - normalized.x, last.z - normalized.z) > 1e-7) {
      clean.push(normalized);
    }
  }
  if (clean.length <= 2) return clean;

  const smoothed: OfficePoint[] = [clean[0]];
  let anchor = 0;
  for (let i = 2; i < clean.length; i += 1) {
    if (!isSegmentFreeForSmoothing(clean[anchor], clean[i], obstacles, extra)) {
      smoothed.push(clean[i - 1]);
      anchor = i - 1;
    }
  }
  smoothed.push(clean[clean.length - 1]);
  return smoothed;
}

interface NavGrid {
  cols: number;
  rows: number;
  cellSize: number;
  blocked: Uint8Array;
}

let cachedDefaultGrid: { key: string; grid: NavGrid } | null = null;

function buildNavGrid(
  obstacles: readonly OfficeObstacle[],
  cellSize: number,
  agentRadius: number,
): NavGrid {
  const cols = Math.ceil((OFFICE_BOUNDS.maxX - OFFICE_BOUNDS.minX) / cellSize);
  const rows = Math.ceil((OFFICE_BOUNDS.maxZ - OFFICE_BOUNDS.minZ) / cellSize);
  const blocked = new Uint8Array(cols * rows);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const center = {
        x: OFFICE_BOUNDS.minX + (col + 0.5) * cellSize,
        z: OFFICE_BOUNDS.minZ + (row + 0.5) * cellSize,
      };
      blocked[row * cols + col] = isPointBlocked(center, obstacles, agentRadius) ? 1 : 0;
    }
  }
  return { cols, rows, cellSize, blocked };
}

function getNavGrid(
  obstacles: readonly OfficeObstacle[],
  cellSize: number,
  agentRadius: number,
): NavGrid {
  if (obstacles === OFFICE_OBSTACLES) {
    const key = `${cellSize}:${agentRadius}`;
    if (!cachedDefaultGrid || cachedDefaultGrid.key !== key) {
      cachedDefaultGrid = { key, grid: buildNavGrid(obstacles, cellSize, agentRadius) };
    }
    return cachedDefaultGrid.grid;
  }
  return buildNavGrid(obstacles, cellSize, agentRadius);
}

interface SegmentConstraints {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function cellCenter(grid: NavGrid, col: number, row: number): OfficePoint {
  return {
    x: OFFICE_BOUNDS.minX + (col + 0.5) * grid.cellSize,
    z: OFFICE_BOUNDS.minZ + (row + 0.5) * grid.cellSize,
  };
}

function nearestFreeCell(
  grid: NavGrid,
  point: OfficePoint,
  constraints: SegmentConstraints,
  obstacles: readonly OfficeObstacle[],
): number {
  const candidates: Array<{ index: number; distanceSq: number }> = [];
  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.cols; col += 1) {
      const index = row * grid.cols + col;
      if (grid.blocked[index]) continue;
      const center = cellCenter(grid, col, row);
      if (
        center.x < constraints.minX - 1e-9 ||
        center.x > constraints.maxX + 1e-9 ||
        center.z < constraints.minZ - 1e-9 ||
        center.z > constraints.maxZ + 1e-9
      ) {
        continue;
      }
      const distanceSq = (center.x - point.x) ** 2 + (center.z - point.z) ** 2;
      candidates.push({ index, distanceSq });
    }
  }
  if (candidates.length === 0) return -1;
  candidates.sort((a, b) => a.distanceSq - b.distanceSq);

  let bestIndex = candidates[0].index;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const candidate of candidates.slice(0, 48)) {
    const col = candidate.index % grid.cols;
    const row = Math.floor(candidate.index / grid.cols);
    const center = cellCenter(grid, col, row);
    const segmentPenalty = isSegmentFreeForSmoothing(point, center, obstacles, 0.02) ? 0 : 4;
    const score = Math.sqrt(candidate.distanceSq) + segmentPenalty;
    if (score < bestScore) {
      bestScore = score;
      bestIndex = candidate.index;
    }
  }
  return bestIndex;
}

/** A* su griglia 8-direzioni, senza taglio degli angoli in diagonale. */
function findGridPath(
  grid: NavGrid,
  from: OfficePoint,
  to: OfficePoint,
  constraints: SegmentConstraints,
  obstacles: readonly OfficeObstacle[],
): OfficePoint[] | null {
  const startIndex = nearestFreeCell(grid, from, constraints, obstacles);
  const goalIndex = nearestFreeCell(grid, to, constraints, obstacles);
  if (startIndex < 0 || goalIndex < 0) return null;

  const total = grid.cols * grid.rows;
  const gScore = new Float64Array(total).fill(Number.POSITIVE_INFINITY);
  const fScore = new Float64Array(total).fill(Number.POSITIVE_INFINITY);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);

  const goalCol = goalIndex % grid.cols;
  const goalRow = Math.floor(goalIndex / grid.cols);
  const heuristic = (index: number): number => {
    const col = index % grid.cols;
    const row = Math.floor(index / grid.cols);
    return Math.hypot(col - goalCol, row - goalRow) * grid.cellSize;
  };

  const heap: number[] = [];
  const heapPush = (index: number) => {
    heap.push(index);
    let child = heap.length - 1;
    while (child > 0) {
      const parent = Math.floor((child - 1) / 2);
      if (fScore[heap[parent]] <= fScore[heap[child]]) break;
      [heap[parent], heap[child]] = [heap[child], heap[parent]];
      child = parent;
    }
  };
  const heapPop = (): number => {
    const top = heap[0];
    const last = heap.pop() as number;
    if (heap.length > 0) {
      heap[0] = last;
      let parent = 0;
      for (;;) {
        const left = parent * 2 + 1;
        const right = left + 1;
        let smallest = parent;
        if (left < heap.length && fScore[heap[left]] < fScore[heap[smallest]]) smallest = left;
        if (right < heap.length && fScore[heap[right]] < fScore[heap[smallest]]) smallest = right;
        if (smallest === parent) break;
        [heap[parent], heap[smallest]] = [heap[smallest], heap[parent]];
        parent = smallest;
      }
    }
    return top;
  };

  gScore[startIndex] = 0;
  fScore[startIndex] = heuristic(startIndex);
  heapPush(startIndex);

  const directions: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];

  while (heap.length > 0) {
    const current = heapPop();
    if (closed[current]) continue;
    if (current === goalIndex) break;
    closed[current] = 1;

    const col = current % grid.cols;
    const row = Math.floor(current / grid.cols);
    for (const [dc, dr] of directions) {
      const nextCol = col + dc;
      const nextRow = row + dr;
      if (nextCol < 0 || nextCol >= grid.cols || nextRow < 0 || nextRow >= grid.rows) continue;
      const nextIndex = nextRow * grid.cols + nextCol;
      if (grid.blocked[nextIndex] || closed[nextIndex]) continue;
      const center = cellCenter(grid, nextCol, nextRow);
      if (
        center.x < constraints.minX - 1e-9 ||
        center.x > constraints.maxX + 1e-9 ||
        center.z < constraints.minZ - 1e-9 ||
        center.z > constraints.maxZ + 1e-9
      ) {
        continue;
      }
      // Niente diagonali che tagliano l'angolo di un ostacolo.
      if (dc !== 0 && dr !== 0) {
        const sideA = row * grid.cols + nextCol;
        const sideB = nextRow * grid.cols + col;
        if (grid.blocked[sideA] || grid.blocked[sideB]) continue;
      }
      const stepCost = Math.hypot(dc, dr) * grid.cellSize;
      const tentative = gScore[current] + stepCost;
      if (tentative < gScore[nextIndex]) {
        cameFrom[nextIndex] = current;
        gScore[nextIndex] = tentative;
        fScore[nextIndex] = tentative + heuristic(nextIndex);
        heapPush(nextIndex);
      }
    }
  }

  if (!Number.isFinite(gScore[goalIndex])) return null;

  const indices: number[] = [];
  let cursor = goalIndex;
  while (cursor !== -1) {
    indices.push(cursor);
    if (cursor === startIndex) break;
    cursor = cameFrom[cursor];
  }
  indices.reverse();
  return indices.map((index) =>
    cellCenter(grid, index % grid.cols, Math.floor(index / grid.cols)),
  );
}

type OfficeSide = 'west' | 'east' | 'spine';

function officeSide(point: OfficePoint): OfficeSide {
  if (point.x < -1.14) return 'west';
  if (point.x > 1.14) return 'east';
  return 'spine';
}

function spinePoint(z: number): OfficePoint {
  return { x: SPINE_X, z: clampNumber(z, SPINE_Z_RANGE.min, SPINE_Z_RANGE.max) };
}

/**
 * Porte obbligatorie:
 * - nord <-> sud: sempre dal centro porta (0, 1.6);
 * - lounge/academy: sempre dal corridoio spine x=0, z in [3.4, 10.8].
 */
function mandatoryWaypoints(from: OfficePoint, to: OfficePoint): OfficePoint[] {
  const epsilon = 0.001;
  const fromNorth = from.z < DIVIDER_Z - epsilon;
  const toNorth = to.z < DIVIDER_Z - epsilon;
  const fromSouth = from.z > DIVIDER_Z + epsilon;
  const toSouth = to.z > DIVIDER_Z + epsilon;
  const fromSide = officeSide(from);
  const toSide = officeSide(to);
  const points: OfficePoint[] = [];

  if ((fromNorth && toSouth) || (fromSouth && toNorth)) {
    if (fromSouth && fromSide !== 'spine') points.push(spinePoint(from.z));
    points.push({ ...CENTRAL_DOOR });
    if (toSouth && toSide !== 'spine') points.push(spinePoint(to.z));
    return points;
  }

  if (fromSouth && toSouth) {
    if (
      (fromSide === 'west' && toSide === 'east') ||
      (fromSide === 'east' && toSide === 'west')
    ) {
      points.push(spinePoint(from.z), spinePoint(to.z));
    } else if (fromSide !== 'spine' && toSide === 'spine') {
      if (to.z < SPINE_Z_RANGE.min || to.z > SPINE_Z_RANGE.max) points.push(spinePoint(from.z));
    } else if (fromSide === 'spine' && toSide !== 'spine') {
      if (from.z < SPINE_Z_RANGE.min || from.z > SPINE_Z_RANGE.max) points.push(spinePoint(to.z));
    }
    return points;
  }

  // Partenza/arrivo sul divider verso una stanza sud: entra dalla spine.
  if (fromSouth && fromSide !== 'spine' && !toNorth && !toSouth) {
    points.push(spinePoint(from.z), { ...CENTRAL_DOOR });
  } else if (toSouth && toSide !== 'spine' && !fromNorth && !fromSouth) {
    points.push({ ...CENTRAL_DOOR }, spinePoint(to.z));
  }
  return points;
}

function segmentConstraints(from: OfficePoint, to: OfficePoint): SegmentConstraints {
  const constraints: SegmentConstraints = { ...OFFICE_BOUNDS };
  if (from.z <= DIVIDER_Z + 1e-9 && to.z <= DIVIDER_Z + 1e-9) {
    constraints.maxZ = DIVIDER_Z;
  }
  if (from.z >= DIVIDER_Z - 1e-9 && to.z >= DIVIDER_Z - 1e-9) {
    constraints.minZ = DIVIDER_Z;
  }
  const westToSpineOrWest =
    (from.x < -1.14 && to.x <= 0.01) || (from.x <= 0.01 && to.x < -1.14);
  const eastToSpineOrEast =
    (from.x > 1.14 && to.x >= -0.01) || (from.x >= -0.01 && to.x > 1.14);
  if (westToSpineOrWest) constraints.maxX = 0.2;
  if (eastToSpineOrEast) constraints.minX = -0.2;
  return constraints;
}

export interface FindOfficePathOptions {
  obstacles?: readonly OfficeObstacle[];
  cellSize?: number;
  agentRadius?: number;
  includeStart?: boolean;
  /** Default true. Disattivarlo rimuove le porte obbligatorie (solo test/debug). */
  mandatoryDoors?: boolean;
}

/**
 * Percorso completo (partenza e arrivo inclusi) calcolato con A* sulla
 * griglia degli ostacoli, spezzato alle porte obbligatorie e poi lisciato
 * solo lungo segmenti liberi. Ritorna [] se non esiste un percorso.
 */
export function findOfficePath(
  fromInput: OfficePoint,
  toInput: OfficePoint,
  options: FindOfficePathOptions = {},
): OfficePoint[] {
  const from = normalizePoint(fromInput);
  const to = normalizePoint(toInput);
  const obstacles = options.obstacles ?? OFFICE_OBSTACLES;
  const cellSize = clampNumber(finiteOr(options.cellSize, 0.25), 0.1, 1);
  const agentRadius = clampNumber(finiteOr(options.agentRadius, 0.22), 0, 0.6);
  const grid = getNavGrid(obstacles, cellSize, agentRadius);

  const mandatory = options.mandatoryDoors === false ? [] : mandatoryWaypoints(from, to);
  const anchors: OfficePoint[] = [from];
  for (const point of [...mandatory, to]) {
    const last = anchors[anchors.length - 1];
    if (Math.hypot(last.x - point.x, last.z - point.z) > 1e-7) anchors.push(point);
  }

  const path: OfficePoint[] = [];
  for (let i = 0; i < anchors.length - 1; i += 1) {
    const segmentFrom = anchors[i];
    const segmentTo = anchors[i + 1];
    const gridPath = findGridPath(
      grid,
      segmentFrom,
      segmentTo,
      segmentConstraints(segmentFrom, segmentTo),
      obstacles,
    );
    if (!gridPath) return [];

    const rawSegment = smoothOfficePath([segmentFrom, ...gridPath, segmentTo], obstacles);
    for (const point of rawSegment) {
      const last = path[path.length - 1];
      if (!last || Math.hypot(last.x - point.x, last.z - point.z) > 1e-7) {
        path.push(point);
      }
    }
  }

  if (options.includeStart === false && path.length > 1) return path.slice(1);
  return path;
}

export const buildOfficePath = findOfficePath;
export const findPath = findOfficePath;
export const routeOfficeAgent = findOfficePath;

/* -------------------------------------------------------------------------- */
/* Collision avoidance laterale                                                */
/* -------------------------------------------------------------------------- */

export interface AgentMotionState {
  id?: string;
  x: number;
  z: number;
  vx?: number;
  vz?: number;
  velocity?: { x: number; z: number };
  radius?: number;
}

export interface SeparateAgentsOptions {
  minDistance?: number;
  radius?: number;
  iterations?: number;
  /** Se fornito, la correzione di velocità è offset/dt (con tetto). */
  dt?: number;
  maxVelocityAdjustment?: number;
}

export type SeparatedAgent<T extends AgentMotionState = AgentMotionState> = T & {
  x: number;
  z: number;
  vx: number;
  vz: number;
  offsetX: number;
  offsetZ: number;
  lateralOffset: number;
  separated: boolean;
};

/**
 * Separazione laterale: quando due agenti sono troppo vicini vengono spostati
 * perpendicolarmente alla direzione di marcia (uno a sinistra, uno a destra),
 * senza frenare/avanzare lungo la traiettoria. Non muta l'input.
 */
export function separateAgents<T extends AgentMotionState>(
  agents: readonly T[],
  options: SeparateAgentsOptions = {},
): Array<SeparatedAgent<T>> {
  const iterations = Math.max(1, Math.floor(finiteOr(options.iterations, 4)));
  const positions = agents.map((agent) => ({
    x: finiteOr(agent.x, 0),
    z: finiteOr(agent.z, 0),
  }));
  const velocities = agents.map((agent) => ({
    x: finiteOr(agent.vx ?? agent.velocity?.x, 0),
    z: finiteOr(agent.vz ?? agent.velocity?.z, 0),
  }));

  for (let iteration = 0; iteration < iterations; iteration += 1) {
    for (let i = 0; i < agents.length; i += 1) {
      for (let j = i + 1; j < agents.length; j += 1) {
        const radiusI = finiteOr(agents[i].radius ?? options.radius, 0.36);
        const radiusJ = finiteOr(agents[j].radius ?? options.radius, 0.36);
        const minDistance = Math.max(
          0.01,
          finiteOr(options.minDistance, radiusI + radiusJ),
        );
        const relX = positions[i].x - positions[j].x;
        const relZ = positions[i].z - positions[j].z;
        const distance = Math.hypot(relX, relZ);
        if (distance >= minDistance) continue;

        let forwardX = velocities[i].x + velocities[j].x;
        let forwardZ = velocities[i].z + velocities[j].z;
        if (Math.hypot(forwardX, forwardZ) < 1e-6) {
          forwardX = velocities[i].x;
          forwardZ = velocities[i].z;
        }
        if (Math.hypot(forwardX, forwardZ) < 1e-6) {
          if (distance > 1e-6) {
            forwardX = relX;
            forwardZ = relZ;
          } else {
            forwardX = 1;
            forwardZ = 0;
          }
        }
        const forwardLength = Math.hypot(forwardX, forwardZ);
        forwardX /= forwardLength;
        forwardZ /= forwardLength;
        const lateralX = -forwardZ;
        const lateralZ = forwardX;

        const longitudinal = relX * forwardX + relZ * forwardZ;
        const lateralSeparation = relX * lateralX + relZ * lateralZ;
        const neededLateral = Math.sqrt(
          Math.max(minDistance * minDistance - longitudinal * longitudinal, 0.0001),
        );
        const sign = lateralSeparation > 1e-6 ? 1 : lateralSeparation < -1e-6 ? -1 : 1;
        const delta = Math.min(
          minDistance / 2,
          Math.max(0, (neededLateral - Math.abs(lateralSeparation)) / 2),
        );
        if (delta <= 1e-9) continue;

        positions[i].x += lateralX * sign * delta;
        positions[i].z += lateralZ * sign * delta;
        positions[j].x -= lateralX * sign * delta;
        positions[j].z -= lateralZ * sign * delta;
      }
    }
  }

  return agents.map((agent, index) => {
    const offsetX = positions[index].x - finiteOr(agent.x, 0);
    const offsetZ = positions[index].z - finiteOr(agent.z, 0);
    const lateralOffset = Math.hypot(offsetX, offsetZ);
    const maxAdjustment = Math.max(0, finiteOr(options.maxVelocityAdjustment, 1.6));
    let adjustmentX = options.dt && options.dt > 0 ? offsetX / options.dt : offsetX * 1.8;
    let adjustmentZ = options.dt && options.dt > 0 ? offsetZ / options.dt : offsetZ * 1.8;
    const adjustmentLength = Math.hypot(adjustmentX, adjustmentZ);
    if (adjustmentLength > maxAdjustment && adjustmentLength > 1e-9) {
      adjustmentX *= maxAdjustment / adjustmentLength;
      adjustmentZ *= maxAdjustment / adjustmentLength;
    }
    return {
      ...agent,
      x: positions[index].x,
      z: positions[index].z,
      vx: velocities[index].x + adjustmentX,
      vz: velocities[index].z + adjustmentZ,
      offsetX,
      offsetZ,
      lateralOffset,
      separated: lateralOffset > 1e-6,
    };
  });
}

/* -------------------------------------------------------------------------- */
/* Motivazione trasparente da segnali veri                                     */
/* -------------------------------------------------------------------------- */

export type OwnerOrderInput = string | boolean | AgentDirective | null | undefined;

export interface AgentMotivationSignals {
  agentId?: string;
  /** PnL netto reale in euro (paper/demo dichiarato dal chiamante). */
  netPnl?: number;
  /** Drawdown in punti percentuali (es. 4 = 4%). */
  drawdown?: number;
  drawdownPct?: number;
  veto?: number | boolean;
  vetoCount?: number;
  errori?: number;
  errors?: number;
  studi?: number;
  studies?: number;
  studyCount?: number;
  ownerOrder?: OwnerOrderInput;
  loungeUnlocked?: boolean;
  loungeActivity?: LoungeActivity;
  measuredTrades?: number;
  currentZone?: OfficeZone;
  preferredZone?: OfficeZone;
  now?: string | number | Date;
}

function round1(value: number): number {
  return Math.round(clampNumber(value, 0, 100) * 10) / 10;
}

function countSignal(...values: Array<number | boolean | undefined>): number {
  for (const value of values) {
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, value);
  }
  return 0;
}

function ownerOrderText(order: OwnerOrderInput): string {
  if (!order) return '';
  if (order === true) return 'OWNER_ORDER';
  if (typeof order === 'string') return order.toUpperCase();
  return `${order.action} ${order.instruction}`.toUpperCase();
}

function chooseLoungeActivity(
  signals: AgentMotivationSignals,
  energia: number,
  stress: number,
  soddisfazione: number,
  desiderioLounge: number,
): LoungeActivity {
  if (signals.loungeActivity) return signals.loungeActivity;
  if (energia < 38) return 'divano';
  if (stress >= 68) return 'acquario';
  if (soddisfazione >= 72 && energia >= 55) return 'biliardo';
  if (desiderioLounge >= 82) return 'caffe';
  const seed = [...(signals.agentId ?? '')].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return seed % 2 === 0 ? 'conversazione' : 'cinema';
}

/**
 * Aggiorna la motivazione usando solo i segnali passati: PnL netto,
 * drawdown, veto, errori, studi, ordine del proprietario e sblocco lounge.
 * Nessun bonus nascosto: `drivers` e `reason` elencano gli input usati.
 * Lo stato precedente, se presente, smorza energia/concentrazione/stress/
 * soddisfazione/desiderio (70% nuovo, 30% precedente); il punteggio reale
 * non viene smorzato perché deve riflettere i segnali correnti.
 */
export function computeAgentMotivation(
  signals: AgentMotivationSignals = {},
  previous?: AgentMotivationState | null,
): AgentMotivationState {
  const netPnl = finiteOr(signals.netPnl, 0);
  const drawdown = Math.max(0, finiteOr(signals.drawdownPct ?? signals.drawdown, 0));
  const veto = countSignal(signals.veto, signals.vetoCount);
  const errori = countSignal(signals.errori, signals.errors);
  const studi = countSignal(signals.studi, signals.studies, signals.studyCount);
  const loungeUnlocked = signals.loungeUnlocked === true;
  const orderText = ownerOrderText(signals.ownerOrder);
  const hasOwnerOrder = orderText.length > 0;
  const orderWantsLounge = /LOUNGE|PAUSA|COFFEE|CAFFE|DIVANO|BILIARDO|ACQUARIO/.test(orderText);
  const orderWantsStudy = /STUDY|STUDIO|BIBLIOTECA/.test(orderText);
  const orderWantsMeeting = /MEETING|RIUNIONE/.test(orderText);
  const orderWantsMarket = /MARKET|MERCAT/.test(orderText);
  const orderWantsDesk = /SIT|STAND|SEDUT|SCRIVANIA|WAVE|SALUTA/.test(orderText);

  const pnlSignal = Math.tanh(netPnl / 30);
  const studySignal = Math.sqrt(studi);

  let energia =
    64 +
    pnlSignal * 8 -
    drawdown * 1.2 -
    errori * 3 -
    studySignal * 2.2 -
    veto * 0.8 +
    (loungeUnlocked ? 3 : 0) +
    (hasOwnerOrder && !orderWantsLounge ? 4 : 0);
  let concentrazione =
    58 +
    studySignal * 4 +
    pnlSignal * 6 -
    drawdown * 2 -
    errori * 5 -
    veto * 0.7 +
    (hasOwnerOrder && !orderWantsLounge ? 12 : 0);
  let stress =
    34 -
    pnlSignal * 14 +
    drawdown * 4 +
    errori * 6 +
    veto * 2.5 +
    studySignal * 1.5 -
    (loungeUnlocked ? 4 : 0);
  let soddisfazione =
    50 +
    pnlSignal * 30 -
    drawdown * 2.5 -
    errori * 4 -
    veto * 1.5 +
    studySignal * 2 +
    (loungeUnlocked ? 6 : 0);

  energia = clampNumber(energia, 0, 100);
  concentrazione = clampNumber(concentrazione, 0, 100);
  stress = clampNumber(stress, 0, 100);
  soddisfazione = clampNumber(soddisfazione, 0, 100);

  let desiderioLounge =
    24 +
    stress * 0.42 +
    (100 - energia) * 0.22 +
    soddisfazione * 0.16 +
    Math.max(0, pnlSignal) * 12 +
    (loungeUnlocked ? 8 : 0) -
    (hasOwnerOrder && !orderWantsLounge ? 22 : 0) +
    (orderWantsLounge ? 25 : 0);
  desiderioLounge = clampNumber(desiderioLounge, 0, 100);

  if (previous) {
    energia = energia * 0.7 + clampNumber(previous.energia, 0, 100) * 0.3;
    concentrazione = concentrazione * 0.7 + clampNumber(previous.concentrazione, 0, 100) * 0.3;
    stress = stress * 0.7 + clampNumber(previous.stress, 0, 100) * 0.3;
    soddisfazione = soddisfazione * 0.7 + clampNumber(previous.soddisfazione, 0, 100) * 0.3;
    desiderioLounge = desiderioLounge * 0.7 + clampNumber(previous.desiderioLounge, 0, 100) * 0.3;
  }

  const punteggioReale = round1(
    50 +
      pnlSignal * 30 -
      Math.min(25, drawdown * 3) -
      Math.min(15, errori * 4) -
      Math.min(10, veto * 1.5) +
      Math.min(10, studySignal * 2),
  );

  const drivers = [
    `PnL netto ${netPnl >= 0 ? '+' : ''}${netPnl.toFixed(2)} €`,
    `drawdown ${drawdown.toFixed(1)}%`,
    `veto ${veto}`,
    `errori ${errori}`,
    `studi ${studi}`,
    loungeUnlocked ? 'lounge sbloccata' : 'lounge bloccata',
  ];
  if (hasOwnerOrder) drivers.push(`ordine proprietario: ${orderText}`);
  if (signals.measuredTrades === 0) {
    drivers.push('nessun trade misurato: punteggio reale senza prova di profitto');
  }

  let attivitaScelta: AgentChosenActivity = 'scrivania';
  let nextZone: OfficeZone = 'scrivanie';
  let loungeActivity: LoungeActivity | null = null;
  let decision: string;

  if (orderWantsLounge && !loungeUnlocked) {
    attivitaScelta = 'attesa';
    nextZone = 'scrivanie';
    decision = 'Ordine lounge ricevuto ma lounge bloccata: resta alle scrivanie finché non è sbloccata da profitti verificati.';
  } else if (orderWantsLounge && loungeUnlocked) {
    loungeActivity = chooseLoungeActivity(signals, energia, stress, soddisfazione, desiderioLounge);
    attivitaScelta = loungeActivity;
    nextZone = 'profit_lounge';
    decision = `Ordine proprietario e lounge sbloccata: attività lounge ${loungeActivity}.`;
  } else if (orderWantsStudy) {
    attivitaScelta = 'studio';
    nextZone = 'biblioteca';
    decision = 'Ordine proprietario di studio: va in biblioteca/academy.';
  } else if (orderWantsMeeting) {
    attivitaScelta = 'riunione';
    nextZone = 'riunioni';
    decision = 'Ordine proprietario di riunione.';
  } else if (orderWantsMarket) {
    attivitaScelta = 'mercati';
    nextZone = 'mercati';
    decision = 'Ordine proprietario verso il muro mercati.';
  } else if (orderWantsDesk || hasOwnerOrder) {
    attivitaScelta = 'scrivania';
    nextZone = 'scrivanie';
    decision = 'Ordine proprietario attivo: resta al lavoro alle scrivanie.';
  } else if (loungeUnlocked && desiderioLounge >= 55) {
    loungeActivity = chooseLoungeActivity(signals, energia, stress, soddisfazione, desiderioLounge);
    attivitaScelta = loungeActivity;
    nextZone = 'profit_lounge';
    decision = `Desiderio lounge ${round1(desiderioLounge)}/100 e lounge sbloccata: attività ${loungeActivity}.`;
  } else if (errori >= 2 || stress >= 78 || energia <= 25) {
    attivitaScelta = 'studio';
    nextZone = 'biblioteca';
    decision = 'Errori/stress/fatica alti: revisione e studio prima di nuove decisioni.';
  } else if (veto >= 3) {
    attivitaScelta = 'riunione';
    nextZone = 'riunioni';
    decision = 'Veto ripetuti: confronto in riunione prima di riproporre.';
  } else {
    decision = loungeUnlocked
      ? 'Desiderio lounge sotto soglia: continua il lavoro alle scrivanie.'
      : 'Lounge bloccata: continua il lavoro alle scrivanie.';
  }

  const updatedAt =
    signals.now instanceof Date
      ? signals.now.toISOString()
      : typeof signals.now === 'number'
        ? new Date(signals.now).toISOString()
        : typeof signals.now === 'string'
          ? signals.now
          : new Date().toISOString();

  const state: AgentMotivationState = {
    energia: round1(energia),
    concentrazione: round1(concentrazione),
    stress: round1(stress),
    soddisfazione: round1(soddisfazione),
    punteggioReale,
    desiderioLounge: round1(desiderioLounge),
    attivitaScelta,
    loungeActivity,
    reason: `${decision} Segnali: ${drivers.join('; ')}.`,
    nextZone,
    drivers,
    updatedAt,
  };
  state.energy = state.energia;
  state.concentration = state.concentrazione;
  state.satisfaction = state.soddisfazione;
  state.realScore = state.punteggioReale;
  state.loungeDesire = state.desiderioLounge;
  state.chosenActivity = state.attivitaScelta;
  return state;
}

export function updateAgentMotivation(
  previous: AgentMotivationState | null | undefined,
  signals: AgentMotivationSignals = {},
): AgentMotivationState {
  return computeAgentMotivation(signals, previous);
}

export const deriveAgentMotivation = computeAgentMotivation;

/* -------------------------------------------------------------------------- */
/* Server-Sent Events                                                          */
/* -------------------------------------------------------------------------- */

export interface FormatSseEventOptions {
  id?: string;
  retry?: number;
}

function sanitizeSseField(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

/**
 * Formatta un evento SSE completo (`id`/`event`/`retry`/`data` + riga vuota).
 * Accetta un LiveFeedEvent, oppure nome evento + payload separati.
 * Le stringhe multilinea diventano più righe `data:` come richiede SSE.
 */
export function formatSseEvent(
  event: LiveFeedEvent | string,
  data?: unknown,
  options: FormatSseEventOptions = {},
): string {
  let eventName = 'message';
  let payload: unknown = data;
  let id = options.id;
  let retry = options.retry;

  if (typeof event === 'string') {
    eventName = event;
    if (payload === undefined) payload = { type: event };
  } else {
    eventName = event.type ?? event.event ?? 'message';
    id = id ?? event.id;
    retry = retry ?? event.retry;
    if (payload === undefined) {
      payload = event.data !== undefined ? event.data : event.payload !== undefined ? event.payload : event;
    }
  }

  const lines: string[] = [];
  if (id !== undefined && sanitizeSseField(String(id)).length > 0) {
    lines.push(`id: ${sanitizeSseField(String(id))}`);
  }
  const cleanEventName = sanitizeSseField(eventName);
  if (cleanEventName.length > 0 && cleanEventName !== 'message') {
    lines.push(`event: ${cleanEventName}`);
  }
  if (typeof retry === 'number' && Number.isFinite(retry) && retry >= 0) {
    lines.push(`retry: ${Math.floor(retry)}`);
  }

  let dataText: string;
  if (typeof payload === 'string') {
    dataText = payload;
  } else {
    try {
      dataText = JSON.stringify(payload === undefined ? null : payload) ?? 'null';
    } catch {
      dataText = JSON.stringify({ error: 'payload non serializzabile' });
    }
  }
  for (const line of dataText.split(/\r\n|\r|\n/)) {
    lines.push(`data: ${line}`);
  }
  return `${lines.join('\n')}\n\n`;
}

export const formatServerSentEvent = formatSseEvent;
