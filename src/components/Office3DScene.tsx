import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RotateCcw, Eye, EyeOff, Volume2, VolumeX, Crosshair } from 'lucide-react';
import type {
  Agent,
  AgentDialogue,
  MarketSnapshot,
  NewsItem,
  PaperTrade,
  ProfitLoungeStatus,
  StudyRecord,
  AgentWorkTask,
} from '../shared/types';
import {
  buildBacklitBookshelf,
  buildCeilingLightRig,
  buildGlassDoorway,
  buildProfessionalWorkstation,
  buildBilliardPoolTable,
  buildBistroTableSet,
  buildCurvedSectionalSofa,
  buildExecutiveChair,
  buildGoldCrownMesh,
  buildHolographicEarthGlobe,
  buildNightCitySkyline,
  buildPanoramicAquarium,
  buildPottedTropicalPlant,
  drawCandlestickWall,
  drawCinemaScreen,
  drawMonitorAppScreen,
  drawMt5LogoWall,
  drawResearchMatrixWall,
  drawWorldMapWall,
  makeBrainWallTexture,
  makeDarkMarbleTexture,
  makeFeatureQuotesTexture,
  makeGoldWallSignTexture,
  makeMarbleBumpTexture,
  makeGlowGradientTexture,
  makePlushRugTexture,
  makeResearchWhiteboardTexture,
  makeWallPanelTexture,
  type MonitorAppKind,
} from './office3dBuilders';
import { describeAgentWorkstationTool } from '../shared/ragEngine';
import { buildGrandHallPanorama, drawAgentWorkScreen } from './grandHallScene';
import { officeAudio } from './officeAudio';
import { buildLivingCityCampus } from './livingCityArchitecture';
import { clampTooltip, estimateTooltipHeight, findOfficePath, isPointBlocked, separateAgents } from '../shared/liveRealism';
import { cinematicQualityProfile } from '../shared/cinematicQuality';
import {
  applyPbrSet,
  buildContactAo,
  buildDustField,
  buildOfficeEnvironment,
  buildSkyDome,
  CinematicGradeShader,
  getPbrTextureSet,
  type DustField,
} from './cinematic12';

interface Office3DSceneProps {
  agents: Agent[];
  markets: MarketSnapshot[];
  paperTrades: PaperTrade[];
  studies: StudyRecord[];
  workTasks?: AgentWorkTask[];
  agentDialogues: AgentDialogue[];
  news?: NewsItem[];
  activeMeetingSummary: string | null;
  mt5StatusLabel: string;
  mt5Connected?: boolean;
  mt5AccountMode?: string;
  activeStrategyLabel: string;
  paused: boolean;
  profitLounge?: ProfitLoungeStatus;
  killSwitchActive?: boolean;
  focusedAgentId?: string | null;
  onClearFocusAgent?: () => void;
  onSelectAgent: (agent: Agent) => void;
  fullHeight?: boolean;
}

type CameraPresetKey = 'overview' | 'trading_floor' | 'workstation' | 'profit_lounge' | 'research_academy' | 'exec_mt5';

interface CameraPreset {
  label: string;
  pos: [number, number, number];
  target: [number, number, number];
  fov?: number;
}

const CAMERA_PRESETS: Record<CameraPresetKey, CameraPreset> = {
  overview: { label: 'Grand Hall Panorama', pos: [7.5, 27, 43], target: [0, 0.2, 1.5] },
  trading_floor: { label: 'Trading Floor', pos: [0.0, 10.6, 8.8], target: [0.0, 1.4, -6.2] },
  workstation: { label: 'Postazione', pos: [-5.8, 2.35, -2.0], target: [-8.2, 1.15, -4.4] },
  profit_lounge: { label: 'Profit Lounge', pos: [-9.2, 8.2, 17.6], target: [-9.4, 0.9, 6.6] },
  research_academy: { label: 'Research Academy', pos: [9.4, 7.8, 16.8], target: [9.5, 1.2, 6.6] },
  exec_mt5: { label: 'MT5 & Executive', pos: [-11.0, 5.2, -0.4], target: [-12.0, 1.7, -7.8] },
};

/**
 * Portrait-phone framing is deliberately different from desktop: centred,
 * closer and wider, with the south terrace filling the foreground. Using the
 * desktop overview in portrait was what produced the tiny office, invasive
 * skyline, cut signs and the large black band underneath.
 */
const MOBILE_CAMERA_PRESETS: Record<CameraPresetKey, CameraPreset> = {
  overview: { label: 'Grand Hall Panorama', pos: [0, 24, 41], target: [0, 0.2, 2.2], fov: 56 },
  trading_floor: { label: 'Trading Floor', pos: [0, 11.8, 11.8], target: [0, 1.15, -5.4], fov: 50 },
  workstation: { label: 'Postazione', pos: [-4.9, 2.7, -1.2], target: [-8.0, 1.15, -4.5], fov: 48 },
  profit_lounge: { label: 'Profit Lounge', pos: [-8.9, 8.8, 18.2], target: [-9.3, 0.75, 6.3], fov: 50 },
  research_academy: { label: 'Research Academy', pos: [9.1, 8.6, 18.0], target: [9.5, 1.0, 6.4], fov: 50 },
  exec_mt5: { label: 'MT5 & Executive', pos: [-8.8, 6.4, 3.8], target: [-12.0, 1.6, -7.6], fov: 50 },
};

function cameraPresetFor(key: CameraPresetKey, portraitMobile: boolean): CameraPreset {
  return portraitMobile ? MOBILE_CAMERA_PRESETS[key] : CAMERA_PRESETS[key];
}

/** One scripted camera move (intro or preset). Always copied per flight:
 *  mutating a CAMERA_PRESETS entry would make the second use jump-cut. */
interface CameraFlight {
  pos: [number, number, number];
  target: [number, number, number];
  duration?: number;
  arc?: number;
  curve?: number;
  toFov?: number;
  fromPos?: THREE.Vector3;
  fromTarget?: THREE.Vector3;
  fromFov?: number;
  sideVec?: THREE.Vector3;
  t?: number;
}

const BASE_FOV = 35;

/**
 * Honest measured paper PnL for a label. `measuredPnl` is only credited by
 * the server when a PAPER trade closes, so 0 measured trades means
 * NON PROVATO — never a fake "0,00 €" result. The same closed-trade PnL is
 * credited in full to each approving agent, so values must not be summed
 * across agents (stated in the hover/focus detail).
 */
function measuredPaperPnl(ag: Agent): { label: string; tone: 'pos' | 'neg' | 'none'; detail: string } {
  const trades = Number.isFinite(ag.measuredTrades) ? Math.max(0, Math.floor(ag.measuredTrades)) : 0;
  if (trades === 0 || !Number.isFinite(ag.measuredPnl)) {
    return {
      label: 'PnL paper misurato: NON PROVATO · 0 chiusi',
      tone: 'none',
      detail: 'PnL paper: NON PROVATO — nessun trade paper chiuso attribuito a questo agente.',
    };
  }
  const eur = ag.measuredPnl.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const signed = ag.measuredPnl > 0 ? `+${eur}` : eur;
  return {
    label: `PnL paper misurato: ${signed} € · ${trades} chiusi`,
    tone: ag.measuredPnl > 0 ? 'pos' : ag.measuredPnl < 0 ? 'neg' : 'none',
    detail: `PnL paper misurato ${signed} € su ${trades} trade chiusi attribuiti (non sommare tra agenti: lo stesso trade è accreditato a più approvatori).`,
  };
}

function briefAgentTask(ag: Agent): string {
  if (ag.fired) return 'Licenziato — inattivo';
  if (ag.poweredOff) return 'Spento — inattivo';
  return ag.currentTask || 'In attesa di compito';
}

/**
 * Procedural floor roughness map (no external asset): polished slab fields
 * stay glossy, seams/veins read rougher, plus fine stone grain. Green
 * channel drives roughness, so bright = rough.
 */
function makeFloorRoughnessTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4d4d4d'; // ~0.30 base roughness on slab fields
  ctx.fillRect(0, 0, 512, 512);
  // Per-slab polish variation
  const slabGreys = ['#454545', '#565656', '#3f3f3f', '#505050'];
  for (let sy = 0; sy < 2; sy++) {
    for (let sx = 0; sx < 2; sx++) {
      ctx.fillStyle = slabGreys[(sx + sy * 2) % slabGreys.length];
      ctx.fillRect(sx * 256, sy * 256, 256, 256);
    }
  }
  // Fine mineral grain (deterministic pseudo-random, no Math.random flicker)
  for (let i = 0; i < 5200; i++) {
    const x = (i * 197 + ((i * i) % 89)) % 512;
    const y = (i * 311 + ((i * 37) % 71)) % 512;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(150,150,150,0.20)' : 'rgba(40,40,40,0.20)';
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  // Rougher veins
  ctx.lineCap = 'round';
  for (let v = 0; v < 20; v++) {
    ctx.strokeStyle = 'rgba(165,165,165,0.5)';
    ctx.lineWidth = 1 + (v % 3) * 0.7;
    ctx.beginPath();
    let x = (v * 83) % 512;
    let y = (v * 59) % 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 10; s++) {
      x += 30 + Math.sin(v * 1.7 + s) * 26;
      y += 20 + Math.cos(v + s * 1.3) * 24;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Rough grout seams between slabs
  ctx.strokeStyle = '#b4b4b4';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 256, 256);
  ctx.strokeRect(256, 0, 256, 256);
  ctx.strokeRect(0, 256, 256, 256);
  ctx.strokeRect(256, 256, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 4);
  return tex;
}

interface DeskSlot {
  x: number;
  z: number;
  rotY: number;
  appKind: MonitorAppKind;
}

// 30 dedicated workstation slots faithfully arranged across North Trading Floor (18) + Research Academy (12)
const DESK_SLOTS: DeskSlot[] = [
  // Left Trading Bank Row 1 (facing north MT5/Hero wall) — 4 desks
  { x: -10.8, z: -7.4, rotY: Math.PI, appKind: 'mt5' },
  { x: -8.2, z: -7.4, rotY: Math.PI, appKind: 'tradingview' },
  { x: -5.6, z: -7.4, rotY: Math.PI, appKind: 'mt5' },
  { x: -3.0, z: -7.4, rotY: Math.PI, appKind: 'news' },
  // Left Trading Bank Row 2 — 4 desks
  { x: -10.8, z: -4.4, rotY: Math.PI, appKind: 'tradingview' },
  { x: -8.2, z: -4.4, rotY: Math.PI, appKind: 'database' },
  { x: -5.6, z: -4.4, rotY: Math.PI, appKind: 'quant' },
  { x: -3.0, z: -4.4, rotY: Math.PI, appKind: 'mql5' },
  // Right Trading Bank Row 1 — 5 desks
  { x: 2.2, z: -7.4, rotY: Math.PI, appKind: 'tradingview' },
  { x: 4.8, z: -7.4, rotY: Math.PI, appKind: 'mt5' },
  { x: 7.4, z: -7.4, rotY: Math.PI, appKind: 'news' },
  { x: 10.0, z: -7.4, rotY: Math.PI, appKind: 'quant' },
  { x: 12.6, z: -7.4, rotY: Math.PI, appKind: 'database' },
  // Right Trading Bank Row 2 — 5 desks
  { x: 2.2, z: -4.0, rotY: Math.PI, appKind: 'mt5' },
  { x: 4.8, z: -4.0, rotY: Math.PI, appKind: 'tradingview' },
  { x: 7.4, z: -4.0, rotY: Math.PI, appKind: 'backtest' },
  { x: 10.0, z: -4.0, rotY: Math.PI, appKind: 'ai' },
  { x: 12.6, z: -4.0, rotY: Math.PI, appKind: 'mql5' },
  // Research Academy Pods surrounding Holographic Earth Globe (12 desks)
  { x: 5.2, z: 5.0, rotY: Math.PI * 0.72, appKind: 'ai' },
  { x: 5.2, z: 8.6, rotY: Math.PI * 0.28, appKind: 'quant' },
  { x: 13.8, z: 5.0, rotY: -Math.PI * 0.72, appKind: 'backtest' },
  { x: 13.8, z: 8.6, rotY: -Math.PI * 0.28, appKind: 'mql5' },
  { x: 7.4, z: 10.2, rotY: 0, appKind: 'quant' },
  { x: 11.6, z: 10.2, rotY: 0, appKind: 'ai' },
  { x: 3.4, z: 6.8, rotY: Math.PI / 2, appKind: 'tradingview' },
  { x: 15.6, z: 6.8, rotY: -Math.PI / 2, appKind: 'backtest' },
  { x: 6.4, z: 4.2, rotY: Math.PI * 0.85, appKind: 'mql5' },
  { x: 12.6, z: 4.2, rotY: -Math.PI * 0.85, appKind: 'tradingview' },
  { x: 4.4, z: 10.2, rotY: Math.PI * 0.15, appKind: 'ai' },
  { x: 14.6, z: 10.2, rotY: -Math.PI * 0.15, appKind: 'database' },
];

const PROFIT_LOUNGE_SPOTS: Array<{ x: number; z: number; rotY: number; seated: boolean; activity: string }> = [
  { x: -10.8, z: 5.2, rotY: 0, seated: true, activity: 'cinema' },
  { x: -9.2, z: 5.2, rotY: 0, seated: true, activity: 'divano' },
  { x: -12.0, z: 6.4, rotY: Math.PI / 2, seated: true, activity: 'conversazione' },
  { x: -8.2, z: 6.4, rotY: -Math.PI / 2, seated: true, activity: 'caffe' },
  { x: -15.4, z: 7.0, rotY: -Math.PI / 2, seated: false, activity: 'cinema' },
  { x: -12.4, z: 9.8, rotY: Math.PI / 2, seated: false, activity: 'biliardo' },
  { x: -8.4, z: 9.8, rotY: -Math.PI / 2, seated: false, activity: 'biliardo' },
  { x: -4.2, z: 8.8, rotY: Math.PI, seated: true, activity: 'caffe' },
  { x: -3.6, z: 5.2, rotY: Math.PI / 2, seated: false, activity: 'acquario' },
  { x: -6.2, z: 8.2, rotY: 0, seated: false, activity: 'conversazione' },
];

const EXEC_LOUNGE_SPOTS: Array<{ x: number; z: number; rotY: number; seated: boolean }> = [
  { x: -13.6, z: -0.6, rotY: Math.PI / 2, seated: true },
  { x: -11.4, z: -0.6, rotY: -Math.PI / 2, seated: true },
  { x: -13.2, z: -3.2, rotY: Math.PI / 4, seated: false },
  { x: -14.8, z: -5.4, rotY: -Math.PI / 2, seated: false },
  { x: -12.4, z: 0.4, rotY: Math.PI, seated: false },
  { x: -7.6, z: -0.4, rotY: Math.PI, seated: false },
];

const WORLD_WALL_SPOTS: Array<{ x: number; z: number; rotY: number; seated: boolean }> = [
  { x: 15.2, z: -7.2, rotY: Math.PI / 2, seated: false },
  { x: 15.2, z: -4.8, rotY: Math.PI / 2, seated: false },
  { x: 15.2, z: -2.2, rotY: Math.PI / 2, seated: false },
  { x: 14.0, z: -0.8, rotY: Math.PI / 2, seated: false },
  { x: 10.6, z: -1.0, rotY: Math.PI, seated: false },
  { x: 6.4, z: -1.0, rotY: Math.PI, seated: false },
];

const EXPLORE_SPOTS: Array<{ x: number; z: number; rotY: number; seated: boolean; mission: NpcRig['mission'] }> = [
  { x: 13.4, z: -10.2, rotY: Math.PI, seated: false, mission: 'RESEARCH' }, // north library
  { x: 8.0, z: 7.0, rotY: Math.PI / 2, seated: false, mission: 'RESEARCH' }, // holo globe west
  { x: 11.2, z: 7.0, rotY: -Math.PI / 2, seated: false, mission: 'RESEARCH' }, // holo globe east
  { x: 16.4, z: 9.4, rotY: -Math.PI / 2, seated: false, mission: 'RESEARCH' }, // whiteboard
  { x: -3.4, z: 5.2, rotY: -Math.PI / 2, seated: false, mission: 'LOUNGE' }, // aquarium
  { x: -15.6, z: 7.0, rotY: -Math.PI / 2, seated: false, mission: 'LOUNGE' }, // cinema wall
  { x: -13.8, z: 2.2, rotY: Math.PI, seated: false, mission: 'EXEC' }, // reception
  { x: 0, z: -9.6, rotY: Math.PI, seated: false, mission: 'WORLD_WALL' }, // hero wall
  { x: -9.4, z: -9.8, rotY: Math.PI, seated: false, mission: 'RESEARCH' }, // brain wall
  { x: 8.6, z: -9.8, rotY: Math.PI, seated: false, mission: 'WORLD_WALL' }, // candle wall
];

