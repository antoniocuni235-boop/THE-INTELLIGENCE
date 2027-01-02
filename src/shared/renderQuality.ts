// Nexus render quality rules (Unreal/Unity mobile advice applied to web):
// - ONE dynamic light (the sun); everything else is baked/fake: hemisphere
//   ambient + a reflection probe (cubemap) baked ONCE, zero per-frame cost.
// - Texture budget: 4K sources are reduced to 1K on phone, 2K on PC.
// - Adaptive quality: target 30 FPS phone / 60 FPS PC, step down pixel
//   ratio + shadows when below target, step back up when there is headroom.
// - Foot IK: two-bone solver so shoes plant on stairs/slopes, no floating
//   or sinking into the floor.
// - NPC behaviour tree selector: task state decides work/talk/read/walk.
export interface QualityProfile {
  pixelRatioCap: number;
  shadowMapSize: number;
  textureMax: number;
  targetFps: number;
  dynamicLights: number;
  antialias: boolean;
}
export function qualityProfile(mobile: boolean): QualityProfile {
  return mobile
    ? { pixelRatioCap: 1, shadowMapSize: 1024, textureMax: 1024, targetFps: 30, dynamicLights: 1, antialias: true }
    : { pixelRatioCap: 1.35, shadowMapSize: 2048, textureMax: 2048, targetFps: 60, dynamicLights: 1, antialias: true };
}
/** Tier 0 = full, 1 = pixelRatio 1, 2 = pixelRatio 0.75 + shadows off. */
export function nextQualityTier(tier: number, fps: number, targetFps: number): number {
  if (fps < targetFps * 0.8 && tier < 2) return tier + 1;
  if (fps > targetFps * 0.97 && tier > 0) return tier - 1;
  return tier;
}
export function pixelRatioForTier(tier: number, cap: number): number {
  // Mobile cap 1: tier veri 1 -> 0.85 -> 0.7 (prima tier1 = tier0, inutile).
  return tier === 0 ? cap : tier === 1 ? Math.min(0.85, cap) : 0.7;
}
/**
 * Two-bone IK (thigh l1, shin l2) for a foot target at distance `dist`
 * from the hip. Returns hip pitch and knee bend (radians, knee >= 0).
 * Distance is clamped so the leg never hyperextends or folds through.
 */
export function twoBoneIK(l1: number, l2: number, dist: number): { hip: number; knee: number } {
  const d = Math.min(Math.max(dist, Math.abs(l1 - l2) + 0.01), l1 + l2 - 0.005);
  const cosKnee = (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2);
  const knee = Math.PI - Math.acos(Math.min(1, Math.max(-1, cosKnee)));
  const cosHip = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const hip = Math.acos(Math.min(1, Math.max(-1, cosHip)));
  return { hip, knee };
}
/**
 * Foot plant correction: how much to lift/bend for a foot whose ground is
 * `groundDelta` metres above (+) or below (-) the body ground. Clamped to
 * one stair rise so a data glitch never launches the shoe.
 */
export function footPlantLift(groundDelta: number): number {
  return Math.min(0.19, Math.max(-0.19, groundDelta));
}
export type FloorSurface = 'marmo' | 'legno' | 'scale';
/** Surface under the owner (Nexus solo piano terra: marmo quota 0). */
export function surfaceAt(groundY: number, onStairs: boolean): FloorSurface {
  if (onStairs) return 'scale';
  return groundY > 1 ? 'legno' : 'marmo';
}
export type NpcAction = 'lavora-pc' | 'parla' | 'legge' | 'cammina' | 'pausa';
/**
 * Behaviour tree (selector, top = highest priority), same shape as an
 * Unreal/Unity Behavior Tree: real task first, then dialogue, then study,
 * then patrol, else idle pause. LLM dialogue stays on the server (cloud),
 * never a model inside the phone.
 */
export function npcBehavior(input: {
  taskRunning: boolean; inDialogue: boolean; studying: boolean; patrolSlot: boolean;
}): NpcAction {
  if (input.taskRunning) return 'lavora-pc';
  if (input.inDialogue) return 'parla';
  if (input.studying) return 'legge';
  if (input.patrolSlot) return 'cammina';
  return 'pausa';
}
