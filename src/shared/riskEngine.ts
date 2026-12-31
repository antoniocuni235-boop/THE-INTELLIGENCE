import type {
  ApprovalVote,
  OfficeConfig,
  PaperTrade,
  PerformanceStats,
  TradeProposal,
} from './types.js';

export const HARD_MAX_RISK_PCT = 2.0;
export const HARD_MIN_RISK_PCT = 0.25;
export const HARD_MIN_RR = 1.2;
export const HARD_DAILY_STOP_PCT = 6.0;
export const MIN_TRADES_FOR_PROOF = 20;

export const DEFAULT_CONFIG: OfficeConfig = {
  paperCapitalEur: 10000,
  maxRiskPerTradePct: 1.0,
  paperSimulationRiskPct: 1.0,
  maxOpenPositions: 5,
  maxDailyStopPct: 6.0,
  lossCooldownMinutes: 60,
  consecutiveLossesForCooldown: 2,
  maxSpreadPct: 0.45,
  maxDataAgeMinutes: 15,
  autoScanPaused: false,
  scanIntervalSeconds: 300,
  autoStudyIntervalSeconds: 900,
  autoMeetingIntervalSeconds: 1800,
  realMoneyLocked: true,
};

export interface RiskEvaluationResult {
  approved: boolean;
  riskPct: number;
  riskEur: number;
  rewardToRisk: number;
  positionQuantity: number;
  notionalEur: number;
  estimatedSpreadCostEur: number;
  estimatedSlippageCostEur: number;
  votes: ApprovalVote[];
  blockReasons: string[];
}

export function sanitizeConfig(input: Partial<OfficeConfig>, base: OfficeConfig): OfficeConfig {
  const capital =
    typeof input.paperCapitalEur === 'number' && Number.isFinite(input.paperCapitalEur)
      ? Math.max(500, Math.min(1_000_000, input.paperCapitalEur))
      : base.paperCapitalEur;

  const risk =
    typeof input.maxRiskPerTradePct === 'number' && Number.isFinite(input.maxRiskPerTradePct)
      ? Math.max(HARD_MIN_RISK_PCT, Math.min(HARD_MAX_RISK_PCT, input.maxRiskPerTradePct))
      : base.maxRiskPerTradePct;

  const paperSimRiskRaw =
    typeof input.paperSimulationRiskPct === 'number' && Number.isFinite(input.paperSimulationRiskPct)
      ? Math.max(HARD_MIN_RISK_PCT, Math.min(HARD_MAX_RISK_PCT, input.paperSimulationRiskPct))
      : Math.min(HARD_MAX_RISK_PCT, base.paperSimulationRiskPct ?? risk);

  const maxPos =
    typeof input.maxOpenPositions === 'number' && Number.isFinite(input.maxOpenPositions)
      ? Math.max(1, Math.min(12, Math.floor(input.maxOpenPositions)))
      : base.maxOpenPositions;

  const dailyStop =
    typeof input.maxDailyStopPct === 'number' && Number.isFinite(input.maxDailyStopPct)
      ? Math.max(1, Math.min(HARD_DAILY_STOP_PCT, input.maxDailyStopPct))
      : base.maxDailyStopPct;

  const cooldown =
    typeof input.lossCooldownMinutes === 'number' && Number.isFinite(input.lossCooldownMinutes)
      ? Math.max(15, Math.min(1440, Math.floor(input.lossCooldownMinutes)))
      : base.lossCooldownMinutes;

  const maxSpread =
    typeof input.maxSpreadPct === 'number' && Number.isFinite(input.maxSpreadPct)
      ? Math.max(0.05, Math.min(1.5, input.maxSpreadPct))
      : base.maxSpreadPct;

  return {
    ...base,
    paperCapitalEur: Math.round(capital),
    maxRiskPerTradePct: Number(risk.toFixed(2)),
    paperSimulationRiskPct: Number(paperSimRiskRaw.toFixed(2)),
    maxOpenPositions: maxPos,
    maxDailyStopPct: Number(dailyStop.toFixed(2)),
    lossCooldownMinutes: cooldown,
    maxSpreadPct: Number(maxSpread.toFixed(2)),
    autoScanPaused:
      typeof input.autoScanPaused === 'boolean' ? input.autoScanPaused : base.autoScanPaused,
    autoStudyIntervalSeconds:
      typeof input.autoStudyIntervalSeconds === 'number' && Number.isFinite(input.autoStudyIntervalSeconds)
        ? Math.max(300, Math.min(7200, Math.floor(input.autoStudyIntervalSeconds)))
        : base.autoStudyIntervalSeconds,
    autoMeetingIntervalSeconds:
      typeof input.autoMeetingIntervalSeconds === 'number' && Number.isFinite(input.autoMeetingIntervalSeconds)
        ? Math.max(600, Math.min(14400, Math.floor(input.autoMeetingIntervalSeconds)))
        : base.autoMeetingIntervalSeconds,
    realMoneyLocked: true, // Always locked
  };
}