interface NpcRig {
  agentId: string;
  deskIndex: number;
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  torso: THREE.Mesh;
  jaw: THREE.Mesh;
  leftEye: THREE.Group;
  rightEye: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  hitMesh: THREE.Mesh;
  homePos: THREE.Vector3;
  homeRotY: number;
  targetPos: THREE.Vector3;
  targetRotY: number;
  waypoints: THREE.Vector3[];
  seated: boolean;
  mission: 'DESK' | 'RESEARCH' | 'WORLD_WALL' | 'EXEC' | 'LOUNGE';
  phase: number;
  waitTimer: number;
  lastDirectiveStamp: string | null;
  lastZone: Agent['currentZone'];
  tablet: THREE.Group;
  headset: THREE.Group;
  missionCycle: number;
  activity: string;
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _proj = new THREE.Vector3();

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

interface HumanSharedGeo {
  torsoGeo: THREE.CylinderGeometry;
  skirtGeo: THREE.CylinderGeometry;
  hipGeo: THREE.SphereGeometry;
  chestGeo: THREE.SphereGeometry;
  shoulderGeo: THREE.SphereGeometry;
  headGeo: THREE.SphereGeometry;
  neckGeo: THREE.CylinderGeometry;
  armUpperGeo: THREE.CylinderGeometry;
  forearmGeo: THREE.CylinderGeometry;
  elbowGeo: THREE.SphereGeometry;
  handGeo: THREE.SphereGeometry;
  fingerGeo: THREE.CapsuleGeometry;
  thighGeo: THREE.CylinderGeometry;
  shinGeo: THREE.CylinderGeometry;
  kneeGeo: THREE.SphereGeometry;
  shoeSoleGeo: THREE.BoxGeometry;
  shoeUpperGeo: THREE.SphereGeometry;
  shoeHeelGeo: THREE.BoxGeometry;
  buttonGeo: THREE.SphereGeometry;
  cuffGeo: THREE.CylinderGeometry;
}

const _npcBrassMat = new THREE.MeshStandardMaterial({ color: '#c9a23b', metalness: 0.85, roughness: 0.3 });
const _npcDarkButtonMat = new THREE.MeshStandardMaterial({ color: '#14181f', metalness: 0.4, roughness: 0.35 });
const _npcPocketSquareMat = new THREE.MeshStandardMaterial({ color: '#f3ead8', roughness: 0.85 });
const _npcSoleMat = new THREE.MeshStandardMaterial({ color: '#0a0c10', roughness: 0.6, metalness: 0.1 });

/**
 * Adult-proportioned NPC (~7.5 heads tall): smaller head, long legs with a
 * real knee joint, tailored jacket (tapered waist, lapels, shirt V, tie,
 * buttons, pocket square, flap pockets), tapered trousers with crease,
 * shaped shoes, articulated arms with cuffs and fingers. `detail=false`
 * (mobile tier) drops the smallest ornaments, keeping the silhouette.
 */
function buildRealisticHumanRig(
  agent: Agent,
  deskIdx: number,
  shared: HumanSharedGeo,
  detail = true,
): NpcRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Adult height/build variation: 1.66–1.87 m at the 1.80 m base rig
  const heightScale = 0.94 + ((deskIdx * 17) % 13) * 0.01;
  const buildScale = 0.92 + ((deskIdx * 11) % 5) * 0.045;
  body.scale.set(heightScale * buildScale, heightScale, heightScale);

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: agent.visual.skin, roughness: 0.58, metalness: 0,
    clearcoat: 0.12, clearcoatRoughness: 0.7, sheen: 0.25, sheenColor: agent.visual.skin, sheenRoughness: 0.8,
  });
  const suitMat = new THREE.MeshPhysicalMaterial({
    color: agent.visual.suit, roughness: 0.62, metalness: 0.04,
    sheen: 0.55, sheenColor: agent.visual.suit, sheenRoughness: 0.62,
  });
  const suitDarkMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(agent.visual.suit).multiplyScalar(0.72), roughness: 0.66, metalness: 0.04,
    sheen: 0.45, sheenColor: agent.visual.suit, sheenRoughness: 0.66,
  });
  const shirtMat = new THREE.MeshPhysicalMaterial({
    color: agent.visual.shirt, roughness: 0.78, metalness: 0,
    sheen: 0.35, sheenColor: agent.visual.shirt, sheenRoughness: 0.8,
  });
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: agent.visual.hair, roughness: 0.52, metalness: 0.02,
    sheen: 0.7, sheenColor: agent.visual.hair, sheenRoughness: 0.5,
  });
  const shoeMat = new THREE.MeshPhysicalMaterial({
    color: '#17120e', roughness: 0.28, metalness: 0.08, clearcoat: 0.85, clearcoatRoughness: 0.25,
  });

  // Soft elliptical contact shadow (real shadow map adds the directional one)
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.3, 20),
    new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.34, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  shadowDisc.scale.set(1, 0.78, 1);
  root.add(shadowDisc);

  // ---- Legs: thigh + knee + shin + shaped shoe (hip joint at y=0.88) ----
  const buildLeg = (side: 1 | -1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.088, 0.88, 0);
    const thigh = new THREE.Mesh(shared.thighGeo, suitMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    const knee = new THREE.Mesh(shared.kneeGeo, suitMat);
    knee.position.y = -0.44;
    knee.scale.set(1, 0.9, 1);
    leg.add(thigh, knee);
    if (detail) {
      const crease = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.4, 0.006), suitDarkMat);
      crease.position.set(0, -0.22, 0.058);
      leg.add(crease);
    }
    const shin = new THREE.Group();
    shin.position.y = -0.44;
    const shinMesh = new THREE.Mesh(shared.shinGeo, suitMat);
    shinMesh.position.y = -0.2;
    shinMesh.castShadow = true;
    shin.add(shinMesh);
    if (detail) {
      const crease = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.36, 0.005), suitDarkMat);
      crease.position.set(0, -0.2, 0.046);
      shin.add(crease);
    }
    // Shoe: sole, polished upper, toe cap, heel block
    const shoe = new THREE.Group();
    shoe.position.set(0, -0.4, 0.01);
    const sole = new THREE.Mesh(shared.shoeSoleGeo, _npcSoleMat);
    sole.position.set(0, -0.032, 0.045);
    const upper = new THREE.Mesh(shared.shoeUpperGeo, shoeMat);
    upper.scale.set(0.92, 0.52, 2.05);
    upper.position.set(0, -0.012, 0.04);
    upper.castShadow = true;
    const heel = new THREE.Mesh(shared.shoeHeelGeo, _npcSoleMat);
    heel.position.set(0, -0.03, -0.055);
    shoe.add(sole, upper, heel);
    if (detail) {
      const toeCap = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.006, 0.01), _npcSoleMat);
      toeCap.position.set(0, 0.012, 0.125);
      toeCap.rotation.x = 0.5;
      shoe.add(toeCap);
    }
    shin.add(shoe);
    leg.add(shin);
    return { leg, shin };
  };
  const left = buildLeg(-1);
  const right = buildLeg(1);
  const leftLeg = left.leg;
  const rightLeg = right.leg;
  const leftShin = left.shin;
  const rightShin = right.shin;

  // ---- Tailored torso: hips, jacket skirt, tapered waist, chest ----
  const hips = new THREE.Mesh(shared.hipGeo, suitMat);
  hips.scale.set(1.06, 0.78, 0.82);
  hips.position.y = 0.9;
  const skirt = new THREE.Mesh(shared.skirtGeo, suitMat);
  skirt.scale.set(1, 1, 0.8);
  skirt.position.y = 1.0;
  skirt.castShadow = true;
  const torso = new THREE.Mesh(shared.torsoGeo, suitMat);
  torso.scale.set(1, 1, 0.76);
  torso.position.y = 1.25;
  torso.castShadow = true;
  const chest = new THREE.Mesh(shared.chestGeo, suitMat);
  chest.scale.set(1.28, 0.72, 0.82);
  chest.position.y = 1.42;
  chest.castShadow = true;
  const waistband = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.142, 0.045, 16), suitDarkMat);
  waistband.scale.set(1, 1, 0.8);
  waistband.position.y = 0.945;
  body.add(hips, skirt, torso, chest, waistband);

  // Shirt V (tapered panel) + collar wings
  const shirtShape = new THREE.Shape();
  shirtShape.moveTo(-0.058, 0.17);
  shirtShape.lineTo(0.058, 0.17);
  shirtShape.lineTo(0.012, -0.17);
  shirtShape.lineTo(-0.012, -0.17);
  shirtShape.closePath();
  const shirtV = new THREE.Mesh(new THREE.ShapeGeometry(shirtShape), shirtMat);
  shirtV.position.set(0, 1.31, 0.121);
  shirtV.rotation.x = 0.09;
  body.add(shirtV);
  [-1, 1].forEach((side) => {
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.075, 0.012), shirtMat);
    collar.position.set(side * 0.045, 1.485, 0.112);
    collar.rotation.set(-0.25, side * 0.35, side * -0.5);
    body.add(collar);
  });

  // Notch lapels: shaped flat extrusions angled over the chest
  const lapelShape = new THREE.Shape();
  lapelShape.moveTo(0, 0.19);
  lapelShape.lineTo(0.062, 0.1);
  lapelShape.lineTo(0.038, 0.045);
  lapelShape.lineTo(0.055, -0.16);
  lapelShape.lineTo(0.005, -0.19);
  lapelShape.closePath();
  const lapelGeo = new THREE.ExtrudeGeometry(lapelShape, { depth: 0.008, bevelEnabled: false });
  [-1, 1].forEach((side) => {
    const lapel = new THREE.Mesh(lapelGeo, suitDarkMat);
    lapel.position.set(side * 0.018, 1.3, 0.123);
    lapel.scale.x = side;
    lapel.rotation.set(0.07, side * 0.22, side * 0.1);
    body.add(lapel);
  });

  // Jacket buttons (closed below the shirt V), flap pockets, pocket square
  [[1.1, 0.113], [1.005, 0.124]].forEach(([by, bz], i) => {
    const btn = new THREE.Mesh(shared.buttonGeo, i === 0 ? _npcBrassMat : _npcDarkButtonMat);
    btn.position.set(0, by, bz);
    btn.scale.z = 0.55;
    body.add(btn);
  });
  [-1, 1].forEach((side) => {
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.028, 0.012), suitDarkMat);
    flap.position.set(side * 0.1, 1.03, 0.106);
    flap.rotation.y = side * 0.28;
    body.add(flap);
  });
  if (detail) {
    const welt = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.014, 0.01), suitDarkMat);
    welt.position.set(-0.098, 1.375, 0.116);
    welt.rotation.set(0, -0.3, 0.1);
    const square = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.035, 0.008), _npcPocketSquareMat);
    square.position.set(-0.098, 1.398, 0.116);
    square.rotation.set(0, -0.3, 0.18);
    body.add(welt, square);
  }

  // Tie: knot + tapered blade + brass clip
  if (agent.visual.tie && agent.visual.presentation !== 'female') {
    const tieMat = new THREE.MeshPhysicalMaterial({
      color: agent.visual.tie, roughness: 0.42, sheen: 0.8, sheenColor: agent.visual.tie, sheenRoughness: 0.45,
    });
    const knot = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.045, 4), tieMat);
    knot.position.set(0, 1.465, 0.13);
    knot.rotation.y = Math.PI / 4;
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.021, 0.15);
    bladeShape.lineTo(0.021, 0.15);
    bladeShape.lineTo(0.027, -0.1);
    bladeShape.lineTo(0, -0.16);
    bladeShape.lineTo(-0.027, -0.1);
    bladeShape.closePath();
    const blade = new THREE.Mesh(new THREE.ShapeGeometry(bladeShape), tieMat);
    blade.position.set(0, 1.29, 0.129);
    blade.rotation.x = 0.05;
    body.add(knot, blade);
    if (detail) {
      const clip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.009, 0.008), _npcBrassMat);
      clip.position.set(0, 1.33, 0.138);
      body.add(clip);
    }
  }

  // ---- Arms: shoulder pad, tapered upper arm, elbow, forearm, cuff, hand ----
  const buildArm = (side: 1 | -1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.21, 1.45, 0);
    const pad = new THREE.Mesh(shared.shoulderGeo, suitMat);
    pad.scale.set(1, 0.85, 1.05);
    pad.castShadow = true;
    const upper = new THREE.Mesh(shared.armUpperGeo, suitMat);
    upper.position.y = -0.15;
    upper.castShadow = true;
    const elbow = new THREE.Mesh(shared.elbowGeo, suitMat);
    elbow.position.y = -0.3;
    arm.add(pad, upper, elbow);
    const forearm = new THREE.Group();
    forearm.position.y = -0.3;
    const foreMesh = new THREE.Mesh(shared.forearmGeo, suitMat);
    foreMesh.position.y = -0.135;
    foreMesh.castShadow = true;
    const cuff = new THREE.Mesh(shared.cuffGeo, shirtMat);
    cuff.position.y = -0.262;
    forearm.add(foreMesh, cuff);
    if (detail) {
      for (let b = 0; b < 2; b++) {
        const sb = new THREE.Mesh(shared.buttonGeo, _npcDarkButtonMat);
        sb.scale.setScalar(0.55);
        sb.position.set(side * 0.04, -0.225 - b * 0.022, 0.012);
        forearm.add(sb);
      }
    }
    const hand = new THREE.Group();
    hand.position.y = -0.305;
    const palm = new THREE.Mesh(shared.handGeo, skinMat);
    palm.scale.set(0.78, 1.15, 0.5);
    palm.position.y = -0.03;
    hand.add(palm);
    if (detail) {
      for (let f = 0; f < 4; f++) {
        const finger = new THREE.Mesh(shared.fingerGeo, skinMat);
        finger.position.set(-0.021 + f * 0.014, -0.085, 0.002);
        finger.scale.y = f === 1 || f === 2 ? 1 : 0.82;
        hand.add(finger);
      }
      const thumb = new THREE.Mesh(shared.fingerGeo, skinMat);
      thumb.position.set(-side * 0.032, -0.045, 0.014);
      thumb.rotation.z = side * 0.65;
      thumb.scale.y = 0.8;
      hand.add(thumb);
    }
    forearm.add(hand);
    arm.add(forearm);
    return { arm, forearm };
  };
  const leftA = buildArm(-1);
  const rightA = buildArm(1);
  const leftArm = leftA.arm;
  const rightArm = rightA.arm;
  const leftForearm = leftA.forearm;
  const rightForearm = rightA.forearm;

  // ---- Neck + smaller adult head (group scaled 0.9, centre y=1.665) ----
  const neck = new THREE.Mesh(shared.neckGeo, skinMat);
  neck.position.y = 1.525;
  const head = new THREE.Group();
  head.position.set(0, 1.665, 0);
  head.scale.setScalar(0.9);
  const skull = new THREE.Mesh(shared.headGeo, skinMat);
  skull.scale.set(0.9 + ((deskIdx * 13) % 5) * 0.025, 1.1, 0.95);
  skull.castShadow = true;
  const jawShape = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), skinMat);
  jawShape.scale.set(0.8, 0.7, 0.8);
  jawShape.position.set(0, -0.074, 0.016);
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), skinMat);
  chin.scale.set(1.05, 0.72, 0.8);
  chin.position.set(0, -0.112, 0.062);
  const leftCheek = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), skinMat);
  leftCheek.scale.set(1, 0.7, 0.5);
  leftCheek.position.set(-0.068, -0.02, 0.096);
  const rightCheek = leftCheek.clone();
  rightCheek.position.x = 0.068;
  head.add(skull, jawShape, chin, leftCheek, rightCheek);

  // Eyes (sclera + iris + pupil + catchlight + upper lid), brows, nose, ears, lips
  const scleraMat = new THREE.MeshBasicMaterial({ color: '#f1f5f9' });
  const irisMat = new THREE.MeshBasicMaterial({ color: deskIdx % 3 === 0 ? '#1e3a5f' : deskIdx % 3 === 1 ? '#3b2a1c' : '#22402e' });
  const browMat = new THREE.MeshStandardMaterial({ color: agent.visual.hair, roughness: 0.8 });
  const lidMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(agent.visual.skin).multiplyScalar(0.88), roughness: 0.65,
  });

  const makeEye = (side: 1 | -1) => {
    const eye = new THREE.Group();
    eye.position.set(side * 0.044, 0.022, 0.116);
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8), scleraMat);
    sclera.scale.set(1.15, 0.92, 0.72);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 8, 8), irisMat);
    iris.position.z = 0.013;
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.005, 6, 6), new THREE.MeshBasicMaterial({ color: '#020617' }));
    pupil.position.z = 0.02;
    eye.add(sclera, iris, pupil);
    if (detail) {
      const catch_ = new THREE.Mesh(new THREE.SphereGeometry(0.003, 6, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      catch_.position.set(0.004, 0.005, 0.023);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.007, 0.01), lidMat);
      lid.position.set(0, 0.016, 0.01);
      lid.rotation.x = -0.35;
      eye.add(catch_, lid);
    }
    return eye;
  };
  const leftEye = makeEye(-1);
  const rightEye = makeEye(1);
  const lBrow = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.009, 0.012), browMat);
  lBrow.position.set(-0.044, 0.055, 0.12);
  lBrow.rotation.z = 0.08;
  const rBrow = lBrow.clone();
  rBrow.position.x = 0.044;
  rBrow.rotation.z = -0.08;
  const noseBridge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.055, 0.018), skinMat);
  noseBridge.position.set(0, 0.012, 0.126);
  noseBridge.rotation.x = 0.18;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.05, 8), skinMat);
  nose.rotation.x = Math.PI * 0.44;
  nose.position.set(0, -0.012, 0.136);
  const lEar = new THREE.Mesh(new THREE.SphereGeometry(0.023, 8, 8), skinMat);
  lEar.scale.set(0.42, 1.15, 0.72);
  lEar.position.set(-0.128, 0.004, -0.004);
  const rEar = lEar.clone();
  rEar.position.x = 0.128;
  const lipMat = new THREE.MeshStandardMaterial({ color: '#8a4a42', roughness: 0.62 });
  const upperLip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.008, 0.012), lipMat);
  upperLip.position.set(0, -0.046, 0.122);
  head.add(leftEye, rightEye, lBrow, rBrow, noseBridge, nose, lEar, rEar, upperLip);
  if (detail) {
    [-1, 1].forEach((side) => {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 6, 6),
        new THREE.MeshBasicMaterial({ color: '#3a2420' }));
      nostril.position.set(side * 0.009, -0.03, 0.13);
      head.add(nostril);
    });
  }

  // Animated lip-sync lower lip / jaw
  const jaw = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.013, 0.017),
    new THREE.MeshStandardMaterial({ color: '#7e3f38', roughness: 0.6 }),
  );
  jaw.position.set(0, -0.054, 0.12);
  head.add(jaw);

  // Hairstyles with shaped volume (no hard boxes)
  const style = agent.visual.hairStyle;
  const capGeo = new THREE.SphereGeometry(0.141, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.6);
  if (style === 'bun') {
    const cap = new THREE.Mesh(capGeo, hairMat);
    cap.scale.set(0.94, 1.05, 0.98);
    cap.position.y = 0.012;
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), hairMat);
    bun.position.set(0, 0.075, -0.125);
    const nape = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), hairMat);
    nape.scale.set(0.9, 0.85, 0.55);
    nape.position.set(0, -0.03, -0.095);
    head.add(cap, bun, nape);
  } else if (style === 'bob') {
    const bob = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 14), hairMat);
    bob.scale.set(0.98, 1.12, 1.0);
    bob.position.set(0, 0.015, -0.028);
    const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), hairMat);
    fringe.position.set(0, 0.028, 0.008);
    head.add(bob, fringe);
  } else if (style === 'curly') {
    const curl = new THREE.Mesh(new THREE.DodecahedronGeometry(0.148, 1), hairMat);
    curl.scale.set(0.95, 0.92, 0.98);
    curl.position.set(0, 0.045, -0.012);
    head.add(curl);
    if (detail) {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), hairMat);
        puff.position.set(Math.cos(a) * 0.1, 0.1 + (i % 2) * 0.035, Math.sin(a) * 0.1 - 0.01);
        head.add(puff);
      }
    }
  } else if (style === 'buzz') {
    const buzz = new THREE.Mesh(new THREE.SphereGeometry(0.136, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.54), hairMat);
    buzz.scale.set(0.93, 1.06, 0.97);
    buzz.position.y = 0.008;
    head.add(buzz);
  } else if (style === 'parted') {
    const cap = new THREE.Mesh(capGeo, hairMat);
    cap.scale.set(0.94, 1.04, 0.98);
    cap.position.y = 0.016;
    const sweep = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), hairMat);
    sweep.scale.set(1.25, 0.42, 0.85);
    sweep.position.set(0.028, 0.108, 0.055);
    sweep.rotation.z = -0.16;
    head.add(cap, sweep);
  } else {
    const cap = new THREE.Mesh(capGeo, hairMat);
    cap.scale.set(0.94, 1.04, 0.98);
    cap.position.y = 0.014;
    const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), hairMat);
    fringe.scale.set(1.3, 0.4, 0.7);
    fringe.position.set(0, 0.1, 0.075);
    head.add(cap, fringe);
  }
  if (style !== 'buzz' && style !== 'bob') {
    const sideHairGeo = new THREE.SphereGeometry(0.052, 10, 8);
    const leftSideHair = new THREE.Mesh(sideHairGeo, hairMat);
    leftSideHair.scale.set(0.5, 1.35, 0.9);
    leftSideHair.position.set(-0.118, 0.03, -0.02);
    const rightSideHair = leftSideHair.clone();
    rightSideHair.position.x = 0.118;
    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.122, 14, 12), hairMat);
    backHair.scale.set(0.9, 0.95, 0.6);
    backHair.position.set(0, 0.04, -0.078);
    head.add(leftSideHair, rightSideHair, backHair);
  }

  if (agent.visual.glasses) {
    const frameMat = new THREE.MeshStandardMaterial({ color: '#1a140e', metalness: 0.75, roughness: 0.28 });
    const gL = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.0045, 6, 18), frameMat);
    gL.position.set(-0.045, 0.025, 0.13);
    const gR = gL.clone();
    gR.position.x = 0.045;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.005, 0.005), frameMat);
    bridge.position.set(0, 0.032, 0.13);
    head.add(gL, gR, bridge);
    if (detail) {
      [-1, 1].forEach((side) => {
        const temple = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.005, 0.13), frameMat);
        temple.position.set(side * 0.082, 0.038, 0.065);
        head.add(temple);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.029, 18),
          new THREE.MeshBasicMaterial({ color: '#dbeafe', transparent: true, opacity: 0.1, depthWrite: false }));
        lens.position.set(side * 0.045, 0.025, 0.129);
        head.add(lens);
      });
    }
  }

  // Tablet carried in left hand while walking / presenting (hidden while typing)
  const tablet = new THREE.Group();
  const tabBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.17, 0.24, 0.012),
    new THREE.MeshStandardMaterial({ color: '#0c0f14', roughness: 0.3, metalness: 0.75 }),
  );
  const tabScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.15, 0.215),
    new THREE.MeshBasicMaterial({ color: '#123a5c' }),
  );
  tabScreen.position.z = 0.008;
  const tabChart = new THREE.Mesh(
    new THREE.PlaneGeometry(0.12, 0.05),
    new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
  );
  tabChart.position.set(0, 0.04, 0.009);
  tablet.add(tabBody, tabScreen, tabChart);
  tablet.position.set(0, -0.42, 0.1);
  tablet.rotation.x = -0.7;
  tablet.visible = false;
  leftForearm.add(tablet);

  // Headset with boom mic, worn by some NPCs at their desk
  const headset = new THREE.Group();
  const bandMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.145, 0.013, 8, 22, Math.PI),
    new THREE.MeshStandardMaterial({ color: '#11161f', roughness: 0.42, metalness: 0.55 }),
  );
  const cupGeo = new THREE.CylinderGeometry(0.046, 0.046, 0.036, 14);
  const cupMat = new THREE.MeshStandardMaterial({ color: '#141a24', roughness: 0.48, metalness: 0.42 });
  const cupL = new THREE.Mesh(cupGeo, cupMat);
  cupL.rotation.z = Math.PI / 2;
  cupL.position.set(-0.14, -0.01, 0);
  const cupR = cupL.clone();
  cupR.position.x = 0.14;
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 6), cupMat);
  boom.position.set(0.11, -0.07, 0.07);
  boom.rotation.set(0.9, 0, 0.7);
  const micTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.013, 8, 6),
    new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
  );
  micTip.position.set(0.055, -0.105, 0.125);
  headset.add(bandMesh, cupL, cupR, boom, micTip);
  headset.visible = deskIdx % 3 === 0;
  head.add(headset);

  // Invisible raycast proxy for crisp clicking without stalling pointermove
  const hitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.4, 1.95, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.position.y = 0.98;
  hitMesh.userData = { agentId: agent.id };

  body.add(leftLeg, rightLeg, leftArm, rightArm, neck, head);
  root.add(hitMesh);

  const slot = DESK_SLOTS[deskIdx % DESK_SLOTS.length];
  // Chair offset (local -Z) rotated into world space for every desk orientation
  const homePos = new THREE.Vector3(
    slot.x - Math.sin(slot.rotY) * 0.68,
    0,
    slot.z - Math.cos(slot.rotY) * 0.68,
  );
  root.position.copy(homePos);
  root.rotation.y = slot.rotY;

  return {
    agentId: agent.id,
    deskIndex: deskIdx,
    root,
    body,
    head,
    torso,
    jaw,
    leftEye,
    rightEye,
    leftArm,
    rightArm,
    leftForearm,
    rightForearm,
    leftLeg,
    rightLeg,
    leftShin,
    rightShin,
    hitMesh,
    homePos,
    homeRotY: slot.rotY,
    targetPos: homePos.clone(),
    targetRotY: slot.rotY,
    waypoints: [],
    seated: true,
    mission: 'DESK',
    phase: deskIdx * 0.77,
    waitTimer: 6 + (deskIdx % 8) * 1.9,
    lastDirectiveStamp: agent.directive?.issuedAt ?? null,
    lastZone: agent.currentZone,
    tablet,
    headset,
    missionCycle: deskIdx,
    activity: 'scrivania',
  };
}

