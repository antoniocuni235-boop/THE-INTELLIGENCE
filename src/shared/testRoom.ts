// Nexus "stanza test" rules: start small before the whole city.
// One room, one glass window, one puddle, one lamp, three steps and the
// owner walking. This is the FPS/asset proving ground for web, Unity URP
// and Unreal Engine 5: if this room is not fluid on the phone, the full
// Nexus hall will not be fluid either.
export const TEST_ROOM = {
  widthM: 8,
  depthM: 6,
  heightM: 3.2,
  window: { widthM: 3.6, heightM: 1.8, sillM: 0.75 },
  puddle: { widthM: 2.4, depthM: 1.35 },
  steps: { count: 3, riseM: 0.175, treadM: 0.3, widthM: 1.25 },
  dynamicLights: 1,
  reflectionProbes: 1,
} as const;

/** Private Trading Suite layout: chair, seated camera, monitors (metres). */
export const PRIVATE_SUITE = {
  chair: { x: 0, z: -1.18 },
  seatedCamera: { x: 0, y: 1.28, z: -1.12 },
  monitorZ: -2.3,
  deskTopY: 0.76,
} as const;

export interface AssetBudget {
  maxDrawCalls: number;
  maxTriangles: number;
  textureMaxPx: number;
  dynamicLights: number;
  shadowMapPx: number;
}

/** Hard budgets. Sources may be 4K; the phone build must ship 1K. */
export function testRoomBudget(mobile: boolean): AssetBudget {
  return mobile
    ? { maxDrawCalls: 150, maxTriangles: 60_000, textureMaxPx: 1024, dynamicLights: 1, shadowMapPx: 1024 }
    : { maxDrawCalls: 170, maxTriangles: 420_000, textureMaxPx: 2048, dynamicLights: 1, shadowMapPx: 2048 };
}

export interface FrameStats {
  samples: number;
  avgFps: number;
  p95FrameMs: number;
  onePercentLowFps: number;
  worstFrameMs: number;
}

/** Frame-time statistics from raw milliseconds. Empty input stays honest. */
export function frameStats(frameMs: readonly number[]): FrameStats {
  const clean = frameMs.filter((v) => Number.isFinite(v) && v > 0 && v < 1000);
  if (!clean.length) return { samples: 0, avgFps: 0, p95FrameMs: 0, onePercentLowFps: 0, worstFrameMs: 0 };
  const sorted = [...clean].sort((a, b) => a - b);
  const avgMs = clean.reduce((a, b) => a + b, 0) / clean.length;
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  const worstCount = Math.max(1, Math.ceil(sorted.length * 0.01));
  const worstAvgMs = sorted.slice(-worstCount).reduce((a, b) => a + b, 0) / worstCount;
  return {
    samples: clean.length,
    avgFps: 1000 / avgMs,
    p95FrameMs: p95,
    onePercentLowFps: 1000 / worstAvgMs,
    worstFrameMs: sorted[sorted.length - 1],
  };
}

export type FpsVerdict = 'PASS' | 'MARGINAL' | 'FAIL' | 'NO-DATA';

/**
 * Phone pass = stable 30 FPS, not a lucky average: average at target and
 * the worst 1% still playable. PC pass = stable 60 FPS by the same rule.
 */
export function fpsVerdict(stats: FrameStats, targetFps: number): FpsVerdict {
  if (stats.samples < 120) return 'NO-DATA';
  if (stats.avgFps >= targetFps && stats.onePercentLowFps >= targetFps * 0.72) return 'PASS';
  if (stats.avgFps >= targetFps * 0.82 && stats.onePercentLowFps >= targetFps * 0.55) return 'MARGINAL';
  return 'FAIL';
}

/** Ground height inside the test room: floor 0, three real steps, landing. */
export function testRoomGroundY(x: number, z: number): number {
  const { steps } = TEST_ROOM;
  const stairLeft = 2.15;
  const stairRight = stairLeft + steps.widthM;
  const stairFrontZ = -1.15;
  if (x < stairLeft || x > stairRight) return 0;
  const depthIntoStairs = stairFrontZ - z;
  if (depthIntoStairs < 0) return 0;
  const stepIndex = Math.min(steps.count, Math.floor(depthIntoStairs / steps.treadM) + 1);
  return stepIndex * steps.riseM;
}
