import type { Agent, AgentWorkTask, MarketSnapshot, PaperTrade, StudyRecord } from '../../shared/types';
import { buildPhotoScene, type PhotoSceneRefs } from '../photoScene';

// Scrivanie curve + 30 agenti veri seduti ai PC (monitor live con task/
// mercato/log reali, click per focus camera, LOD lontano). Implementazione
// in photoScene.ts: disposizione ad archi fronte/lati come foto Hub,
// globo olografico centrale incluso.
export function buildDesksAndAgents(opts: {
  mobile: boolean; agents: Agent[]; markets?: MarketSnapshot[];
  workTasks?: AgentWorkTask[]; studies?: StudyRecord[];
  paperTrades?: PaperTrade[]; mt5Label?: string;
}): PhotoSceneRefs {
  return buildPhotoScene(opts);
}