export function calculateDailyPnlEur(trades: PaperTrade[], nowMs: number): number {
  const startOfUtcDay = new Date(nowMs);
  startOfUtcDay.setUTCHours(0, 0, 0, 0);
  const cutoff = startOfUtcDay.getTime();

  return trades.reduce((sum, t) => {
    const openedMs = Date.parse(t.openedAt);
    const closedMs = t.closedAt ? Date.parse(t.closedAt) : 0;
    if (t.status === 'APERTO' || closedMs >= cutoff || openedMs >= cutoff) {
      return sum + t.pnlEur;
    }
    return sum;
  }, 0);
}

export function checkLossCooldown(
  trades: PaperTrade[],
  config: OfficeConfig,
  nowMs: number,
): { active: boolean; remainingMinutes: number; consecutiveLosses: number } {
  const closed = trades
    .filter((t) => t.status === 'CHIUSO' && t.closedAt)
    .sort((a, b) => Date.parse(b.closedAt!) - Date.parse(a.closedAt!));

  let consecutiveLosses = 0;
  for (const t of closed) {
    if (t.pnlEur < 0) {
      consecutiveLosses++;
    } else {
      break;
    }
  }

  if (consecutiveLosses < config.consecutiveLossesForCooldown || closed.length === 0) {
    return { active: false, remainingMinutes: 0, consecutiveLosses };
  }

  const lastLossMs = Date.parse(closed[0].closedAt!);
  const elapsedMinutes = (nowMs - lastLossMs) / 60000;
  const remaining = Math.ceil(config.lossCooldownMinutes - elapsedMinutes);
  if (remaining > 0) {
    return { active: true, remainingMinutes: remaining, consecutiveLosses };
  }
  return { active: false, remainingMinutes: 0, consecutiveLosses };
}

