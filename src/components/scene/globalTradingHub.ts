import * as THREE from 'three';
import type { MarketSnapshot } from '../../shared/types';
import { buildDomeAndOcean } from './domeAndOcean';
import { buildFloorAndRings } from './floorAndRings';
import { buildHoloGlobe } from './holoGlobe';
import { buildArchitecture } from './architectureAndEscalators';
import { buildTradingWall } from './tradingWall';
import { buildWaterfallForeground } from './waterfallForeground';

// Architettura Global Trading Hub (foto padrone 2027-01-02) intorno a
// globo+scrivanie/agenti: cupola/mare, pavimento/anelli, balconate/scale
// mobili, maxischermo, cascata primo piano. Moduli separati in scene/.
export interface HubRefs {
  group: THREE.Group;
  colliders: Array<{ x: number; z: number; r: number; y?: number }>;
  counts: { balconies: number; escalators: number };
  setData: (markets: MarketSnapshot[], mt5Label: string) => void;
  update: (t: number, camPos?: THREE.Vector3) => void;
}

export function buildGlobalTradingHub(mobile: boolean): HubRefs {
  const group = new THREE.Group(); group.name = 'global-trading-hub';
  const arch = buildArchitecture(mobile);
  const wall = buildTradingWall(mobile);
  const falls = buildWaterfallForeground(mobile);
  const globe = buildHoloGlobe();
  group.add(buildFloorAndRings(mobile));
  group.add(arch.group);
  group.add(wall.group);
  group.add(buildDomeAndOcean(mobile));
  group.add(falls.group);
  group.add(globe.group);
  return {
    group,
    colliders: [...arch.colliders, ...falls.colliders],
    counts: arch.counts,
    setData: (markets, mt5Label) => wall.setData(markets, mt5Label),
    update: (t, camPos) => { wall.update(t, camPos); falls.update(t); globe.update(t); },
  };
}