/**
 * Corridor-graph routing so NPCs enter every room through real openings:
 * central glass doorway (x=0, z=1.6) between Trading Floor and south rooms,
 * central spine corridor (x=0) between Profit Lounge and Research Academy,
 * desk aisles at z=-2.5 / z=3.4 so they never walk through workstations.
 */
function buildCleanPath(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
  const pts = findOfficePath({x:from.x,z:from.z},{x:to.x,z:to.z});
  return (pts.length?pts:[{x:to.x,z:to.z}]).map(q=>new THREE.Vector3(q.x,0,q.z));
}

interface OverlayLabel {
  id: string;
  name: string;
  role: string;
  code: string;
  task: string;
  pnlLabel: string;
  pnlTone: 'pos' | 'neg' | 'none';
  x: number;
  y: number;
  kind: 'agent' | 'hover' | 'focus' | 'speech';
  /** Speech text (kind=speech) — shown in addition to name/role/task/PnL. */
  text?: string;
  /** Extra detail lines, only for hover/focus (expanded label). */
  details?: string[];
  opacity: number;
  width: number;
  height: number;
}

export function Office3DScene({
  agents,
  markets,
  paperTrades,
  studies,
  workTasks = [],
  agentDialogues,
  news = [],
  mt5StatusLabel,
  mt5Connected = false,
  mt5AccountMode = 'SCONOSCIUTO',
  paused,
  profitLounge,
  killSwitchActive = false,
  focusedAgentId = null,
  onClearFocusAgent,
  onSelectAgent,
  fullHeight = false,
}: Office3DSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const ownerMoveRef = useRef<((dx: number, dz: number) => void) | null>(null);
  const agentsRef = useRef(agents);
  const marketsRef = useRef(markets);
  const tradesRef = useRef(paperTrades);
  const studiesRef = useRef(studies);
  const workTasksRef = useRef(workTasks);
  const dialoguesRef = useRef(agentDialogues);
  const newsRef = useRef(news);
  const pausedRef = useRef(paused);
  const loungeRef = useRef(profitLounge);
  const killRef = useRef(killSwitchActive);
  const focusedRef = useRef(focusedAgentId);
  const onSelectRef = useRef(onSelectAgent);

  agentsRef.current = agents;
  marketsRef.current = markets;
  tradesRef.current = paperTrades;
  studiesRef.current = studies;
  workTasksRef.current = workTasks;
  dialoguesRef.current = agentDialogues;
  newsRef.current = news;
  pausedRef.current = paused;
  loungeRef.current = profitLounge;
  killRef.current = killSwitchActive;
  focusedRef.current = focusedAgentId;
  onSelectRef.current = onSelectAgent;

  const [dockOpen, setDockOpen] = useState(false);
  const [activePreset, setActivePreset] = useState<CameraPresetKey>('overview');
  const [audioOn, setAudioOn] = useState(false);
  const [labels, setLabels] = useState<OverlayLabel[]>([]);
  const desiredPresetRef = useRef<CameraFlight | null>(null);
  const hoveredIdRef = useRef<string | null>(null);
  /** Agent whose HTML label is hovered/keyboard-focused (expanded detail). */
  const labelHoverIdRef = useRef<string | null>(null);
  const liveCanvasesRef = useRef<{
    mt5?: { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture };
    candles?: { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture };
    worldMap?: { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture };
    researchMatrix?: { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture };
    cinema?: { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture };
    loungeSign?: { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture };
    monitors: Array<{ kind: MonitorAppKind; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture }>;
    workScreens?: Array<{ agentId:string; canvas:HTMLCanvasElement; tex:THREE.CanvasTexture }>;
  }>({ monitors: [] });

  // Sync live data directly onto 3D screens & monitors whenever React data updates
  useEffect(() => {
    const lc = liveCanvasesRef.current;
    if (lc.mt5) {
      drawMt5LogoWall(lc.mt5.canvas, mt5StatusLabel, mt5Connected, mt5AccountMode);
      lc.mt5.tex.needsUpdate = true;
    }
    if (lc.candles) {
      drawCandlestickWall(lc.candles.canvas, markets, 'BTCUSD LIVE');
      lc.candles.tex.needsUpdate = true;
    }
    if (lc.worldMap) {
      const openPaper = paperTrades.filter((t) => t.status === 'APERTO').length;
      drawWorldMapWall(lc.worldMap.canvas, markets, mt5StatusLabel, openPaper);
      lc.worldMap.tex.needsUpdate = true;
    }
    if (lc.researchMatrix) {
      drawResearchMatrixWall(lc.researchMatrix.canvas, studies, markets, paperTrades);
      lc.researchMatrix.tex.needsUpdate = true;
    }
    if (lc.cinema) {
      drawCinemaScreen(lc.cinema.canvas, profitLounge, studies.length, agentDialogues.length);
      lc.cinema.tex.needsUpdate = true;
    }
    if (lc.loungeSign) {
      const ctx = lc.loungeSign.canvas.getContext('2d')!;
      const w = lc.loungeSign.canvas.width;
      const h = lc.loungeSign.canvas.height;
      ctx.fillStyle = '#0c1018';
      ctx.fillRect(0, 0, w, h);
      // Gold crown emblem
      ctx.strokeStyle = '#F6D98B';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(w / 2 - 42, 66);
      ctx.lineTo(w / 2 - 50, 26);
      ctx.lineTo(w / 2 - 18, 46);
      ctx.lineTo(w / 2, 18);
      ctx.lineTo(w / 2 + 18, 46);
      ctx.lineTo(w / 2 + 50, 26);
      ctx.lineTo(w / 2 + 42, 66);
      ctx.closePath();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#F6D98B';
      ctx.font = '700 58px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('THE PROFIT LOUNGE', w / 2, 134);
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
      const unlocked = Boolean(profitLounge?.unlocked);
      ctx.fillText(
        unlocked
          ? `PRIVATE REWARD CLUB · SBLOCCATA (+${profitLounge?.netClosedPnlEur.toFixed(2)} €)`
          : 'PRIVATE REWARD CLUB · SERVONO PROFITTI VERIFICATI',
        w / 2,
        186,
        w - 60,
      );
      lc.loungeSign.tex.needsUpdate = true;
    }
    lc.monitors.forEach((m) => {
      drawMonitorAppScreen(m.canvas, m.kind, markets, paperTrades, studies, news, mt5StatusLabel);
      m.tex.needsUpdate = true;
    });
    lc.workScreens?.forEach((m) => {
      const ag=agents.find(a=>a.id===m.agentId); if(!ag) return;
      const task=workTasks.find(t=>t.agentId===ag.id&&(t.status==='IN_CORSO'||t.status==='IN_CODA'))??workTasks.find(t=>t.agentId===ag.id);
      drawAgentWorkScreen(m.canvas,ag,task,workTasks); m.tex.needsUpdate=true;
    });
  }, [agents, workTasks, markets, paperTrades, studies, agentDialogues, news, mt5StatusLabel, mt5Connected, mt5AccountMode, profitLounge]);

  const applyPreset = (key: CameraPresetKey, instant = false) => {
    setActivePreset(key);
    onClearFocusAgent?.();
    // Fresh copy per flight: reusing the preset object would carry stale
    // fromPos/t and jump-cut on the second selection of the same preset.
    const mount = mountRef.current;
    const portraitMobile = Boolean(
      mount && mount.clientWidth < 820 && mount.clientHeight > mount.clientWidth,
    );
    const p = cameraPresetFor(key, portraitMobile);
    desiredPresetRef.current = {
      pos: [...p.pos],
      target: [...p.target],
      toFov: p.fov ?? BASE_FOV,
      duration: instant ? 0.001 : undefined,
      arc: instant ? 0 : undefined,
      curve: instant ? 0 : undefined,
    };
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 1280;
    const height = container.clientHeight || 720;

    const scene = new THREE.Scene();
    // Deep navy, not a black void: the clean glass backdrop and south terrace
    // below fill the portrait frame even before the office walls begin.
    scene.background = new THREE.Color('#0a1220');
    scene.fog = new THREE.FogExp2('#0a1424', 0.0062);
    const skyDome = buildSkyDome();
    scene.add(skyDome);

    // Adaptive quality tiers first: they drive camera intro, pixel ratio,
    // shadows, light count, label cap and whether bloom may ever run.
    const isMobile = width < 820 || /Android|iPhone|iPad/i.test(navigator.userAgent);
    const portraitMobile = width < 820 && height > width;
    let portraitLayout = portraitMobile;
    const overviewPreset = cameraPresetFor('overview', portraitMobile);
    const baseFov = overviewPreset.fov ?? BASE_FOV;
    const lowPower = isMobile || isSoftwareGl
      || (navigator.hardwareConcurrency ?? 8) <= 4
      || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4;
    // Cinematic 12-step tier: desktop gets planar reflection + grade pass,
    // phones keep dust/cones/contact-AO/soft shadows at a fluid budget.
    const cinematic = cinematicQualityProfile({ isMobile, portraitMobile, lowPower, isSoftwareGl });

    // Cinematic entry: start low/wide at the south-east, then auto-dolly
    // into the overview preset (flight queued below). Reduced-motion users
    // and an initially focused agent skip the intro entirely.
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const introFlight: CameraFlight | null = !reduceMotion && !focusedRef.current
      ? {
          pos: [...overviewPreset.pos],
          target: [...overviewPreset.target],
          duration: portraitMobile ? 2.1 : isMobile ? 2.6 : 3.4,
          arc: portraitMobile ? 1.15 : 2.3,
          curve: portraitMobile ? 0.45 : 1.7,
          toFov: baseFov,
        }
      : null;
    const camera = new THREE.PerspectiveCamera(
      introFlight ? Math.min(58, baseFov + 5) : baseFov,
      width / height,
      0.2,
      170,
    );
    if (introFlight) {
      if (portraitMobile) camera.position.set(7.5, 9.5, 31.5);
      else camera.position.set(17.5, 6.8, 33.5);
    } else {
      camera.position.set(...overviewPreset.pos);
    }

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // Fixed exposure: no auto-exposure/flicker, same look direct or bloomed
    // (OutputPass reads these same renderer settings).
    renderer.toneMappingExposure = portraitMobile ? 1.16 : 1.1;
    // Portrait phones get a sharper 1.5 cap; the FPS guard below steps down
    // in small increments before lag becomes visible. Software GL stays at 1.
    const pixelCap = isSoftwareGl ? 1 : portraitMobile ? 1.5 : isMobile ? 1.35 : lowPower ? 1.35 : 1.75;
    let pixelRatio = Math.min(window.devicePixelRatio, pixelCap);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height);
    // Soft shadows on every real GPU tier (phone map is smaller); only
    // software GL falls back to contact-AO discs alone.
    renderer.shadowMap.enabled = cinematic.shadowMapSize > 0;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    // Screen/wall canvas textures: readable at grazing angles without paying
    // full anisotropy on mobile.
    const screenAniso = Math.min(portraitMobile ? 8 : lowPower ? 4 : 8, maxAniso);

    // HDRI-like PMREM environment generated from the office's own light
    // colours (warm ceiling, blue screens, gold coves) for marble/glass/metal.
    scene.environment = buildOfficeEnvironment(renderer);
    scene.environmentIntensity = portraitMobile ? 0.78 : 0.64;
    scene.environmentRotation.y = 0.55;

    const controls = new OrbitControls(camera, renderer.domElement);
    if (introFlight) controls.target.set(0, 1.35, portraitMobile ? -0.5 : -3);
    else controls.target.set(...overviewPreset.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minPolarAngle = Math.PI * 0.08;
    controls.minDistance = 3.2;
    controls.maxDistance = portraitMobile ? 42 : 54;
    controls.enablePan = true;
    controls.screenSpacePanning = false;
    controls.panSpeed = 0.85;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.9;
    controls.zoomToCursor = false;
    controls.update();

    const onControlStart = () => {
      // Any user grab/wheel cancels the intro or preset dolly immediately.
      desiredPresetRef.current = null;
      if (camera.fov !== baseFov) {
        camera.fov = baseFov;
        camera.updateProjectionMatrix();
      }
      if (focusedRef.current) onClearFocusAgent?.();
    };
    controls.addEventListener('start', onControlStart);
    controls.update();
    if (introFlight && !desiredPresetRef.current) desiredPresetRef.current = introFlight;

    // ---- Bloom (official three addons), desktop full-power only ----
    // Never created on mobile/lowPower/software GL: those always take the
    // direct renderer path. On desktop it is created but stays OFF until
    // the FPS guard in tick proves sustained headroom, and auto-disables
    // (disposing GPU resources) if FPS sags. Any failure falls back to
    // direct rendering for the rest of the session.
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let gradePass: ShaderPass | null = null;
    let bloomEnabled = false;
    let bloomFailed = false;
    const bloomPixelRatio = () => Math.min(pixelRatio, 1.6);
    const disposeBloom = () => {
      bloomEnabled = false;
      if (composer) {
        composer.passes.forEach((pass) => pass.dispose());
        composer.dispose();
        composer = null;
        bloomPass = null;
        gradePass = null;
      }
    };
    if (!isMobile && !lowPower && !isSoftwareGl) {
      try {
        // MSAA render target so composer output keeps the canvas AA quality.
        const rt = new THREE.WebGLRenderTarget(
          Math.max(1, Math.round(width * bloomPixelRatio())),
          Math.max(1, Math.round(height * bloomPixelRatio())),
          { type: THREE.HalfFloatType, samples: 4 },
        );
        composer = new EffectComposer(renderer, rt);
        composer.setPixelRatio(bloomPixelRatio());
        composer.setSize(width, height);
        composer.addPass(new RenderPass(scene, camera));
        bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0, 0.55, 0.82);
        composer.addPass(bloomPass);
        // Cinematic colour grade (split-tone/vignette/grain) before output.
        gradePass = new ShaderPass(CinematicGradeShader);
        composer.addPass(gradePass);
        composer.addPass(new OutputPass());
      } catch {
        bloomFailed = true;
        disposeBloom();
      }
    }

    // Cinematic warm/cool penthouse lighting rig (matching twilight skyline
    // + warm gold LED cove light). All intensities are static — no flicker,
    // no random variation. Light count is tiered for mobile performance:
    // mobile = hemi + key + 1 point + 2 spots; low-power desktop adds rim,
    // lounge point and academy spot; full desktop gets the whole rig.
    const hemi = new THREE.HemisphereLight('#bcd6f5', '#2b2116', portraitMobile ? 0.98 : isMobile ? 0.8 : 0.62);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#ffe9c4', portraitMobile ? 2.25 : 2.05);
    keyLight.position.set(12, 24, 18);
    if (renderer.shadowMap.enabled) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(cinematic.shadowMapSize, cinematic.shadowMapSize);
      keyLight.shadow.radius = isMobile ? 3 : 5;
      keyLight.shadow.camera.left = -22;
      keyLight.shadow.camera.right = 22;
      keyLight.shadow.camera.top = 18;
      keyLight.shadow.camera.bottom = -18;
      keyLight.shadow.camera.near = 4;
      keyLight.shadow.camera.far = 60;
      keyLight.shadow.camera.updateProjectionMatrix();
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    if (!isMobile) {
      const rimLight = new THREE.DirectionalLight('#5b8fd6', 0.75);
      rimLight.position.set(-18, 14, -18);
      scene.add(rimLight);
    }

    // Localized hero accent lights (tiered, see above)
    const tradingGlow = new THREE.PointLight('#dbeafe', 1.65, 24, 1.5);
    tradingGlow.position.set(0.0, 5.5, -5.5);
    scene.add(tradingGlow);
    if (!isMobile || portraitMobile) {
      const loungeWarm = new THREE.PointLight('#ffdca2', portraitMobile ? 2.0 : 2.45, 22, 1.35);
      loungeWarm.position.set(-10.0, 4.8, 6.8);
      scene.add(loungeWarm);
    }
    if (!lowPower || portraitMobile) {
      const academyBlue = new THREE.PointLight('#38bdf8', portraitMobile ? 2.1 : 2.6, 22, 1.35);
      academyBlue.position.set(9.6, 3.8, 7.0);
      scene.add(academyBlue);
    }

    // Light-bounce approximation: low coloured fills where floor/walls would
    // bounce lounge warmth, academy blue and hero-screen spill back up.
    const bounceDefs: Array<[number, number, number, string, number]> = isMobile
      ? [[-9.8, 0.7, 7.2, '#b97e2e', 0.85], [9.6, 0.7, 7.2, '#2e6ea8', 0.8]]
      : [[-9.8, 0.7, 7.2, '#b97e2e', 1.05], [9.6, 0.7, 7.2, '#2e6ea8', 0.95], [0, 0.6, -8.6, '#3d7ab8', 0.9], [0, 0.5, 10.6, '#c99a3e', 0.7]];
    if (!isSoftwareGl) {
      bounceDefs.forEach(([x, y, z, color, intensity]) => {
        const bounce = new THREE.PointLight(color, intensity, 13, 1.9);
        bounce.position.set(x, y, z);
        scene.add(bounce);
      });
    }

    // Cinematic ceiling spots (no extra shadow maps: key light owns shadows)
    const spotDefs: Array<[number, number, number, string, number]> = [
      [-7, 5.4, -5.5, '#dbeafe', 55],
      [7.5, 5.4, -5.5, '#dbeafe', 55],
      [-9.5, 5.4, 6.8, '#ffd9a0', 48],
      [9.6, 5.4, 6.8, '#bae6fd', 48],
      [0, 5.4, 1.6, '#ffe9bf', 34],
    ];
    const activeSpots = isMobile
      ? [spotDefs[0], spotDefs[1]]
      : lowPower
        ? [spotDefs[0], spotDefs[1], spotDefs[3]]
        : spotDefs;
    activeSpots.forEach(([x, y, z, color, intensity]) => {
      const spot = new THREE.SpotLight(color, intensity, 17, Math.PI / 3.4, 0.8, 1.5);
      spot.position.set(x, y, z);
      spot.target.position.set(x, 0, z);
      scene.add(spot, spot.target);
    });
    // Suspended linear ceiling lights + volumetric cones (hidden on software GL)
    const ceilingRig = buildCeilingLightRig();
    ceilingRig.cones.forEach((c) => { c.visible = cinematic.volumetricCones; });
    scene.add(ceilingRig.group);

    // Desktop keeps the night skyline. Portrait phones use the clean glass
    // backdrop built with the architecture below: towers were covering the
    // top third of the screenshot and making the office look dirty/small.
    if (!portraitMobile) scene.add(buildNightCitySkyline());

    // ---------- CORE PENTHOUSE ARCHITECTURE ----------
    const darkMarbleTex = makeDarkMarbleTexture(maxAniso, 6, 4);
    const marbleBumpTex = makeMarbleBumpTexture(maxAniso, 6, 4);
    const floorRoughTex = makeFloorRoughnessTexture(maxAniso);
    const floorMat = new THREE.MeshPhysicalMaterial({
      map: darkMarbleTex,
      // Slight tint keeps the stone black instead of washed-out grey.
      color: portraitMobile ? '#d7dde8' : '#ffffff',
      bumpMap: marbleBumpTex,
      bumpScale: portraitMobile ? 0.003 : 0.01,
      // Procedural roughness variation: polished slabs, rougher seams/veins.
      roughnessMap: floorRoughTex,
      roughness: portraitMobile ? 0.82 : 1,
      metalness: 0.08,
      clearcoat: portraitMobile ? 0.72 : 0.85,
      clearcoatRoughness: portraitMobile ? 0.16 : 0.22,
      clearcoatRoughnessMap: floorRoughTex,
      envMapIntensity: portraitMobile ? 0.92 : 1.05,
      specularIntensity: 1.1,
    });
    // Marble PBR set: real normal detail + AO in seams over the albedo map.
    const marblePbr = getPbrTextureSet('marble', maxAniso, cinematic.textureSize, 6, 4);
    floorMat.normalMap = marblePbr.normalMap;
    floorMat.normalScale.setScalar(0.38);
    floorMat.aoMap = marblePbr.aoMap;
    floorMat.aoMapIntensity = 0.55;
    const wallPanelTex = makeWallPanelTexture(maxAniso, 10, 1);
    const wallDarkMat = new THREE.MeshPhysicalMaterial({
      map: wallPanelTex, color: portraitMobile ? '#aeb9ca' : '#c8ccd4',
      roughness: portraitMobile ? 0.38 : 0.46, metalness: 0.22,
      bumpMap: wallPanelTex, bumpScale: portraitMobile ? 0.005 : 0.012,
      clearcoat: 0.38, clearcoatRoughness: 0.42, envMapIntensity: 0.62,
    });
    const wallPlainMat = new THREE.MeshPhysicalMaterial({
      // Deep blue-black lacquer/glass, never the flat dirty grey seen on the
      // central spine walls in the phone screenshot.
      color: '#0a101b', roughness: 0.34, metalness: 0.3, envMapIntensity: 0.72,
      clearcoat: 0.62, clearcoatRoughness: 0.24,
      sheen: 0.12, sheenColor: '#1e3a5f', sheenRoughness: 0.65,
    });
    const flutedPbr = getPbrTextureSet('flutedWall', maxAniso, cinematic.textureSize, 10, 1);
    wallDarkMat.normalMap = flutedPbr.normalMap;
    wallDarkMat.normalScale.setScalar(0.65);
    wallDarkMat.roughnessMap = flutedPbr.roughnessMap;
    wallDarkMat.aoMap = flutedPbr.aoMap;
    wallDarkMat.aoMapIntensity = 0.7;
    const trimGoldMat = new THREE.MeshStandardMaterial({
      color: '#C9A23B',
      emissive: '#8A6712',
      emissiveIntensity: 0.34,
      roughness: 0.26,
      metalness: 0.9,
      envMapIntensity: 1.1,
    });
    // HDR-bright LED colour (>1) so only true light strips pass the bloom
    // threshold on desktop; tone mapping keeps them gold in direct render.
    const goldLedMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#FDE68A').multiplyScalar(1.45),
    });
    applyPbrSet(
      trimGoldMat,
      getPbrTextureSet('brushedMetal', maxAniso, cinematic.textureSize, 3, 3),
      { useMap: false, normalScale: 0.22, aoIntensity: 0.45 },
    );
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#b9dcf2',
      transparent: true,
      opacity: 0.16,
      roughness: 0.04,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.5,
      specularIntensity: 1.2,
      iridescence: lowPower ? 0 : 0.22,
      iridescenceIOR: 1.3,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const deskDarkMat = new THREE.MeshPhysicalMaterial({
      color: '#161b24', roughness: 0.28, metalness: 0.3,
      clearcoat: 0.55, clearcoatRoughness: 0.32, envMapIntensity: 0.8,
      sheen: 0.2, sheenColor: '#475569', sheenRoughness: 0.65,
    });

    // Main penthouse marble slab
    const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(36.4, 0.4, 24.4), floorMat);
    floorSlab.position.set(0, -0.2, 0);
    floorSlab.receiveShadow = true;
    scene.add(floorSlab);
    const grandHall = buildGrandHallPanorama({mobile:isMobile,floorMat,goldMat:trimGoldMat,glassMat,darkMat:wallPlainMat});
    scene.add(grandHall.group);
    // Expand the original headquarters into the oceanfront Living Intelligence City.
    // Existing agent desks and backend-linked monitors remain in their original coordinates.
    const livingCityCampus = buildLivingCityCampus({ mobile: isMobile });
    scene.add(livingCityCampus);
    // Owner avatar: a distinct, controllable executive character in the
    // existing Three.js world. Production MetaHuman assets can replace this
    // lightweight rig later without changing movement or interaction hooks.
    const ownerAvatar = new THREE.Group();
    ownerAvatar.name = 'CENTRAMIND_OWNER_AVATAR';
    ownerAvatar.position.set(0, 0, 8.5);
    const suitMat = new THREE.MeshStandardMaterial({ color: '#17283d', roughness: 0.62 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: '#e8edf2', roughness: 0.72 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#bd896b', roughness: 0.78 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#090d16', roughness: 0.5 });
    const goldMatAvatar = new THREE.MeshStandardMaterial({ color: '#c9a23b', metalness: 0.8, roughness: 0.25 });
    const avatarPart = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      ownerAvatar.add(mesh);
      return mesh;
    };
    avatarPart(new THREE.CapsuleGeometry(0.34, 0.76, 4, 8), suitMat, 0, 1.15, 0);
    avatarPart(new THREE.BoxGeometry(0.34, 0.48, 0.16), shirtMat, 0, 1.35, -0.22);
    avatarPart(new THREE.SphereGeometry(0.27, 16, 12), skinMat, 0, 1.92, 0);
    avatarPart(new THREE.BoxGeometry(0.58, 0.12, 0.42), shoeMat, -0.19, 0.16, 0.05);
    avatarPart(new THREE.BoxGeometry(0.58, 0.12, 0.42), shoeMat, 0.19, 0.16, 0.05);
    avatarPart(new THREE.BoxGeometry(0.08, 0.22, 0.035), goldMatAvatar, 0.19, 1.28, -0.31);
    const ownerRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.025, 6, 32), goldMatAvatar);
    ownerRing.rotation.x = -Math.PI / 2;
    ownerRing.position.y = 0.08;
    ownerAvatar.add(ownerRing);
    scene.add(ownerAvatar);
    const ownerKeys = new Set<string>();
    const ownerSpeed = isMobile ? 3.2 : 4.2;
    const ownerMove = (dx: number, dz: number) => {
      const length = Math.hypot(dx, dz) || 1;
      ownerAvatar.position.x = THREE.MathUtils.clamp(ownerAvatar.position.x + (dx / length) * 1.15, -43, 43);
      ownerAvatar.position.z = THREE.MathUtils.clamp(ownerAvatar.position.z + (dz / length) * 1.15, -28, 48);
      controls.target.set(ownerAvatar.position.x, 1.25, ownerAvatar.position.z);
      camera.position.add(new THREE.Vector3(ownerAvatar.position.x - controls.target.x, 0, ownerAvatar.position.z - controls.target.z));
      controls.update();
    };
    ownerMoveRef.current = ownerMove;
    const onOwnerKeyDown = (event: KeyboardEvent) => {
      if (['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(event.key.toLowerCase())) {
        if (!(event.target instanceof HTMLInputElement) && !(event.target instanceof HTMLTextAreaElement)) event.preventDefault();
        ownerKeys.add(event.key.toLowerCase());
      }
    };
    const onOwnerKeyUp = (event: KeyboardEvent) => ownerKeys.delete(event.key.toLowerCase());
    window.addEventListener('keydown', onOwnerKeyDown);
    window.addEventListener('keyup', onOwnerKeyUp);


    // Glowing gold recessed floor inlay strips matching reference photo
    const ledPositions: Array<[number, number, number, number]> = [
      // Outer perimeter
      [0, -11.75, 35.6, 0.1],
      [0, 11.75, 35.6, 0.1],
      [-17.75, 0, 0.1, 23.6],
      [17.75, 0, 0.1, 23.6],
      // Cross structural corridors
      [0, 1.55, 35.4, 0.12],
      [-1.4, 6.6, 0.1, 10.2],
      [1.4, 6.6, 0.1, 10.2],
      // Subtle floor grid inlays
      [-1.4, -5.0, 0.07, 13.0],
      [0, -2.5, 34.0, 0.06],
    ];
    ledPositions.forEach(([x, z, w, d]) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.025, d), goldLedMat);
      strip.position.set(x, 0.015, z);
      scene.add(strip);
    });

    if (portraitMobile) {
      // Clean portrait backdrop: tall blue-black glass with fine gold
      // mullions behind the hero wall. This replaces the skyline towers and
      // fills the upper frame with architecture, not empty black.
      const backdropMat = new THREE.MeshPhysicalMaterial({
        color: '#0d1728', roughness: 0.22, metalness: 0.34,
        clearcoat: 0.78, clearcoatRoughness: 0.18, envMapIntensity: 0.86,
      });
      const backdrop = new THREE.Mesh(new THREE.BoxGeometry(46, 15.5, 0.35), backdropMat);
      backdrop.position.set(0, 2.2, -15.2); backdrop.scale.y=0.28;
      scene.add(backdrop);
      const mullionGeo = new THREE.BoxGeometry(0.055, 15.5, 0.06);
      for (let mx = -21; mx <= 21.01; mx += 3.5) {
        const mullion = new THREE.Mesh(mullionGeo, trimGoldMat);
        mullion.position.set(mx, 7.0, -14.98);
        scene.add(mullion);
      }
      [2.2, 7.0, 11.8].forEach((my) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(46, 0.055, 0.06), trimGoldMat);
        rail.position.set(0, my, -14.98);
        scene.add(rail);
      });

      // South marble terrace: foreground architecture all the way to the
      // chat bar, so the lower portrait frame is floor/LED/planters rather
      // than a black band. It is visual only and outside NPC navigation.
      const terrace = new THREE.Mesh(new THREE.BoxGeometry(44, 0.34, 11.5), floorMat);
      terrace.position.set(0, -0.37, 17.7);
      terrace.receiveShadow = true;
      scene.add(terrace);
      [-7.5, 0, 7.5].forEach((tx) => {
        const terraceLed = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 10.8), goldLedMat);
        terraceLed.position.set(tx, -0.18, 17.7);
        scene.add(terraceLed);
      });
      [14.6, 18.2, 21.8].forEach((tz) => {
        const terraceLine = new THREE.Mesh(new THREE.BoxGeometry(38, 0.025, 0.08), goldLedMat);
        terraceLine.position.set(0, -0.18, tz);
        scene.add(terraceLine);
      });
    }

    // Legacy penthouse outer shell removed; the Living City glass campus now defines the perimeter.

    // Structural south divider separating Trading Floor from Profit Lounge & Research Academy
    const divLeft = new THREE.Mesh(new THREE.BoxGeometry(16.2, 1.35, 0.35), wallPlainMat);
    divLeft.position.set(-9.9, 0.68, 1.6);
    const divRight = new THREE.Mesh(new THREE.BoxGeometry(16.2, 1.35, 0.35), wallPlainMat);
    divRight.position.set(9.9, 0.68, 1.6);
    const divLeftTop = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.08, 0.38), trimGoldMat);
    divLeftTop.position.set(-9.9, 1.38, 1.6);
    const divRightTop = divLeftTop.clone();
    divRightTop.position.x = 9.9;
    scene.add(divLeft, divRight, divLeftTop, divRightTop);

    // Legacy perimeter posts and wall battens removed to avoid duplicate geometry.
    // Glass balustrade with brass handrail on top of the south divider
    [-9.9, 9.9].forEach((cx) => {
      const balGlass = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.72, 0.035), glassMat);
      balGlass.position.set(cx, 1.78, 1.6);
      const handrail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 15.6, 10), trimGoldMat);
      handrail.rotation.z = Math.PI / 2;
      handrail.position.set(cx, 2.16, 1.6);
      scene.add(balGlass, handrail);
      for (let px = -7.2; px <= 7.21; px += 2.4) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.78, 8), trimGoldMat);
        post.position.set(cx + px, 1.78, 1.6);
        scene.add(post);
      }
    });

    // Central sliding glass doorway in the divider opening (animated by NPC proximity)
    const doorway = buildGlassDoorway(3.5, 3.05);
    doorway.group.position.set(0, 0, 1.6);
    scene.add(doorway.group);
    // Glass sidelights flanking the doorway + academy/lounge glass partitions
    const sidelightGeo = new THREE.BoxGeometry(1.5, 3.0, 0.05);
    [-2.55, 2.55].forEach((sx) => {
      const sl = new THREE.Mesh(sidelightGeo, glassMat);
      sl.position.set(sx, 1.5, 1.6);
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.0, 0.08), trimGoldMat);
      mullion.position.set(sx, 1.5, 1.6);
      scene.add(sl, mullion);
    });
    // Glossy light pools on the marble (gradient sprites, additive, cheap):
    // cool spill from the hero screens, warm pools in lounge / academy / entry
    const glowTex = makeGlowGradientTexture(maxAniso);
    const glowPool = (x: number, z: number, w: number, d: number, color: string, opacity: number) => {
      const pool = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshBasicMaterial({
          map: glowTex, color, transparent: true, opacity, depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(x, 0.012, z);
      scene.add(pool);
    };
    glowPool(0, -9.6, 30, 5.2, '#2e6ea8', 0.22);
    glowPool(15.9, -5.5, 4.6, 13, '#2e6ea8', 0.17);
    glowPool(-9.8, 6.9, 13.5, 8.5, '#b97e2e', 0.2);
    glowPool(9.6, 6.9, 13.5, 8.5, '#2e6ea8', 0.16);
    glowPool(0, 10.9, 7.5, 2.6, '#c99a3e', 0.2);
    glowPool(0, 1.6, 5.5, 3.4, '#c99a3e', 0.15);

    // Planar floor reflection (desktop tiers): a real mirrored render of
    // the room, dark-tinted and blended over the polished marble. Phones
    // skip the second scene render and keep clearcoat/env/glow reflections.
    let floorReflector: Reflector | null = null;
    if (cinematic.planarReflectionSize > 0) {
      try {
        floorReflector = new Reflector(new THREE.PlaneGeometry(35.8, 23.8), {
          clipBias: 0.003,
          textureWidth: cinematic.planarReflectionSize,
          textureHeight: cinematic.planarReflectionSize,
          color: 0x5a6678,
          // Custom shader: stock Reflector is an opaque mirror; polished
          // marble needs a faint fresnel reflection over the stone.
          shader: {
            name: 'CentramindMarbleReflection',
            uniforms: {
              color: { value: null },
              tDiffuse: { value: null },
              textureMatrix: { value: null },
              uOpacity: { value: 0.2 },
            },
            vertexShader: `
              uniform mat4 textureMatrix;
              varying vec4 vUvP;
              varying float vFresnel;
              void main() {
                vUvP = textureMatrix * vec4(position, 1.0);
                vec4 worldPos = modelMatrix * vec4(position, 1.0);
                vec3 viewDir = normalize(cameraPosition - worldPos.xyz);
                vec3 worldNormal = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
                vFresnel = pow(1.0 - abs(dot(viewDir, worldNormal)), 1.6);
                gl_Position = projectionMatrix * viewMatrix * worldPos;
              }`,
            fragmentShader: `
              uniform vec3 color;
              uniform sampler2D tDiffuse;
              uniform float uOpacity;
              varying vec4 vUvP;
              varying float vFresnel;
              float blendOverlay(float base, float blend) {
                return base < 0.5 ? 2.0 * base * blend
                  : 1.0 - 2.0 * (1.0 - base) * (1.0 - blend);
              }
              vec3 blendOverlay(vec3 base, vec3 blend) {
                return vec3(
                  blendOverlay(base.r, blend.r),
                  blendOverlay(base.g, blend.g),
                  blendOverlay(base.b, blend.b));
              }
              void main() {
                vec4 base = texture2DProj(tDiffuse, vUvP);
                float alpha = uOpacity * (0.35 + 0.65 * vFresnel);
                gl_FragColor = vec4(blendOverlay(base.rgb, color), alpha);
              }`,
          },
        });
        floorReflector.rotation.x = -Math.PI / 2;
        floorReflector.position.y = 0.006;
        const reflMat = floorReflector.material as THREE.ShaderMaterial;
        reflMat.transparent = true;
        reflMat.depthWrite = false;
        floorReflector.renderOrder = 2;
        scene.add(floorReflector);
      } catch {
        floorReflector = null; // marble clearcoat path remains
      }
    }

    // Contact AO under every desk + hero furniture (grounds objects even
    // with the smaller phone shadow map).
    const contactAo = buildContactAo([
      ...DESK_SLOTS.map((d) => ({ x: d.x, z: d.z, w: 3.1, d: 2.0, rotY: d.rotY })),
      { x: -9.6, z: 7.0, w: 8.6, d: 6.4 },
      { x: -9.6, z: 4.4, w: 5.6, d: 3.4 },
      { x: 9.6, z: 6.9, w: 6.4, d: 6.4 },
      { x: 0, z: 1.6, w: 5.2, d: 2.6 },
      { x: -15.9, z: 6.9, w: 2.6, d: 7.2 },
      { x: 15.9, z: -5.4, w: 2.8, d: 9.5 },
    ], glowTex);
    scene.add(contactAo);

    // Dust motes drifting through the light (adaptive count, one draw).
    let dust: DustField | null = null;
    if (cinematic.dustParticles > 0) {
      dust = buildDustField(cinematic.dustParticles, glowTex);
      scene.add(dust.points);
    }

    // Central dark glass atrium spine separating Profit Lounge (SW) and Research Academy (SE)
    const spineL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.6, 10.2), wallPlainMat);
    spineL.position.set(-1.3, 1.8, 6.8);
    const spineR = spineL.clone();
    spineR.position.x = 1.3;
    const spineGlass = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.6, 9.8), glassMat);
    spineGlass.position.set(-1.3, 1.8, 6.8);
    const spineCapL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 10.2), trimGoldMat);
    spineCapL.position.set(-1.3, 3.64, 6.8);
    const spineLedL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 10.1), goldLedMat);
    spineLedL.position.set(-1.3, 3.69, 6.8);
    const spineCapR = spineCapL.clone();
    spineCapR.position.x = 1.3;
    const spineLedR = spineLedL.clone();
    spineLedR.position.x = 1.3;
    scene.add(spineL, spineR, spineGlass, spineCapL, spineCapR, spineLedL, spineLedR);

    // Front Center Grand Entrance Steps with glowing Gold Crown emblem
    for (let s = 0; s < 3; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.16, 0.9), floorMat);
      step.position.set(0, -0.08 - s * 0.16, 12.6 + s * 0.9);
      const stepLed = new THREE.Mesh(new THREE.BoxGeometry(7.1, 0.03, 0.06), goldLedMat);
      stepLed.position.set(0, -0.01 - s * 0.16, 13.02 + s * 0.9);
      scene.add(step, stepLed);
    }
    const frontCrown = buildGoldCrownMesh(1.35);
    frontCrown.rotation.x = -Math.PI / 2;
    frontCrown.position.set(0, 0.05, 11.4);
    scene.add(frontCrown);

    // Front terrace lush tropical planters framing entrance
    [[-16.2, 12.8], [-5.2, 12.8], [5.2, 12.8], [16.2, 12.8]].forEach(([px, pz]) => {
      const p = buildPottedTropicalPlant(1.25);
      p.position.set(px, -0.2, pz);
      scene.add(p);
    });

    // ---------- NORTH HERO WALLS (EXACT REFERENCE LAYOUT) ----------
    // 1. Top-Left Iconic MT5 Wall Screen (angled slightly inward)
    const mt5Canvas = document.createElement('canvas');
    mt5Canvas.width = 512;
    mt5Canvas.height = 640;
    drawMt5LogoWall(mt5Canvas, mt5StatusLabel, mt5Connected, mt5AccountMode);
    const mt5Tex = new THREE.CanvasTexture(mt5Canvas);
    mt5Tex.colorSpace = THREE.SRGBColorSpace;
    mt5Tex.anisotropy = screenAniso;
    liveCanvasesRef.current.mt5 = { canvas: mt5Canvas, tex: mt5Tex };
    const mt5WallScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(4.8, 4.9),
      new THREE.MeshBasicMaterial({ map: mt5Tex }),
    );
    mt5WallScreen.position.set(-15.8, 2.7, -9.4);
    mt5WallScreen.rotation.y = Math.PI * 0.25;
    scene.add(mt5WallScreen);

    // 2. Cyan Neural Brain Wireframe Screen (north left-center)
    const brainTex = makeBrainWallTexture(maxAniso);
    const brainScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(6.0, 4.5),
      new THREE.MeshBasicMaterial({ map: brainTex }),
    );
    brainScreen.position.set(-9.4, 2.8, -11.74);
    scene.add(brainScreen);

    // 3. Center Hero Wordmark ("30 AI TRADING AGENTS · THE INTELLIGENCE CITY")
    const heroWallTex = makeGoldWallSignTexture('30 AI TRADING AGENTS', 'THE INTELLIGENCE CITY · 24 CORE + 6 SPEC', maxAniso, {
      w: 1280,
      h: 440,
      titleSize: 72,
    });
    const heroWall = new THREE.Mesh(
      new THREE.PlaneGeometry(10.3, 4.05),
      new THREE.MeshBasicMaterial({ map: heroWallTex }),
    );
    heroWall.position.set(-0.4, 2.8, -11.74);
    scene.add(heroWall);
    // Huge grand-hall work board: real queue totals, readable above hero wall.
    {
      const c=document.createElement('canvas');c.width=1600;c.height=300;const x=c.getContext('2d')!;
      x.fillStyle='#061426';x.fillRect(0,0,1600,300);x.strokeStyle='#f3d27a';x.lineWidth=6;x.strokeRect(8,8,1584,284);
      x.fillStyle='#f3d27a';x.font='800 54px system-ui';x.textAlign='center';x.fillText('GRAND HALL · LAVORO AGENTI LIVE',800,72);
      const wt=workTasksRef.current;const done=wt.filter(t=>t.status==='COMPLETATO').length;const run=wt.filter(t=>t.status==='IN_CORSO').length;const queue=wt.filter(t=>t.status==='IN_CODA').length;
      x.fillStyle='#fff';x.font='700 48px system-ui';x.fillText(`30 PC VERI · IN CORSO ${run} · CODA ${queue} · COMPLETATI ${done}`,800,150);
      x.fillStyle='#9fd8ff';x.font='600 38px system-ui';x.fillText(`STUDI ${studies.length} · PAPER ${paperTrades.filter(t=>t.status==='APERTO').length} APERTI · MT5 ${mt5StatusLabel}`,800,220);
      const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=screenAniso;
      const board=new THREE.Mesh(new THREE.PlaneGeometry(24,4.5),new THREE.MeshBasicMaterial({map:tex}));
      board.position.set(0,8.2,-15.45);scene.add(board);
    }

    // 4. Right-Center Live Candlestick Chart Wall
    const candlesCanvas = document.createElement('canvas');
    candlesCanvas.width = 640;
    candlesCanvas.height = 420;
    drawCandlestickWall(candlesCanvas, markets, 'BTCUSD LIVE');
    const candlesTex = new THREE.CanvasTexture(candlesCanvas);
    candlesTex.colorSpace = THREE.SRGBColorSpace;
    candlesTex.anisotropy = screenAniso;
    liveCanvasesRef.current.candles = { canvas: candlesCanvas, tex: candlesTex };
    const candlesWall = new THREE.Mesh(
      new THREE.PlaneGeometry(6.2, 4.5),
      new THREE.MeshBasicMaterial({ map: candlesTex }),
    );
    candlesWall.position.set(8.6, 2.8, -11.74);
    scene.add(candlesWall);

    // 5. Tall Backlit Walnut Bookshelf (top-right corner)
    const northShelf = buildBacklitBookshelf(3.5, 3.55);
    northShelf.position.set(14.8, 0, -11.5);
    scene.add(northShelf);

    // 6. East Panoramic Wall: Giant Blue World Map + Quotes Panel ("REAL DATA / REAL STRATEGIES...")
    const wmCanvas = document.createElement('canvas');
    wmCanvas.width = 1024;
    wmCanvas.height = 512;
    drawWorldMapWall(wmCanvas, markets, mt5StatusLabel, paperTrades.filter((t) => t.status === 'APERTO').length);
    const wmTex = new THREE.CanvasTexture(wmCanvas);
    wmTex.colorSpace = THREE.SRGBColorSpace;
    wmTex.anisotropy = screenAniso;
    liveCanvasesRef.current.worldMap = { canvas: wmCanvas, tex: wmTex };
    const worldWall = new THREE.Mesh(
      new THREE.PlaneGeometry(8.8, 4.4),
      new THREE.MeshBasicMaterial({ map: wmTex }),
    );
    worldWall.position.set(17.74, 2.65, -6.2);
    worldWall.rotation.y = -Math.PI / 2;
    scene.add(worldWall);

    const quotesTex = makeFeatureQuotesTexture(maxAniso);
    const quotesWall = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 3.6),
      new THREE.MeshBasicMaterial({ map: quotesTex }),
    );
    quotesWall.position.set(17.74, 2.4, 0.0);
    quotesWall.rotation.y = -Math.PI / 2;
    scene.add(quotesWall);

    // Architectural screen frames: black bezel slab + brass pinline + top LED
    const frameMat = new THREE.MeshStandardMaterial({ color: '#0a0d13', roughness: 0.32, metalness: 0.65, envMapIntensity: 0.7 });
    const addScreenFrame = (w: number, h: number, x: number, y: number, z: number, ry: number) => {
      const holder = new THREE.Group();
      holder.position.set(x, y, z);
      holder.rotation.y = ry;
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, h + 0.22, 0.09), frameMat);
      bezel.position.z = -0.055;
      const pinline = new THREE.Mesh(new THREE.BoxGeometry(w + 0.26, 0.035, 0.03), trimGoldMat);
      pinline.position.set(0, h / 2 + 0.13, -0.02);
      const underGlow = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.025, 0.025), goldLedMat);
      underGlow.position.set(0, -h / 2 - 0.13, -0.01);
      holder.add(bezel, pinline, underGlow);
      scene.add(holder);
    };
    addScreenFrame(4.8, 4.9, -15.8, 2.7, -9.4, Math.PI * 0.25);
    addScreenFrame(6.0, 4.5, -9.4, 2.8, -11.74, 0);
    addScreenFrame(11.4, 4.5, -0.4, 2.8, -11.74, 0);
    addScreenFrame(6.2, 4.5, 8.6, 2.8, -11.74, 0);
    addScreenFrame(8.8, 4.4, 17.74, 2.65, -6.2, -Math.PI / 2);
    addScreenFrame(3.8, 3.6, 17.74, 2.4, 0.0, -Math.PI / 2);

    // Top-Left Executive Reception Counter w/ Gold Crown + Round Coffee Table
    const receptionDesk = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.02, 0.8), wallPlainMat);
    receptionDesk.position.set(-13.8, 0.51, 0.9);
    const recCrown = buildGoldCrownMesh(0.55);
    recCrown.position.set(-13.8, 0.56, 1.33);
    const execTable = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.06, 24), deskDarkMat);
    execTable.position.set(-12.5, 0.45, -0.6);
    const execBase = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.42, 16), wallDarkMat);
    execBase.position.set(-12.5, 0.21, -0.6);
    scene.add(receptionDesk, recCrown, execTable, execBase);

    // ---------- 30 REALISTIC MULTI-MONITOR TRADING & RESEARCH DESKS ----------
    const monitorScreenBank: Array<{ kind: MonitorAppKind; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture }> = [];
    const screenCache = new Map<MonitorAppKind, THREE.MeshBasicMaterial>();
    (['mt5', 'tradingview', 'quant', 'database', 'ai', 'mql5', 'news', 'backtest'] as MonitorAppKind[]).forEach((k) => {
      const c = document.createElement('canvas');
      c.width = isMobile ? 640 : 768;
      c.height = isMobile ? 360 : 432;
      drawMonitorAppScreen(c, k, markets, paperTrades, studies, news, mt5StatusLabel);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = screenAniso;
      monitorScreenBank.push({ kind: k, canvas: c, tex });
      screenCache.set(k, new THREE.MeshBasicMaterial({ map: tex }));
    });
    liveCanvasesRef.current.monitors = monitorScreenBank;

    const accentByKind: Record<MonitorAppKind, string> = {
      mt5: '#22C55E', tradingview: '#38BDF8', quant: '#A78BFA', database: '#60A5FA',
      ai: '#2DD4BF', mql5: '#F59E0B', news: '#FB7185', backtest: '#F3D27A',
    };
    const kindCycle: MonitorAppKind[] = ['mt5', 'tradingview', 'quant', 'database', 'ai', 'mql5', 'news', 'backtest'];
    const kindForAgent = (idx:number): MonitorAppKind => {
      const ag = agentsRef.current.find(a=>(a.visual.deskIndex??-1)===idx) ?? agentsRef.current[idx];
      const r = `${ag?.role??''} ${ag?.department??''}`.toLowerCase();
      if (/risk|auditor|watchdog|governance/.test(r)) return 'database';
      if (/mql5|execution|ingegneria|sviluppo/.test(r)) return 'mql5';
      if (/ricerca|biblioteca|memoria|quant|backtest/.test(r)) return 'ai';
      if (/macro|news|intelligence/.test(r)) return 'news';
      if (/mercati|analisi/.test(r)) return 'tradingview';
      return DESK_SLOTS[idx].appKind;
    };
    const workScreenMats = new Map<string,THREE.MeshBasicMaterial>();
    const workScreens: Array<{agentId:string;canvas:HTMLCanvasElement;tex:THREE.CanvasTexture}> = [];
    agentsRef.current.forEach((ag)=>{
      const c=document.createElement('canvas'); c.width=isMobile?512:640; c.height=isMobile?288:360;
      const task=workTasksRef.current.find(t=>t.agentId===ag.id&&(t.status==='IN_CORSO'||t.status==='IN_CODA'))??workTasksRef.current.find(t=>t.agentId===ag.id);
      drawAgentWorkScreen(c,ag,task,workTasksRef.current);
      const tex=new THREE.CanvasTexture(c); tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=screenAniso;
      workScreens.push({agentId:ag.id,canvas:c,tex}); workScreenMats.set(ag.id,new THREE.MeshBasicMaterial({map:tex}));
    });
    liveCanvasesRef.current.workScreens = workScreens;
    const deskHitMeshes: THREE.Object3D[] = [];
    DESK_SLOTS.forEach((slot, slotIdx) => {
      const deskGroup = new THREE.Group();
      deskGroup.position.set(slot.x, 0, slot.z);
      deskGroup.rotation.y = slot.rotY;

      // Three distinct live screens per desk: primary app centre, related apps sides
      const primaryKind = kindForAgent(slotIdx);
      const baseIdx = kindCycle.indexOf(primaryKind);
      const sideL = kindCycle[(baseIdx + 3) % kindCycle.length];
      const sideR = kindCycle[(baseIdx + 5) % kindCycle.length];
      const primaryAgent = agentsRef.current.find(a=>(a.visual.deskIndex??-1)===slotIdx) ?? agentsRef.current[slotIdx];
      const ws = buildProfessionalWorkstation(
        [(primaryAgent&&workScreenMats.get(primaryAgent.id))||screenCache.get(primaryKind)!, screenCache.get(sideL)!, screenCache.get(sideR)!],
        accentByKind[primaryKind],
        slotIdx,
        lowPower ? 'lite' : 'full',
      );
      void ws.ledMats;
      deskGroup.add(ws.group);

      // Ergonomic chair positioned flush behind desk (chair side = local -Z)
      const chair = buildExecutiveChair();
      chair.position.set(0, 0, -0.68);
      chair.rotation.y = 0; // backrest on -Z, sitter faces desk (+Z)
      deskGroup.add(chair);

      const deskAgent = agentsRef.current.find(a=>(a.visual.deskIndex??-1)===slotIdx) ?? agentsRef.current[slotIdx];
      deskGroup.traverse(o=>{o.userData.agentId=deskAgent?.id;});
      deskHitMeshes.push(deskGroup);
      scene.add(deskGroup);
    });

    // Strategic indoor palms flanking the Trading Floor
    [[-16.4, -5.8], [-16.4, -0.4], [-1.8, -1.6], [14.8, -1.6], [16.2, -9.8]].forEach(([px, pz]) => {
      const p = buildPottedTropicalPlant(1.0);
      p.position.set(px, 0, pz);
      scene.add(p);
    });

    // ---------- BOTTOM-LEFT: THE PROFIT LOUNGE — PRIVATE REWARD CLUB ----------
    const loungeSignCanvas = document.createElement('canvas');
    loungeSignCanvas.width = 1024;
    loungeSignCanvas.height = 240;
    const lCtx = loungeSignCanvas.getContext('2d');
    if (lCtx) {
      lCtx.fillStyle = '#070a10';
      lCtx.fillRect(0, 0, 1024, 240);
      lCtx.strokeStyle = '#F6D98B';
      lCtx.lineWidth = 4;
      lCtx.beginPath();
      lCtx.moveTo(512 - 42, 66);
      lCtx.lineTo(512 - 50, 26);
      lCtx.lineTo(512 - 18, 46);
      lCtx.lineTo(512, 18);
      lCtx.lineTo(512 + 18, 46);
      lCtx.lineTo(512 + 50, 26);
      lCtx.lineTo(512 + 42, 66);
      lCtx.closePath();
      lCtx.stroke();
      lCtx.textAlign = 'center';
      lCtx.fillStyle = '#F6D98B';
      lCtx.font = '700 58px "Plus Jakarta Sans", system-ui, sans-serif';
      lCtx.fillText('THE PROFIT LOUNGE', 512, 134);
      lCtx.fillStyle = '#E2E8F0';
      lCtx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
      lCtx.fillText(
        profitLounge?.unlocked
          ? `PRIVATE REWARD CLUB · SBLOCCATA (+${profitLounge.netClosedPnlEur.toFixed(2)} €)`
          : 'PRIVATE REWARD CLUB · SERVONO PROFITTI VERIFICATI',
        512,
        186,
        960,
      );
    }
    const loungeSignTex = new THREE.CanvasTexture(loungeSignCanvas);
    loungeSignTex.colorSpace = THREE.SRGBColorSpace;
    loungeSignTex.anisotropy = screenAniso;
    liveCanvasesRef.current.loungeSign = { canvas: loungeSignCanvas, tex: loungeSignTex };
    const loungeSignW = portraitMobile ? 6.3 : 7.6;
    const loungeSignX = portraitMobile ? -8.6 : -9.5;
    const loungeSign = new THREE.Mesh(
      new THREE.PlaneGeometry(loungeSignW, 2.05),
      new THREE.MeshBasicMaterial({ map: loungeSignTex }),
    );
    loungeSign.position.set(loungeSignX, 2.8, 2.28);
    scene.add(loungeSign);
    addScreenFrame(loungeSignW, 2.05, loungeSignX, 2.8, 2.28, 0);

    // Back bar wall behind lounge header
    const loungeBack = new THREE.Mesh(new THREE.BoxGeometry(15.6, 3.8, 0.25), wallPlainMat);
    loungeBack.position.set(-9.6, 1.9, 2.08);
    scene.add(loungeBack);

    // Left Cinema Wall + Curved Bar Counter & Stools
    const cinemaCanvas = document.createElement('canvas');
    cinemaCanvas.width = 768;
    cinemaCanvas.height = 280;
    drawCinemaScreen(cinemaCanvas, profitLounge, studies.length, agentDialogues.length);
    const cinemaTex = new THREE.CanvasTexture(cinemaCanvas);
    cinemaTex.colorSpace = THREE.SRGBColorSpace;
    cinemaTex.anisotropy = screenAniso;
    liveCanvasesRef.current.cinema = { canvas: cinemaCanvas, tex: cinemaTex };
    const cinemaWall = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 2.85),
      new THREE.MeshBasicMaterial({ map: cinemaTex }),
    );
    cinemaWall.position.set(-17.7, 2.4, 7.0);
    cinemaWall.rotation.y = Math.PI / 2;
    scene.add(cinemaWall);
    addScreenFrame(7.2, 2.85, -17.7, 2.4, 7.0, Math.PI / 2);

    const barCounter = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.05, 6.4), deskDarkMat);
    barCounter.position.set(-16.1, 0.52, 7.0);
    const barLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 6.4), goldLedMat);
    barLed.position.set(-15.52, 0.08, 7.0);
    scene.add(barCounter, barLed);
    [-1.8, -0.6, 0.6, 1.8].forEach((dz) => {
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.72, 12), wallDarkMat);
      stool.position.set(-15.1, 0.36, 7.0 + dz);
      scene.add(stool);
    });

    // Warm plush area rug + Curved Sectional Sofa + Billiard Pool Table
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(8.8, 6.8),
      new THREE.MeshStandardMaterial({ map: makePlushRugTexture(maxAniso), roughness: 0.92 }),
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(-10.2, 0.02, 7.4);
    scene.add(rug);

    const sofa = buildCurvedSectionalSofa();
    sofa.position.set(-10.2, 0, 5.6);
    scene.add(sofa);

    const poolTable = buildBilliardPoolTable();
    poolTable.position.set(-10.2, 0, 9.7);
    scene.add(poolTable);

    // Panoramic Glowing Blue Aquarium with animated swimming fish + Bistro Café Tables
    const { group: aquarium, fish } = buildPanoramicAquarium();
    aquarium.position.set(-2.15, 0, 5.2);
    scene.add(aquarium);

    const bistro1 = buildBistroTableSet();
    bistro1.position.set(-4.3, 0, 8.9);
    const bistro2 = buildBistroTableSet();
    bistro2.position.set(-2.6, 0, 10.1);
    scene.add(bistro1, bistro2);

    const loungeShelf = buildBacklitBookshelf(2.35, 2.95);
    loungeShelf.position.set(-4.2, 0, 2.5);
    scene.add(loungeShelf);

    [[-16.4, 3.4], [-16.4, 10.8], [-5.4, 3.2]].forEach(([px, pz]) => {
      const p = buildPottedTropicalPlant(0.95);
      p.position.set(px, 0, pz);
      scene.add(p);
    });

    // ---------- BOTTOM-RIGHT: THE RESEARCH ACADEMY — LEARN • RESEARCH • INNOVATE ----------
    const acadBack = new THREE.Mesh(new THREE.BoxGeometry(15.8, 4.1, 0.25), wallPlainMat);
    acadBack.position.set(9.6, 2.05, 2.08);
    scene.add(acadBack);

    const acadSignTex = makeGoldWallSignTexture('THE RESEARCH ACADEMY', 'LEARN  •  RESEARCH  •  INNOVATE', maxAniso, {
      w: 1200,
      h: 240,
      titleSize: 64,
    });
    const acadSignW = portraitMobile ? 7.3 : 9.2;
    const acadSignX = portraitMobile ? 8.9 : 9.6;
    const acadSign = new THREE.Mesh(
      new THREE.PlaneGeometry(acadSignW, 1.45),
      new THREE.MeshBasicMaterial({ map: acadSignTex }),
    );
    acadSign.position.set(acadSignX, 3.48, 2.28);
    scene.add(acadSign);
    addScreenFrame(acadSignW, 1.45, acadSignX, 3.48, 2.28, 0);

    const matrixCanvas = document.createElement('canvas');
    matrixCanvas.width = 1024;
    matrixCanvas.height = 360;
    drawResearchMatrixWall(matrixCanvas, studies, markets, paperTrades);
    const matrixTex = new THREE.CanvasTexture(matrixCanvas);
    matrixTex.colorSpace = THREE.SRGBColorSpace;
    matrixTex.anisotropy = screenAniso;
    liveCanvasesRef.current.researchMatrix = { canvas: matrixCanvas, tex: matrixTex };
    const matrixWall = new THREE.Mesh(
      new THREE.PlaneGeometry(10.4, 2.05),
      new THREE.MeshBasicMaterial({ map: matrixTex }),
    );
    matrixWall.position.set(9.6, 1.5, 2.28);
    scene.add(matrixWall);
    addScreenFrame(10.4, 2.05, 9.6, 1.5, 2.28, 0);

    // Hero Glowing Holographic Earth Globe on tiered illuminated pedestal + volumetric cyan cone
    const { group: globeGroup, earth: globeEarth, ring1: globeRing1, ring2: globeRing2 } = buildHolographicEarthGlobe(maxAniso);
    globeGroup.position.set(9.6, 0, 7.0);
    globeGroup.scale.setScalar(0.68);
    const volCone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 1.55, 2.7, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.025,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    volCone.position.set(0, 1.9, 0);
    globeGroup.add(volCone);
    scene.add(globeGroup);

    // Flanking Tall Backlit Bookshelves + Illuminated Strategy Whiteboard
    const acadShelfL = buildBacklitBookshelf(2.75, 3.15);
    acadShelfL.position.set(1.9, 0, 4.4);
    acadShelfL.rotation.y = Math.PI / 2;
    const acadShelfR = buildBacklitBookshelf(3.15, 3.25);
    acadShelfR.position.set(17.4, 0, 4.8);
    acadShelfR.rotation.y = -Math.PI / 2;
    scene.add(acadShelfL, acadShelfR);

    const wb = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 2.1),
      new THREE.MeshBasicMaterial({ map: makeResearchWhiteboardTexture(maxAniso) }),
    );
    wb.position.set(17.6, 1.85, 9.4);
    wb.rotation.y = -Math.PI / 2;
    scene.add(wb);
    addScreenFrame(3.2, 2.1, 17.6, 1.85, 9.4, -Math.PI / 2);

    [[2.4, 10.6], [16.4, 10.8]].forEach(([px, pz]) => {
      const p = buildPottedTropicalPlant(0.95);
      p.position.set(px, 0, pz);
      scene.add(p);
    });

    // ---------- 30 REALISTIC DIGITAL PROFESSIONALS ----------
    const sharedGeo: HumanSharedGeo = {
      torsoGeo: new THREE.CylinderGeometry(0.168, 0.128, 0.52, 18),
      skirtGeo: new THREE.CylinderGeometry(0.142, 0.166, 0.24, 18),
      hipGeo: new THREE.SphereGeometry(0.145, 16, 12),
      chestGeo: new THREE.SphereGeometry(0.145, 18, 14),
      shoulderGeo: new THREE.SphereGeometry(0.072, 14, 12),
      headGeo: new THREE.SphereGeometry(0.132, 22, 18),
      neckGeo: new THREE.CylinderGeometry(0.042, 0.052, 0.13, 12),
      armUpperGeo: new THREE.CylinderGeometry(0.056, 0.043, 0.3, 14),
      forearmGeo: new THREE.CylinderGeometry(0.043, 0.033, 0.27, 14),
      elbowGeo: new THREE.SphereGeometry(0.044, 12, 10),
      handGeo: new THREE.SphereGeometry(0.042, 12, 10),
      fingerGeo: new THREE.CapsuleGeometry(0.0062, 0.038, 3, 6),
      thighGeo: new THREE.CylinderGeometry(0.07, 0.054, 0.44, 16),
      shinGeo: new THREE.CylinderGeometry(0.052, 0.036, 0.4, 16),
      kneeGeo: new THREE.SphereGeometry(0.056, 14, 12),
      shoeSoleGeo: new THREE.BoxGeometry(0.092, 0.024, 0.26),
      shoeUpperGeo: new THREE.SphereGeometry(0.052, 14, 12),
      shoeHeelGeo: new THREE.BoxGeometry(0.08, 0.045, 0.07),
      buttonGeo: new THREE.SphereGeometry(0.013, 10, 8),
      cuffGeo: new THREE.CylinderGeometry(0.04, 0.043, 0.045, 12),
    };

    const rigs: NpcRig[] = agentsRef.current.map((ag, idx) =>
      buildRealisticHumanRig(ag, ag.visual.deskIndex ?? idx, sharedGeo, !lowPower));
    const hitMeshes = rigs.map((r) => r.hitMesh);
    rigs.forEach((r) => scene.add(r.root));

    // Raycasting for clicking/hovering agents (throttled on pointermove)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let lastMoveCheck = 0;

    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveCheck < 75) return;
      lastMoveCheck = now;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([...hitMeshes,...deskHitMeshes], true);
      hoveredIdRef.current = hits[0] ? String(hits[0].object.userData.agentId) : null;
      renderer.domElement.style.cursor = hoveredIdRef.current ? 'pointer' : 'grab';
    };

    const handlePointerDown = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([...hitMeshes,...deskHitMeshes], true);
      if (hits[0]) {
        const aid = String(hits[0].object.userData.agentId);
        const found = agentsRef.current.find((a) => a.id === aid);
        if (found) onSelectRef.current(found);
      }
    };

    const handlePointerLeave = () => {
      hoveredIdRef.current = null;
      renderer.domElement.style.cursor = 'grab';
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 1280;
      const h = container.clientHeight || 720;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(w, h);
      const nextPortraitLayout = w < 820 && h > w;
      if (nextPortraitLayout !== portraitLayout) {
        portraitLayout = nextPortraitLayout;
        // Rotation/resize across the portrait boundary gets the correct
        // framing instead of retaining a desktop camera in a phone frame.
        if (!focusedRef.current) {
          const p = cameraPresetFor('overview', portraitLayout);
          desiredPresetRef.current = {
            pos: [...p.pos],
            target: [...p.target],
            toFov: p.fov ?? BASE_FOV,
            duration: 1.6,
            arc: portraitLayout ? 0.8 : 1.4,
            curve: portraitLayout ? 0.3 : 0.8,
          };
        }
      }
      if (w < 820 && composer) {
        // Shrunk to a mobile layout: bloom off for good, direct render.
        bloomFailed = true;
        disposeBloom();
      }
      if (composer) {
        composer.setPixelRatio(bloomPixelRatio());
        composer.setSize(w, h);
      }
    };
    window.addEventListener('resize', handleResize);

    // Animation loop (paced properly on Software WebGL via afterDraw)
    let frameId = 0;
    let disposed = false;
    let prevTime = performance.now();
    let elapsed = 0;
    let fpsEma = 60;
    let lastQualityCheck = 0;
    let lastOverlayUpdate = 0;
    let lastCinemaUpdate = 0;
    // Bloom FPS gate state (desktop only; composer is null elsewhere)
    const mountTime = prevTime;
    let lastBloomCheck = 0;
    let bloomHighStrikes = 0;
    let bloomLowStrikes = 0;
    let cinematicLowStrikes = 0;
    let reflectorDisabled = false;
    let lastOverlaySignature = '';

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = (now - prevTime) / 1000;
      const dt = Math.min(0.08, rawDt);
      let moveX = 0;
      let moveZ = 0;
      if (ownerKeys.has('a') || ownerKeys.has('arrowleft')) moveX -= 1;
      if (ownerKeys.has('d') || ownerKeys.has('arrowright')) moveX += 1;
      if (ownerKeys.has('w') || ownerKeys.has('arrowup')) moveZ -= 1;
      if (ownerKeys.has('s') || ownerKeys.has('arrowdown')) moveZ += 1;
      if (moveX || moveZ) {
        const length = Math.hypot(moveX, moveZ) || 1;
        ownerAvatar.position.x = THREE.MathUtils.clamp(ownerAvatar.position.x + (moveX / length) * ownerSpeed * dt, -43, 43);
        ownerAvatar.position.z = THREE.MathUtils.clamp(ownerAvatar.position.z + (moveZ / length) * ownerSpeed * dt, -28, 48);
        controls.target.set(ownerAvatar.position.x, 1.25, ownerAvatar.position.z);
        camera.position.x += (ownerAvatar.position.x - camera.position.x) * Math.min(1, dt * 2.4);
        camera.position.z += (ownerAvatar.position.z + 7 - camera.position.z) * Math.min(1, dt * 2.4);
      }
      prevTime = now;
      // Adaptive resolution: step pixel ratio down if FPS sags, back up when
      // there is headroom (never on software GL pacing). Mobile reacts
      // faster and may drop to 0.75; its cap stays 1.25 either way.
      if (!isSoftwareGl && rawDt > 0 && rawDt < 0.5) {
        fpsEma = fpsEma * 0.95 + (1 / rawDt) * 0.05;
        if (now - lastQualityCheck > (isMobile ? 1500 : 2500)) {
          lastQualityCheck = now;
          const maxRatio = Math.min(window.devicePixelRatio, pixelCap);
          const minRatio = portraitMobile ? 1.0 : isMobile ? 0.85 : 0.85;
          let nextRatio = pixelRatio;
          if (fpsEma < 42 && pixelRatio > minRatio) {
            nextRatio = Math.max(minRatio, pixelRatio - (isMobile ? 0.1 : 0.25));
          } else if (fpsEma > 55 && pixelRatio < maxRatio) {
            nextRatio = Math.min(maxRatio, pixelRatio + 0.1);
          }
          if (nextRatio !== pixelRatio) {
            pixelRatio = nextRatio;
            renderer.setPixelRatio(pixelRatio);
            if (composer) composer.setPixelRatio(bloomPixelRatio());
          }
        }
        // Cinematic guard: sustained low FPS sheds the planar reflection
        // first (second scene render), then dust/cones — never labels/chat.
        if (now - lastQualityCheck >= 0 && fpsEma < 38) {
          cinematicLowStrikes += 1;
          if (cinematicLowStrikes >= 2 && floorReflector && !reflectorDisabled) {
            reflectorDisabled = true;
            floorReflector.visible = false;
          }
          if (cinematicLowStrikes >= 4) {
            if (dust) dust.points.visible = false;
            ceilingRig.cones.forEach((c) => { c.visible = false; });
          }
        } else if (fpsEma > 50) {
          cinematicLowStrikes = 0;
          if (dust && !dust.points.visible) dust.points.visible = true;
          if (cinematic.volumetricCones) ceilingRig.cones.forEach((c) => { c.visible = true; });
        }
        // Bloom gate: enable only after sustained high FPS past the intro /
        // shader-compile window; auto-off permanently on sustained lag.
        if (composer && !bloomFailed && now - lastBloomCheck > 1000) {
          lastBloomCheck = now;
          if (!bloomEnabled) {
            bloomHighStrikes = fpsEma >= 52 && now - mountTime > 3000 ? bloomHighStrikes + 1 : 0;
            if (bloomHighStrikes >= 2) {
              bloomEnabled = true;
              bloomLowStrikes = 0;
              if (bloomPass) bloomPass.strength = 0; // ramped up below, no pop
            }
          } else {
            bloomLowStrikes = fpsEma < 42 ? bloomLowStrikes + 1 : 0;
            if (bloomLowStrikes >= 2) {
              bloomFailed = true; // no re-enable thrash this session
              disposeBloom();
            }
          }
        }
        if (bloomEnabled && bloomPass && bloomPass.strength < 0.34) {
          bloomPass.strength = Math.min(0.34, bloomPass.strength + dt * 0.34);
        }
      }
      if (!pausedRef.current) elapsed += dt;

      // Animate Holographic Earth Globe in Research Academy
      globeEarth.rotation.y = elapsed * 0.28;
      globeRing1.rotation.z = elapsed * 0.52;
      globeRing2.rotation.z = -elapsed * 0.36;

      // Animate swimming colorful tropical fish in Profit Lounge aquarium
      fish.forEach((f) => {
        const z = Math.sin(elapsed * f.speed + f.phase) * 2.05;
        const dir = Math.cos(elapsed * f.speed + f.phase) >= 0 ? 0 : Math.PI;
        f.mesh.position.z = z;
        f.mesh.position.y = f.baseY + Math.sin(elapsed * 1.4 + f.phase) * 0.08;
        f.mesh.rotation.z = dir;
      });

      // Smooth scripted camera: intro flight, preset dollies, focused agent
      const focusId = focusedRef.current;
      if (focusId) {
        desiredPresetRef.current = null; // focus wins; no stale flight later
        if (camera.fov !== baseFov) {
          camera.fov = baseFov;
          camera.updateProjectionMatrix();
        }
        const rig = rigs.find((r) => r.agentId === focusId);
        if (rig) {
          const slot = DESK_SLOTS[rig.deskIndex % DESK_SLOTS.length];
          const seatedAtDesk = rig.seated && rig.waypoints.length === 0;
          const targetX = seatedAtDesk ? (rig.root.position.x + slot.x) / 2 : rig.root.position.x;
          const targetZ = seatedAtDesk ? (rig.root.position.z + slot.z) / 2 : rig.root.position.z;
          const facing = seatedAtDesk ? slot.rotY : rig.root.rotation.y;
          // Candidate cameras behind/side of agent (never through north wall/floor):
          // choose first inside room and outside furniture obstacles.
          const offsets = [Math.PI, Math.PI * 0.78, -Math.PI * 0.78, Math.PI * 0.55, -Math.PI * 0.55, Math.PI * 0.3, -Math.PI * 0.3, 0];
          let chosen: THREE.Vector3 | null = null;
          for (const off of offsets) {
            const a = facing + off;
            const dist = isMobile ? 4.6 : 4.1;
            const cand = new THREE.Vector3(
              THREE.MathUtils.clamp(targetX + Math.sin(a) * dist, -16.2, 16.2),
              2.55,
              THREE.MathUtils.clamp(targetZ + Math.cos(a) * dist, -10.7, 11.2),
            );
            if (!isPointBlocked({ x: cand.x, z: cand.z }, undefined, 0.25)) { chosen = cand; break; }
          }
          _v1.copy(chosen ?? new THREE.Vector3(
            THREE.MathUtils.clamp(targetX + 2.4, -16.2, 16.2), 3.1,
            THREE.MathUtils.clamp(targetZ + 3.2, -10.7, 11.2),
          ));
          _v2.set(targetX, seatedAtDesk ? 1.18 : 1.3, targetZ);
          camera.position.lerp(_v1, 1 - Math.exp(-3.2 * dt));
          controls.target.lerp(_v2, 1 - Math.exp(-4.2 * dt));
        }
      } else if (desiredPresetRef.current) {
        // Cinematic dolly: smootherstep ease, crane arc + slight lateral
        // curve, FOV settles to base. No jump cuts, user grab cancels it.
        const p = desiredPresetRef.current;
        if (!p.fromPos || !p.fromTarget) {
          p.fromPos = camera.position.clone();
          p.fromTarget = controls.target.clone();
          p.fromFov = camera.fov;
          p.t = 0;
          const dist = p.fromPos.distanceTo(_v1.set(...p.pos));
          p.duration = p.duration ?? THREE.MathUtils.clamp(dist * 0.11, 1.0, 1.9);
          p.arc = p.arc ?? THREE.MathUtils.clamp(dist * 0.055, 0.5, 1.8);
          p.curve = p.curve ?? THREE.MathUtils.clamp(dist * 0.03, 0.2, 0.9);
          // Lateral curve direction: horizontal perpendicular of travel
          p.sideVec = _v2.set(...p.pos).sub(p.fromPos).setY(0).normalize()
            .cross(new THREE.Vector3(0, 1, 0)).multiplyScalar(p.curve);
        }
        p.t = Math.min(1, (p.t ?? 0) + dt / (p.duration ?? 1.9));
        const t = p.t;
        const e = t * t * t * (t * (t * 6 - 15) + 10); // smootherstep
        const bell = Math.sin(e * Math.PI);
        _v1.set(...p.pos);
        _v2.set(...p.target);
        camera.position.lerpVectors(p.fromPos, _v1, e);
        camera.position.y += bell * (p.arc ?? 0);
        if (p.sideVec) camera.position.addScaledVector(p.sideVec, bell);
        controls.target.lerpVectors(p.fromTarget, _v2, e);
        const toFov = p.toFov ?? baseFov;
        const nextFov = THREE.MathUtils.lerp(p.fromFov ?? baseFov, toFov, e);
        if (Math.abs(nextFov - camera.fov) > 0.01) {
          camera.fov = nextFov;
          camera.updateProjectionMatrix();
        }
        if (p.t >= 1) {
          camera.position.set(...p.pos);
          controls.target.set(...p.target);
          camera.fov = toFov;
          camera.updateProjectionMatrix();
          desiredPresetRef.current = null;
        }
      }
      controls.update();

      // Update 30 autonomous specialists
      const curAgents = agentsRef.current;
      const latestDlg = dialoguesRef.current[0] ?? null;
      const dlgAgeMs = latestDlg ? Date.now() - Date.parse(latestDlg.timestamp) : 999999;
      const activeSpeechId = dlgAgeMs < 14000 ? latestDlg?.fromAgentId ?? latestDlg?.toAgentId : null;
      const loungeUnlocked = Boolean(loungeRef.current?.unlocked);
      if (!pausedRef.current) {
        const sep = separateAgents(rigs.map(r=>({id:r.agentId,x:r.root.position.x,z:r.root.position.z,vx:r.waypoints[0]?r.waypoints[0].x-r.root.position.x:0,vz:r.waypoints[0]?r.waypoints[0].z-r.root.position.z:0})));
        sep.forEach((q,i)=>{ if(rigs[i].waypoints.length && !isPointBlocked({x:q.x,z:q.z}, undefined, 0.18)){rigs[i].root.position.x=q.x;rigs[i].root.position.z=q.z;} });
      }

      rigs.forEach((rig, idx) => {
        const ag = curAgents.find((a) => a.id === rig.agentId);
        if (!ag) return;

        // React immediately to owner directive or zone change
        if (ag.directive?.issuedAt !== rig.lastDirectiveStamp || ag.currentZone !== rig.lastZone) {
          rig.lastDirectiveStamp = ag.directive?.issuedAt ?? null;
          rig.lastZone = ag.currentZone;
          if (ag.currentZone === 'profit_lounge' && loungeUnlocked) {
            const spot = PROFIT_LOUNGE_SPOTS.find(q=>q.activity===ag.motivation?.loungeActivity) ?? PROFIT_LOUNGE_SPOTS[idx % PROFIT_LOUNGE_SPOTS.length]; rig.activity=spot.activity;
            rig.targetPos.set(spot.x, 0, spot.z);
            rig.targetRotY = spot.rotY;
            rig.seated = spot.seated;
            rig.waypoints = buildCleanPath(rig.root.position, rig.targetPos);
          } else if (ag.currentZone === 'mercati') {
            const spot = WORLD_WALL_SPOTS[idx % WORLD_WALL_SPOTS.length];
            rig.targetPos.set(spot.x, 0, spot.z);
            rig.targetRotY = spot.rotY;
            rig.seated = false;
            rig.waypoints = buildCleanPath(rig.root.position, rig.targetPos);
          } else if (ag.currentZone === 'riunioni') {
            const spot = EXEC_LOUNGE_SPOTS[idx % EXEC_LOUNGE_SPOTS.length];
            rig.targetPos.set(spot.x, 0, spot.z);
            rig.targetRotY = spot.rotY;
            rig.seated = spot.seated;
            rig.waypoints = buildCleanPath(rig.root.position, rig.targetPos);
          } else {
            rig.targetPos.copy(rig.homePos);
            rig.targetRotY = rig.homeRotY;
            rig.seated = ag.directive?.action !== 'STAND';
            rig.waypoints = buildCleanPath(rig.root.position, rig.targetPos);
          }
          rig.waitTimer = 18 + (idx % 6) * 4;
        }

        // Autonomous purposeful walking when idle & unlocked
        if (!pausedRef.current && !ag.fired && !ag.poweredOff && !ag.directive?.lockedUntilOwnerRelease) {
          if (rig.waypoints.length === 0) {
            rig.waitTimer -= dt;
            if (rig.waitTimer <= 0) {
              rig.missionCycle += 1;
              const cycle = rig.missionCycle;
              const mot = ag.motivation;
              const awayCount = rigs.filter((r) => r.agentId !== rig.agentId && (r.waypoints.length > 0 || r.mission !== 'DESK')).length;
              const pick = awayCount >= 10 ? 'DESK'
                : mot?.nextZone==='profit_lounge' && loungeUnlocked ? 'LOUNGE'
                : mot?.nextZone==='biblioteca' ? 'EXPLORE'
                : mot?.nextZone==='riunioni' ? 'EXEC'
                : mot?.nextZone==='mercati' ? 'WORLD_WALL'
                : cycle % 6 === 5
                ? 'EXPLORE'
                : cycle % 5 === 4 && loungeUnlocked
                  ? 'LOUNGE'
                  : cycle % 4 === 3
                    ? 'WORLD_WALL'
                    : cycle % 4 === 2
                      ? 'EXEC'
                      : 'DESK';
              if (pick === 'EXPLORE') {
                let s = EXPLORE_SPOTS[(idx + cycle) % EXPLORE_SPOTS.length]; if(s.mission==='LOUNGE' && !loungeUnlocked) s=EXPLORE_SPOTS[1];
                rig.targetPos.set(s.x, 0, s.z);
                rig.targetRotY = s.rotY;
                rig.seated = s.seated;
                rig.mission = s.mission;
              } else if (pick === 'LOUNGE') {
                const s = PROFIT_LOUNGE_SPOTS.find(q=>q.activity===ag.motivation?.loungeActivity) ?? PROFIT_LOUNGE_SPOTS[idx % PROFIT_LOUNGE_SPOTS.length]; rig.activity=s.activity;
                rig.targetPos.set(s.x, 0, s.z);
                rig.targetRotY = s.rotY;
                rig.seated = s.seated;
              } else if (pick === 'WORLD_WALL') {
                const s = WORLD_WALL_SPOTS[idx % WORLD_WALL_SPOTS.length];
                rig.targetPos.set(s.x, 0, s.z);
                rig.targetRotY = s.rotY;
                rig.seated = false;
              } else if (pick === 'EXEC') {
                const s = EXEC_LOUNGE_SPOTS[idx % EXEC_LOUNGE_SPOTS.length];
                rig.targetPos.set(s.x, 0, s.z);
                rig.targetRotY = s.rotY;
                rig.seated = s.seated;
              } else {
                rig.targetPos.copy(rig.homePos);
                rig.targetRotY = rig.homeRotY;
                rig.seated = true;
              }
              rig.waypoints = buildCleanPath(rig.root.position, rig.targetPos);
              rig.waitTimer = 16 + (idx % 9) * 2.8;
            }
          }
        }

        // Follow waypoints cleanly
        let walking = false;
        if (!pausedRef.current && rig.waypoints.length > 0) {
          const wp = rig.waypoints[0];
          const dx = wp.x - rig.root.position.x;
          const dz = wp.z - rig.root.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.14) {
            rig.waypoints.shift();
          } else {
            walking = true;
            const spd = 2.0 * dt;
            rig.root.position.x += (dx / dist) * Math.min(spd, dist);
            rig.root.position.z += (dz / dist) * Math.min(spd, dist);
            rig.root.rotation.y = dampAngle(rig.root.rotation.y, Math.atan2(dx, dz), 8, dt);
          }
        }

        // Human-like posture: breathing, blink/gaze, typing forearms, weight shift, gait roll.
        const breath = Math.sin(elapsed * 1.55 + rig.phase);
        rig.torso.scale.y = 1 + breath * 0.012;
        const blinkCycle = (elapsed * 0.42 + rig.phase) % 1;
        const eyeScaleY = blinkCycle > 0.965 ? 0.12 : 1;
        rig.leftEye.scale.y = eyeScaleY;
        rig.rightEye.scale.y = eyeScaleY;
        const gazeX = Math.sin(elapsed * 0.63 + rig.phase * 1.7) * 0.006;
        rig.leftEye.position.x = -0.044 + gazeX;
        rig.rightEye.position.x = 0.044 + gazeX;
        if (walking) {
          const stride = Math.sin(elapsed * 7.2 + rig.phase);
          rig.body.position.y = Math.abs(Math.cos(elapsed * 7.2 + rig.phase)) * 0.035;
          rig.body.rotation.z = stride * 0.035;
          rig.body.rotation.y = stride * 0.045;
          rig.leftLeg.rotation.x = stride * 0.46;
          rig.rightLeg.rotation.x = -stride * 0.46;
          rig.leftShin.rotation.x = 0.1 + Math.max(0, Math.cos(elapsed * 7.2 + rig.phase)) * 0.55;
          rig.rightShin.rotation.x = 0.1 + Math.max(0, -Math.cos(elapsed * 7.2 + rig.phase)) * 0.55;
          rig.leftLeg.rotation.z = 0.025;
          rig.rightLeg.rotation.z = -0.025;
          rig.leftArm.rotation.x = -stride * 0.36;
          rig.rightArm.rotation.x = stride * 0.36;
          rig.leftArm.rotation.z = 0.08;
          rig.rightArm.rotation.z = -0.08;
          rig.leftForearm.rotation.x = -0.28 - Math.max(0, stride) * 0.18;
          rig.rightForearm.rotation.x = -0.28 - Math.max(0, -stride) * 0.18;
          rig.head.rotation.y = Math.sin(elapsed * 1.4 + rig.phase) * 0.08;
          rig.head.rotation.x = 0.03 + Math.sin(elapsed * 3.6 + rig.phase) * 0.018;
          rig.head.rotation.z = -stride * 0.018;
        } else {
          rig.root.rotation.y = dampAngle(rig.root.rotation.y, rig.targetRotY, 6, dt);
          rig.body.rotation.y = Math.sin(elapsed * 0.55 + rig.phase) * 0.018;
          if (rig.seated) {
            rig.body.position.y = -0.355 + breath * 0.006;
            rig.body.rotation.z = Math.sin(elapsed * 0.8 + rig.phase) * 0.012;
            rig.leftLeg.rotation.x = -Math.PI * 0.455;
            rig.rightLeg.rotation.x = -Math.PI * 0.448;
            rig.leftShin.rotation.x = 1.32;
            rig.rightShin.rotation.x = 1.28;
            rig.leftLeg.rotation.z = 0.055;
            rig.rightLeg.rotation.z = -0.055;
            rig.leftArm.rotation.x = -0.4 + Math.sin(elapsed * 5.2 + rig.phase) * 0.03;
            rig.rightArm.rotation.x = -0.4 + Math.cos(elapsed * 5.6 + rig.phase) * 0.03;
            rig.leftArm.rotation.z = 0.15;
            rig.rightArm.rotation.z = -0.15;
            rig.leftForearm.rotation.x = -1.22 + Math.sin(elapsed * 8.4 + rig.phase) * 0.07;
            rig.rightForearm.rotation.x = -1.22 + Math.cos(elapsed * 8.9 + rig.phase) * 0.07;
            rig.head.rotation.x = 0.1 + Math.sin(elapsed * 1.15 + rig.phase) * 0.025;
          } else {
            const weightShift = Math.sin(elapsed * 0.72 + rig.phase);
            rig.body.position.y = breath * 0.006;
            rig.body.position.x = weightShift * 0.012;
            rig.body.rotation.z = weightShift * 0.018;
            rig.leftLeg.rotation.x = weightShift * 0.025;
            rig.rightLeg.rotation.x = -weightShift * 0.025;
            rig.leftShin.rotation.x = 0.03;
            rig.rightShin.rotation.x = 0.03;
            rig.leftLeg.rotation.z = 0.035;
            rig.rightLeg.rotation.z = -0.035;
            rig.leftArm.rotation.x = -0.08 + Math.sin(elapsed * 1.5 + rig.phase) * 0.04;
            rig.rightArm.rotation.x = -0.08 - Math.sin(elapsed * 1.5 + rig.phase) * 0.04;
            rig.leftArm.rotation.z = 0.09;
            rig.rightArm.rotation.z = -0.09;
            rig.leftForearm.rotation.x = -0.18 + Math.sin(elapsed * 1.25 + rig.phase) * 0.035;
            rig.rightForearm.rotation.x = -0.18 - Math.sin(elapsed * 1.25 + rig.phase) * 0.035;
            rig.head.rotation.x = Math.sin(elapsed * 0.95 + rig.phase) * 0.035;
          }
          rig.head.rotation.y = Math.sin(elapsed * 0.9 + rig.phase) * 0.14;
          rig.head.rotation.z = Math.sin(elapsed * 0.67 + rig.phase) * 0.025;
        }
        if (walking || rig.seated) rig.body.position.x = 0;

        if (!walking && rig.activity==='biliardo') {
          rig.body.rotation.x = 0.28 + Math.sin(elapsed*1.8+rig.phase)*0.08;
          rig.rightArm.rotation.x = -0.9 + Math.sin(elapsed*2.4+rig.phase)*0.35;
          rig.leftArm.rotation.x = -0.65;
        } else if (!walking && (rig.activity==='caffe'||rig.activity==='conversazione')) {
          rig.rightForearm.rotation.x = -1.05 + Math.max(0,Math.sin(elapsed*0.9+rig.phase))*0.35;
          rig.head.rotation.y += Math.sin(elapsed*1.2+rig.phase)*0.12;
        } else if (!walking && rig.activity==='acquario') {
          rig.head.rotation.y = Math.sin(elapsed*0.5+rig.phase)*0.22;
        }
        // Lip-sync jaw when agent is speaking
        if (activeSpeechId === rig.agentId) {
          rig.jaw.scale.y = 1 + Math.abs(Math.sin(elapsed * 16)) * 2.6;
          rig.rightArm.rotation.x -= 0.14 + Math.sin(elapsed * 6) * 0.08;
          rig.rightForearm.rotation.x -= 0.28 + Math.sin(elapsed * 7.2) * 0.12;
          rig.head.rotation.x += Math.sin(elapsed * 5.4) * 0.025;
        } else {
          rig.jaw.scale.y = 1;
        }

        // Tablet carried while walking/presenting; headset on at desk for some NPCs
        rig.tablet.visible = walking || (!rig.seated && rig.mission !== 'DESK');
        rig.headset.visible = rig.deskIndex % 3 === 0 && rig.seated && !walking;
        // Standing presentation gesture: periodic point at wall/board with right arm
        if (!walking && !rig.seated && rig.mission !== 'DESK') {
          const gesture = Math.max(0, Math.sin(elapsed * 0.55 + rig.phase * 2.1));
          rig.rightArm.rotation.x -= gesture * 0.85;
          rig.rightForearm.rotation.x -= gesture * 0.25;
          rig.head.rotation.y += gesture * 0.12;
        }
        // Seated mouse work: right hand small lateral moves, head scans monitors
        if (!walking && rig.seated) {
          rig.rightArm.rotation.z = -0.15 + Math.sin(elapsed * 0.9 + rig.phase) * 0.045;
          rig.head.rotation.y = Math.sin(elapsed * 0.45 + rig.phase * 1.3) * 0.3;
        }
      });

      // Sliding glass doorway opens as any NPC approaches, sensor turns green
      {
        let nearest = Infinity;
        rigs.forEach((r) => {
          const d = Math.hypot(r.root.position.x, r.root.position.z - 1.6);
          if (d < nearest) nearest = d;
        });
        const open = THREE.MathUtils.clamp(1 - (nearest - 0.9) / 1.6, 0, 1);
        const slide = open * 1.45;
        doorway.leftPanel.position.x += ((-0.875 - slide) - doorway.leftPanel.position.x) * Math.min(1, dt * 6);
        doorway.rightPanel.position.x += ((0.875 + slide) - doorway.rightPanel.position.x) * Math.min(1, dt * 6);
        doorway.sensorMat.color.set(open > 0.25 ? '#22C55E' : '#64748B');
      }

      if (now-lastCinemaUpdate>500 && liveCanvasesRef.current.cinema) {
        lastCinemaUpdate=now;
        drawCinemaScreen(liveCanvasesRef.current.cinema.canvas, loungeRef.current, studiesRef.current.length, dialoguesRef.current.length, {frame:Math.floor(elapsed*60), time:elapsed, markets:marketsRef.current} as never);
        liveCanvasesRef.current.cinema.tex.needsUpdate=true;
      }
      // Cinematic time-driven layers: sky twinkle, cone shimmer, dust drift,
      // grade grain. All cheap uniform/position updates, no allocations.
      (skyDome.material as THREE.ShaderMaterial).uniforms.uTime.value = elapsed;
      ceilingRig.cones.forEach((c) => {
        const m = c.material as THREE.ShaderMaterial;
        if (m.uniforms?.uTime) m.uniforms.uTime.value = elapsed;
      });
      if (dust && dust.points.visible && !pausedRef.current) dust.update(elapsed);
      grandHall.update(elapsed);
      if (gradePass) gradePass.uniforms.uTime.value = elapsed;

      // Composer (grade + gated bloom) on full desktop; direct ACES render
      // on every other tier and after any composer failure.
      if (composer && cinematic.colorGradePass) {
        try {
          composer.render();
        } catch {
          bloomFailed = true;
          disposeBloom();
          renderer.render(scene, camera);
        }
      } else {
        renderer.render(scene, camera);
      }

      // HTML labels above agents: nearest frustum-visible agents only,
      // max 12 desktop / 4 mobile, greedy screen-space anti-overlap.
      // Focus > hover (3D or label) > speech > nearest. Hover/focus labels
      // expand with detail lines. No occlusion raycast (walls can hide an
      // agent whose label still shows) — frustum + distance + overlap only.
      if (now - lastOverlayUpdate > (isMobile ? 140 : 90)) {
        lastOverlayUpdate = now;
        const w = renderer.domElement.clientWidth;
        const h = renderer.domElement.clientHeight;
        const mobileLayout = isMobile || isSoftwareGl || w < 820;
        const labelCap = mobileLayout ? 2 : 6;
        const maxLabelDist = mobileLayout ? 42 : 46;
        const agentById = new Map(curAgents.map((a) => [a.id, a]));
        interface Candidate {
          rig: NpcRig; ag: Agent; kind: OverlayLabel['kind'];
          priority: number; dist: number; rawX: number; rawY: number;
        }
        const candidates: Candidate[] = [];
        rigs.forEach((rig) => {
          const ag = agentById.get(rig.agentId);
          if (!ag) return;
          const isFocus = focusedRef.current === rig.agentId;
          const isHover = hoveredIdRef.current === rig.agentId || labelHoverIdRef.current === rig.agentId;
          const isSpeech = activeSpeechId === rig.agentId && Boolean(latestDlg);
          const priority = isFocus ? 0 : isHover ? 1 : isSpeech ? 2 : 3;
          _v1.set(rig.root.position.x, rig.root.position.y + 2.04, rig.root.position.z);
          const dist = camera.position.distanceTo(_v1);
          if (priority === 3 && dist > maxLabelDist) return;
          // Behind-camera test in view space, then frustum test in NDC.
          _v2.copy(_v1).applyMatrix4(camera.matrixWorldInverse);
          if (_v2.z > -0.6) return;
          _proj.copy(_v1).project(camera);
          if (_proj.z > 1 || Math.abs(_proj.x) > 1.08 || Math.abs(_proj.y) > 1.08) return;
          candidates.push({
            rig, ag, priority, dist,
            kind: isFocus ? 'focus' : isHover ? 'hover' : isSpeech ? 'speech' : 'agent',
            rawX: (_proj.x * 0.5 + 0.5) * w,
            rawY: (-_proj.y * 0.5 + 0.5) * h,
          });
        });
        candidates.sort((a, b) => a.priority - b.priority || a.dist - b.dist);

        const next: OverlayLabel[] = [];
        const rects: Array<{ x: number; y: number; w: number; h: number }> = [];
        for (const cand of candidates) {
          if (next.length >= labelCap) break;
          const { ag, kind } = cand;
          const expanded = kind === 'hover' || kind === 'focus';
          const speechText = activeSpeechId === ag.id && latestDlg
            ? latestDlg.message
            : undefined;
          const tipW = expanded || kind === 'speech'
            ? Math.min(mobileLayout ? 232 : 252, Math.max(170, w - 16))
            : mobileLayout ? 178 : 204;
          const pnl = measuredPaperPnl(ag);
          const details = expanded
            ? [
                `Stato: ${ag.status} · Zona: ${ag.currentZone}`,
                `Strumento: ${describeAgentWorkstationTool(ag).software}`,
                ag.specialties.length ? `Competenze: ${ag.specialties.slice(0, 3).join(' · ')}` : '',
                pnl.detail,
              ].filter(Boolean)
            : undefined;
          const linesFor = (text: string, charsPerLine: number) => Math.max(1, Math.ceil(text.length / charsPerLine));
          const detailLines = details
            ? details.reduce((sum, line) => sum + linesFor(line, tipW / 5.4), 0)
            : 0;
          const tipH = 18
            + linesFor(`${ag.codeNumber ?? ''} ${ag.name}`, tipW / 6) * 15
            + linesFor(ag.role, tipW / 5.4) * 13
            + linesFor(ag.currentTask || '', tipW / 5.4) * 13
            + linesFor(pnl.label, tipW / 5.4) * 13
            + (details ? detailLines * 13 + 10 : 0)
            + (speechText ? estimateTooltipHeight(speechText, tipW) - 36 : 0);
          // Reserve top NPC badge + bottom camera dock.
          const clamped = clampTooltip(
            cand.rawX - tipW / 2,
            Math.max(mobileLayout ? 44 : 52, cand.rawY - tipH - 8),
            tipW, tipH, w, Math.max(tipH + 56, h - (mobileLayout ? 48 : 64)), 8,
          );
          const rect = { x: clamped.x, y: clamped.y, w: tipW, h: tipH };
          const overlaps = rects.some((r) =>
            rect.x < r.x + r.w + 4 && rect.x + rect.w + 4 > r.x
            && rect.y < r.y + r.h + 4 && rect.y + rect.h + 4 > r.y);
          if (overlaps && cand.priority !== 0) continue;
          rects.push(rect);
          next.push({
            id: ag.id,
            name: ag.name,
            role: ag.role,
            code: ag.codeNumber ?? '',
            task: briefAgentTask(ag),
            pnlLabel: pnl.label,
            pnlTone: pnl.tone,
            x: clamped.x + tipW / 2,
            y: clamped.y + tipH,
            kind,
            text: speechText,
            details,
            opacity: cand.priority < 3 ? 1 : THREE.MathUtils.clamp(1.02 - cand.dist * 0.008, 0.74, 1),
            width: tipW,
            height: tipH,
          });
        }
        const signature = next
          .map((l) => `${l.id}:${l.kind}:${Math.round(l.x)},${Math.round(l.y)}:${l.task}:${l.pnlLabel}:${l.text ?? ''}`)
          .join('|');
        if (signature !== lastOverlaySignature) {
          lastOverlaySignature = signature;
          setLabels(next);
        }
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.removeEventListener('start', onControlStart);
      window.removeEventListener('keydown', onOwnerKeyDown);
      window.removeEventListener('keyup', onOwnerKeyUp);
      ownerMoveRef.current = null;
      controls.dispose();
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('resize', handleResize);
      disposeBloom();
      dust?.dispose();
      if (floorReflector) {
        floorReflector.geometry.dispose();
        (floorReflector.material as THREE.Material).dispose();
        floorReflector.getRenderTarget().dispose();
      }
      skyDome.geometry.dispose();
      (skyDome.material as THREE.Material).dispose();
      contactAo.geometry.dispose();
      (contactAo.material as THREE.Material).dispose();
      scene.environment?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      liveCanvasesRef.current = { monitors: [] };
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleAudio = () => {
    const next = !audioOn;
    setAudioOn(next);
    officeAudio.setEnabled(next);
    if (next) officeAudio.playCue('confirm');
  };

  return (
    <div
      className={`relative w-full overflow-hidden bg-[#090d16] ${
        fullHeight ? 'h-full' : 'h-[560px] rounded-xl border border-[#1e293b]'
      }`}
    >
      <div
        ref={mountRef}
        className="w-full h-full"
        role="img"
        aria-label="Centramind Intelligence City 3D — 30 AI Trading Agents in ufficio finanziario di lusso"
      />

      {/* Mobile cinematic grade: CSS vignette/split-tone wash over the
          canvas (desktop uses the shader grade pass). Labels stay above. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 90% 78% at 50% 44%, transparent 58%, rgba(2,8,18,0.42) 100%), linear-gradient(180deg, rgba(56,130,190,0.05), transparent 34%, transparent 72%, rgba(190,138,52,0.06))',
        }}
      />

      <div className="pointer-events-none absolute top-2 left-2 z-10 hidden rounded-full border border-[#38bdf8]/60 bg-[#07111f]/85 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-[#bae6fd] sm:block">
        30 AI TRADING AGENTS
      </div>

      {/* Agent labels: nearest visible only (max 12 desktop / 4 mobile).
          Hover or keyboard-focus a label to expand details; click selects. */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {labels.map((lb) => (
          <button
            key={lb.id}
            type="button"
            aria-label={`${lb.name}, ${lb.role}. ${lb.task}. ${lb.pnlLabel}`}
            onMouseEnter={() => { labelHoverIdRef.current = lb.id; }}
            onMouseLeave={() => { if (labelHoverIdRef.current === lb.id) labelHoverIdRef.current = null; }}
            onFocus={() => { labelHoverIdRef.current = lb.id; }}
            onBlur={() => { if (labelHoverIdRef.current === lb.id) labelHoverIdRef.current = null; }}
            onClick={() => {
              const found = agentsRef.current.find((a) => a.id === lb.id);
              if (found) onSelectRef.current(found);
            }}
            style={{
              width: lb.width,
              minHeight: lb.height,
              opacity: lb.opacity,
              transform: `translate(${Math.round(lb.x)}px, ${Math.round(lb.y)}px) translate(-50%, -100%)`,
              transition: 'transform 120ms linear, opacity 160ms linear',
            }}
            className={`pointer-events-auto absolute top-0 left-0 px-2.5 py-1 rounded border text-left text-[11px] leading-tight shadow-lg max-w-[calc(100vw-16px)] overflow-hidden [overflow-wrap:anywhere] focus:outline-none focus:ring-2 focus:ring-[#d4af37] ${
              lb.kind === 'speech'
                ? 'bg-[#0b192c]/95 border-[#38bdf8] text-[#e0f2fe]'
                : lb.kind === 'focus'
                  ? 'bg-[#1a150b]/95 border-[#d4af37] text-[#fef3c7]'
                  : lb.kind === 'hover'
                    ? 'bg-[#0f172a]/95 border-[#d4af37] text-white'
                    : 'bg-[#0f172a]/88 border-[#475569] text-white'
            }`}
          >
            <div className="font-semibold break-words">
              {lb.code ? `${lb.code} ` : ''}{lb.name}
            </div>
            <div className="text-[10px] text-[#94a3b8] break-words">{lb.role}</div>
            <div className="text-[10px] text-[#cbd5e1] break-words">{lb.task}</div>
            <div className={`text-[10px] font-semibold leading-snug ${
              lb.pnlTone === 'pos' ? 'text-[#4ade80]' : lb.pnlTone === 'neg' ? 'text-[#f87171]' : 'text-[#fbbf24]'
            }`}>
              {lb.pnlLabel}
            </div>
            {lb.text && <div className="mt-0.5 text-[10px] text-[#bae6fd] leading-snug break-words [overflow-wrap:anywhere]">{lb.text}</div>}
            {lb.details && (
              <div className="mt-1 border-t border-white/15 pt-1 space-y-0.5">
                {lb.details.map((line) => (
                  <div key={line} className="text-[10px] text-[#e2e8f0] leading-snug break-words [overflow-wrap:anywhere]">{line}</div>
                ))}
              </div>
            )}
          </button>
        ))}
      </div>


      {/* Owner movement controls: keyboard on desktop, touch pad on phones. */}
      <div className="absolute left-3 bottom-3 z-20 flex flex-col items-center gap-1 sm:left-4 sm:bottom-4" aria-label="Controlli movimento proprietario">
        <button type="button" onClick={() => ownerMoveRef.current?.(0, -1)} className="h-10 w-10 rounded-lg border border-[#c9a23b]/70 bg-[#0b1322]/90 text-[#f5d477] text-lg shadow-lg" aria-label="Avanti">▲</button>
        <div className="flex gap-1">
          <button type="button" onClick={() => ownerMoveRef.current?.(-1, 0)} className="h-10 w-10 rounded-lg border border-[#c9a23b]/70 bg-[#0b1322]/90 text-[#f5d477] text-lg shadow-lg" aria-label="Sinistra">◀</button>
          <button type="button" onClick={() => ownerMoveRef.current?.(0, 1)} className="h-10 w-10 rounded-lg border border-[#c9a23b]/70 bg-[#0b1322]/90 text-[#f5d477] text-lg shadow-lg" aria-label="Indietro">▼</button>
          <button type="button" onClick={() => ownerMoveRef.current?.(1, 0)} className="h-10 w-10 rounded-lg border border-[#c9a23b]/70 bg-[#0b1322]/90 text-[#f5d477] text-lg shadow-lg" aria-label="Destra">▶</button>
        </div>
        <span className="rounded bg-[#0b1322]/80 px-2 py-0.5 text-[9px] text-[#cbd5e1]">WASD / frecce · Proprietario</span>
      </div>
      {/* Collapsible bottom camera & audio dock (zero side clutter) */}
      <div className="absolute right-2 bottom-2 z-10 flex flex-col items-end gap-1.5 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 sm:items-center">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0b1322]/95 border border-[#334155] text-[10px] font-semibold text-[#e2e8f0] hover:border-[#d4af37] transition-colors"
        >
          {dockOpen ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          {dockOpen ? 'Nascondi viste' : 'Zone 3D'}
        </button>

        {dockOpen && (
          <div className="flex w-[min(92vw,360px)] flex-wrap items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-[#0b1322] border border-[#2a3b55] shadow-2xl sm:w-auto sm:max-w-[92vw]">
            {(Object.keys(CAMERA_PRESETS) as CameraPresetKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                  activePreset === key && !focusedAgentId
                    ? 'bg-[#d4af37] text-[#090d16]'
                    : 'bg-[#162235] text-[#cbd5e1] hover:bg-[#1f314c]'
                }`}
              >
                {CAMERA_PRESETS[key].label}
              </button>
            ))}
            {focusedAgentId && onClearFocusAgent && (
              <button
                type="button"
                onClick={onClearFocusAgent}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#7c2d12] text-[#ffedd5] hover:bg-[#9a3412]"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Esci Cam
              </button>
            )}
            <button
              type="button"
              onClick={toggleAudio}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold ${
                audioOn ? 'bg-[#0369a1] text-white' : 'bg-[#162235] text-[#cbd5e1] hover:bg-[#1f314c]'
              }`}
              aria-label="Attiva o disattiva audio ambientale"
            >
              {audioOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              Audio
            </button>
            <button
              type="button"
              onClick={() => applyPreset('overview', true)}
              className="p-1.5 rounded-md bg-[#162235] text-[#cbd5e1] hover:bg-[#1f314c]"
              aria-label="Reimposta camera 3D"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