export function evaluateTradeProposal(
  proposal: TradeProposal,
  openTrades: PaperTrade[],
  allTrades: PaperTrade[],
  config: OfficeConfig,
  options: {
    nowMs?: number;
    chiefActive?: boolean;
    riskActive?: boolean;
    watchdogActive?: boolean;
    slippagePct?: number;
  } = {},
): RiskEvaluationResult {
  const nowMs = options.nowMs ?? Date.now();
  const chiefActive = options.chiefActive ?? true;
  const riskActive = options.riskActive ?? true;
  const watchdogActive = options.watchdogActive ?? true;
  const slippagePct = options.slippagePct ?? 0.04;

  const blockReasons: string[] = [];
  const chiefReasons: string[] = [];
  const riskReasons: string[] = [];
  const watchdogReasons: string[] = [];

  // Guard 1: Check strategy names against martingale / grid without stop
  const lowerStrategy = `${proposal.strategyName} ${proposal.reason}`.toLowerCase();
  if (lowerStrategy.includes('martingal') || lowerStrategy.includes('grid senza stop')) {
    const msg = 'Bloccato: vietata martingala o grid senza stop loss.';
    riskReasons.push(msg);
    blockReasons.push(msg);
  }

  // Guard 2: Stop Loss & Take Profit mandatory and geometrically valid
  const entry = proposal.entryPrice;
  const sl = proposal.stopLoss;
  const tp = proposal.takeProfit;
  if (!Number.isFinite(entry) || entry <= 0 || !Number.isFinite(sl) || sl <= 0 || !Number.isFinite(tp) || tp <= 0) {
    const msg = 'Stop Loss, Take Profit o prezzo ingresso non validi.';
    riskReasons.push(msg);
    blockReasons.push(msg);
  }

  const slDistance = proposal.direction === 'LONG' ? entry - sl : sl - entry;
  const tpDistance = proposal.direction === 'LONG' ? tp - entry : entry - tp;
  if (slDistance <= 0) {
    const msg = 'Stop Loss obbligatorio sul lato corretto rispetto all’ingresso.';
    riskReasons.push(msg);
    blockReasons.push(msg);
  }
  if (tpDistance <= 0) {
    const msg = 'Take Profit obbligatorio sul lato corretto rispetto all’ingresso.';
    riskReasons.push(msg);
    blockReasons.push(msg);
  }

  const rewardToRisk = slDistance > 0 && tpDistance > 0 ? tpDistance / slDistance : 0;
  if (rewardToRisk < HARD_MIN_RR) {
    const msg = `Rapporto rendimento/rischio insufficiente (${rewardToRisk.toFixed(2)} < ${HARD_MIN_RR}).`;
    chiefReasons.push(msg);
    blockReasons.push(msg);
  }

  // Guard 3: Market status & data freshness (Watchdog)
  if (proposal.marketStatus !== 'APERTO') {
    const msg = `Mercato non operabile (${proposal.marketStatus}).`;
    watchdogReasons.push(msg);
    blockReasons.push(msg);
  }

  const dataMs = Date.parse(proposal.dataTimestamp);
  const ageMinutes = Number.isFinite(dataMs) ? (nowMs - dataMs) / 60000 : Infinity;
  if (ageMinutes > config.maxDataAgeMinutes || ageMinutes < -5) {
    const msg = `Dati di mercato troppo vecchi (${Number.isFinite(ageMinutes) ? Math.round(ageMinutes) : 'N/A'} min > ${config.maxDataAgeMinutes} min).`;
    watchdogReasons.push(msg);
    blockReasons.push(msg);
  }

  if (proposal.spreadPct > config.maxSpreadPct) {
    const msg = `Spread troppo alto (${proposal.spreadPct.toFixed(2)}% > ${config.maxSpreadPct.toFixed(2)}%).`;
    watchdogReasons.push(msg);
    blockReasons.push(msg);
  }

  if (proposal.highRiskNewsActive) {
    const msg = 'News ad alto impatto attiva sul mercato: nuovi ingressi bloccati.';
    watchdogReasons.push(msg);
    blockReasons.push(msg);
  }

  // Guard 4: Position limits & daily stop (Risk Manager)
  if (openTrades.some((t) => t.symbol === proposal.symbol)) {
    const msg = `Esiste già una posizione PAPER aperta su ${proposal.symbol}.`;
    riskReasons.push(msg);
    blockReasons.push(msg);
  }

  if (openTrades.length >= config.maxOpenPositions) {
    const msg = `Limite massimo posizioni aperte raggiunto (${openTrades.length}/${config.maxOpenPositions}).`;
    riskReasons.push(msg);
    blockReasons.push(msg);
  }

  const effectiveDailyStopPct = Math.min(config.maxDailyStopPct, HARD_DAILY_STOP_PCT);
  const dailyPnl = calculateDailyPnlEur(allTrades, nowMs);
  const dailyStopEur = -(config.paperCapitalEur * effectiveDailyStopPct) / 100;
  if (dailyPnl <= dailyStopEur) {
    const msg = `Daily stop raggiunto (${dailyPnl.toFixed(2)} € <= ${dailyStopEur.toFixed(2)} €).`;
    riskReasons.push(msg);
    blockReasons.push(msg);
  }

  const cooldown = checkLossCooldown(allTrades, config, nowMs);
  if (cooldown.active) {
    const msg = `Cooldown attivo dopo ${cooldown.consecutiveLosses} perdite consecutive (${cooldown.remainingMinutes} min residui).`;
    riskReasons.push(msg);
    blockReasons.push(msg);
  }

  // Guard 5: All three governance agents must be active (not fired / powered off)
  if (!chiefActive) {
    const msg = 'Chief non attivo (spento o licenziato): approvazione impossibile.';
    chiefReasons.push(msg);
    blockReasons.push(msg);
  }
  if (!riskActive) {
    const msg = 'Risk Manager non attivo (spento o licenziato): approvazione impossibile.';
    riskReasons.push(msg);
    blockReasons.push(msg);
  }
  if (!watchdogActive) {
    const msg = 'Watchdog non attivo (spento o licenziato): approvazione impossibile.';
    watchdogReasons.push(msg);
    blockReasons.push(msg);
  }

  // Sizing strictly capped at max 2%
  const safeRiskPct = Math.max(HARD_MIN_RISK_PCT, Math.min(HARD_MAX_RISK_PCT, config.maxRiskPerTradePct));
  const riskEur = Number(((config.paperCapitalEur * safeRiskPct) / 100).toFixed(2));
  const rawQty = slDistance > 0 ? riskEur / slDistance : 0;
  const maxNotional = config.paperCapitalEur * 0.5; // No extreme leverage per single paper ticket
  const cappedQty = entry > 0 && rawQty * entry > maxNotional ? maxNotional / entry : rawQty;
  const positionQuantity = Number(cappedQty.toFixed(6));
  const notionalEur = Number((positionQuantity * entry).toFixed(2));
  const estimatedSpreadCostEur = Number(((notionalEur * proposal.spreadPct) / 100).toFixed(2));
  const estimatedSlippageCostEur = Number(((notionalEur * slippagePct) / 100).toFixed(2));

  const votes: ApprovalVote[] = [
    {
      agentId: 'chief',
      role: 'Chief',
      approved: chiefReasons.length === 0,
      reason:
        chiefReasons.length === 0
          ? `Tesi coerente (${proposal.strategyName}), R:R ${rewardToRisk.toFixed(2)}.`
          : chiefReasons.join(' '),
    },
    {
      agentId: 'risk_manager',
      role: 'Risk Manager',
      approved: riskReasons.length === 0,
      reason:
        riskReasons.length === 0
          ? `Rischio ${safeRiskPct}% (${riskEur.toFixed(2)} €) entro limiti duri, SL presente.`
          : riskReasons.join(' '),
    },
    {
      agentId: 'watchdog',
      role: 'Watchdog',
      approved: watchdogReasons.length === 0,
      reason:
        watchdogReasons.length === 0
          ? `Dati freschi (${proposal.source}), mercato aperto, spread ${proposal.spreadPct.toFixed(2)}%.`
          : watchdogReasons.join(' '),
    },
  ];

  const approved = votes.every((v) => v.approved) && blockReasons.length === 0;
  return {
    approved,
    riskPct: safeRiskPct,
    riskEur,
    rewardToRisk: Number(rewardToRisk.toFixed(2)),
    positionQuantity,
    notionalEur,
    estimatedSpreadCostEur,
    estimatedSlippageCostEur,
    votes,
    blockReasons,
  };
}

export function computePaperTradePnl(
  trade: PaperTrade,
  marketPrice: number,
): { pnlEur: number; pnlPct: number } {
  const diff = trade.direction === 'LONG' ? marketPrice - trade.entryPrice : trade.entryPrice - marketPrice;
  const grossPnl = diff * trade.quantity;
  const netPnl = grossPnl - trade.spreadCostEur - trade.slippageCostEur;
  const pnlPct = trade.notionalEur > 0 ? (netPnl / trade.notionalEur) * 100 : 0;
  return {
    pnlEur: Number(netPnl.toFixed(2)),
    pnlPct: Number(pnlPct.toFixed(2)),
  };
}

export function calculatePerformanceStats(
  trades: PaperTrade[],
  paperCapitalEur: number,
): PerformanceStats {
  const closed = trades
    .filter((t) => t.status === 'CHIUSO' && t.closedAt)
    .sort((a, b) => Date.parse(a.closedAt!) - Date.parse(b.closedAt!));
  const open = trades.filter((t) => t.status === 'APERTO');

  const wins = closed.filter((t) => t.pnlEur > 0);
  const losses = closed.filter((t) => t.pnlEur < 0);
  const grossProfit = wins.reduce((s, t) => s + t.pnlEur, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnlEur, 0));
  const realizedNetPnlEur = Number(closed.reduce((s, t) => s + t.pnlEur, 0).toFixed(2));
  const unrealizedNetPnlEur = Number(open.reduce((s, t) => s + t.pnlEur, 0).toFixed(2));
  const closedCostsEur = closed.reduce((s, t) => s + t.spreadCostEur + t.slippageCostEur, 0);
  const openCostsEur = open.reduce((s, t) => s + t.spreadCostEur + t.slippageCostEur, 0);
  const totalCostsEur = Number((closedCostsEur + openCostsEur).toFixed(2));
  const realizedGrossPnlEur = Number((realizedNetPnlEur + closedCostsEur).toFixed(2));
  const unrealizedGrossPnlEur = Number((unrealizedNetPnlEur + openCostsEur).toFixed(2));
  const totalNetPnlEur = Number((realizedGrossPnlEur + unrealizedGrossPnlEur - totalCostsEur).toFixed(2));
  const netPnlEur = realizedNetPnlEur;

  // Max drawdown on closed equity curve
  let equity = paperCapitalEur;
  let peak = paperCapitalEur;
  let maxDdEur = 0;
  let maxDdPct = 0;
  for (const t of closed) {
    equity += t.pnlEur;
    if (equity > peak) peak = equity;
    const ddEur = peak - equity;
    const ddPct = peak > 0 ? (ddEur / peak) * 100 : 0;
    if (ddEur > maxDdEur) maxDdEur = ddEur;
    if (ddPct > maxDdPct) maxDdPct = ddPct;
  }

  const totalClosedTrades = closed.length;
  const winRatePct =
    totalClosedTrades > 0 ? Number(((wins.length / totalClosedTrades) * 100).toFixed(1)) : null;
  const profitFactor =
    grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : grossProfit > 0 ? null : null;
  const expectancyEur =
    totalClosedTrades > 0 ? Number((netPnlEur / totalClosedTrades).toFixed(2)) : null;

  let verdict: PerformanceStats['verdict'] = 'NON PROVATO';
  let verdictNote = `Pochi dati (${totalClosedTrades}/${MIN_TRADES_FOR_PROOF} trade chiusi): nessun metodo può dirsi provato.`;
  if (totalClosedTrades >= MIN_TRADES_FOR_PROOF) {
    if (netPnlEur < 0 || (profitFactor !== null && profitFactor < 1.0)) {
      verdict = 'NEGATIVO';
      verdictNote = `Aspettativa negativa netta dopo costi (${netPnlEur.toFixed(2)} € su ${totalClosedTrades} trade).`;
    } else {
      verdict = 'IN OSSERVAZIONE';
      verdictNote = `Campione iniziale (${totalClosedTrades} trade). Continuare validazione fuori campione: mai garantito.`;
    }
  }

  return {
    totalClosedTrades,
    openTrades: open.length,
    wins: wins.length,
    losses: losses.length,
    winRatePct,
    profitFactor,
    maxDrawdownEur: Number(maxDdEur.toFixed(2)),
    maxDrawdownPct: Number(maxDdPct.toFixed(2)),
    netPnlEur,
    realizedGrossPnlEur,
    unrealizedGrossPnlEur,
    realizedNetPnlEur,
    unrealizedNetPnlEur,
    totalNetPnlEur,
    totalCostsEur,
    expectancyEur,
    verdict,
    verdictNote,
  };
}
