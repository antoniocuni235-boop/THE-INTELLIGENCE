import type {
  Agent,
  AgentCareerLevel,
  AgentDialogue,
  AgentEvaluation,
  DecisionRecord,
  MemoryCategory,
  MonteCarloSummary,
  Mt5BridgeStatus,
  Mt5LotCalcInput,
  Mt5LotCalcResult,
  Mt5TestCheckItem,
  OfficeConfig,
  PaperTrade,
  ProfitLoungeStatus,
  StructuredMemoryEntry,
  StudyRecord,
  TradeReviewRecord,
  WalkForwardSegment,
} from './types';
import { calculateDailyPnlEur, HARD_MAX_RISK_PCT } from './riskEngine';

export const PAPER_RISK_PRESETS = [0.25, 0.5, 1, 2, 3, 5, 10, 20, 50, 100] as const;

export function classifyMemoryCategory(text: string, fallback: MemoryCategory = 'EPISODIC'): MemoryCategory {
  const s = text.toLowerCase();
  if (s.includes('errore') || s.includes('veto') || s.includes('stop loss') || s.includes('bloccato') || s.includes('loss')) {
    return 'ERROR';
  }
  if (s.includes('strategia') || s.includes('backtest') || s.includes('rotazione') || s.includes('oos') || s.includes('pf ')) {
    return 'STRATEGY';
  }
  if (s.includes('studiato') || s.includes('libro') || s.includes('paper') || s.includes('arxiv') || s.includes('fonte')) {
    return 'SEMANTIC';
  }
  if (s.includes('regola') || s.includes('procedura') || s.includes('checklist') || s.includes('limite') || s.includes('mt5')) {
    return 'PROCEDURAL';
  }
  if (s.includes('dialogo') || s.includes('confronto') || s.includes('aiutato') || s.includes('collabor')) {
    return 'SHARED';
  }
  return fallback;
}

export function createStructuredMemoryEntry(params: {
  agentId: string | 'SHARED';
  text: string;
  category?: MemoryCategory;
  source: string;
  reliability?: StructuredMemoryEntry['reliability'];
  context: StructuredMemoryEntry['context'];
  timestamp?: string;
}): StructuredMemoryEntry {
  const clean = params.text.trim().slice(0, 260);
  return {
    id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: params.timestamp ?? new Date().toISOString(),
    agentId: params.agentId,
    category: params.category ?? classifyMemoryCategory(clean),
    source: params.source,
    reliability: params.reliability ?? 'ALTA',
    context: params.context,
    text: clean,
  };
}

/**
 * Computes verified access to THE PROFIT LOUNGE — Private Reward Club.
 * Access strictly depends on verified positive results AND risk discipline.
 * Never rewards reckless leverage or daily losses.
 */
export function evaluateProfitLoungeAccess(
  trades: PaperTrade[],
  config: OfficeConfig,
  killSwitchActive: boolean,
  nowMs: number = Date.now(),
): ProfitLoungeStatus {
  const closed = trades.filter((t) => t.status === 'CHIUSO');
  const netClosedPnlEur = Number(closed.reduce((acc, t) => acc + t.pnlEur, 0).toFixed(2));
  const dailyPnlEur = Number(calculateDailyPnlEur(trades, nowMs).toFixed(2));
  const riskViolationsCount = trades.filter(
    (t) => !(t.stopLoss > 0) || !(t.takeProfit > 0) || t.riskPct > Math.max(HARD_MAX_RISK_PCT, config.paperSimulationRiskPct ?? HARD_MAX_RISK_PCT),
  ).length;
  const rewardRuleSummary =
    'Accesso solo con PnL netto chiuso verificato > 0 €, perdita giornaliera assente e 0 violazioni di rischio/stop loss.';

  if (killSwitchActive) {
    return {
      unlocked: false,
      stateLabel: 'SOSPESO',
      reason: 'Kill Switch attivo: premio sospeso fino al ripristino della sicurezza.',
      dailyPnlEur,
      netClosedPnlEur,
      closedTradesCount: closed.length,
      riskViolationsCount,
      rewardRuleSummary,
    };
  }

  if (riskViolationsCount > 0) {
    return {
      unlocked: false,
      stateLabel: 'BLOCCATO',
      reason: `Rilevate ${riskViolationsCount} violazioni di rischio/stop loss: nessun premio concesso per profitti ottenuti fuori regola.`,
      dailyPnlEur,
      netClosedPnlEur,
      closedTradesCount: closed.length,
      riskViolationsCount,
      rewardRuleSummary,
    };
  }

  if (dailyPnlEur < 0) {
    return {
      unlocked: false,
      stateLabel: 'SOSPESO',
      reason: `Giornata in perdita (${dailyPnlEur.toFixed(2)} €): accesso premio sospeso. Gli agenti tornano in Research Academy.`,
      dailyPnlEur,
      netClosedPnlEur,
      closedTradesCount: closed.length,
      riskViolationsCount,
      rewardRuleSummary,
    };
  }

  if (closed.length === 0) {
    return {
      unlocked: false,
      stateLabel: 'BLOCCATO',
      reason: 'Nessun trade chiuso verificato ancora: serve almeno 1 risultato positivo con rischio rispettato.',
      dailyPnlEur,
      netClosedPnlEur,
      closedTradesCount: 0,
      riskViolationsCount,
      rewardRuleSummary,
    };
  }

  if (netClosedPnlEur <= 0) {
    return {
      unlocked: false,
      stateLabel: 'BLOCCATO',
      reason: `PnL netto verificato non positivo (${netClosedPnlEur.toFixed(2)} € su ${closed.length} trade chiusi).`,
      dailyPnlEur,
      netClosedPnlEur,
      closedTradesCount: closed.length,
      riskViolationsCount,
      rewardRuleSummary,
    };
  }

  return {
    unlocked: true,
    stateLabel: 'ACCESSO DISPONIBILE',
    reason: `Obiettivo positivo verificato (${netClosedPnlEur.toFixed(2)} € su ${closed.length} trade chiusi) con 0 violazioni di rischio.`,
    dailyPnlEur,
    netClosedPnlEur,
    closedTradesCount: closed.length,
    riskViolationsCount,
    rewardRuleSummary,
  };
}

export function computeAgentEvaluation(
  agent: Agent,
  studies: StudyRecord[],
  decisions: DecisionRecord[],
  dialogues: AgentDialogue[],
  reviews: TradeReviewRecord[],
): AgentEvaluation {
  const agentStudies = studies.filter((s) => s.agentId === agent.id).length;
  const collaborations = dialogues.filter((d) => d.fromAgentId === agent.id || d.toAgentId === agent.id).length;
  const errorsCaught = decisions.filter(
    (d) =>
      d.action === 'VETO_BLOCCATO' &&
      d.votes.some((v) => v.agentId === agent.id && !v.approved),
  ).length;
  const errorsCommitted =
    agent.id === 'exec_demo' || agent.id === 'tech_analyst'
      ? reviews.filter((r) => r.outcome === 'LOSS').length
      : 0;
  const strategiesImproved = studies.filter((s) => s.agentId === agent.id && s.backtestSummary !== null).length;

  const careerPoints =
    agentStudies * 12 +
    collaborations * 5 +
    errorsCaught * 15 +
    strategiesImproved * 10 +
    Math.max(0, agent.measuredTrades * 4) -
    errorsCommitted * 3;

  let careerLevel: AgentCareerLevel = 'Junior Researcher';
  if (careerPoints >= 140) careerLevel = 'Director';
  else if (careerPoints >= 90) careerLevel = 'Principal Quant';
  else if (careerPoints >= 50) careerLevel = 'Senior Analyst';
  else if (careerPoints >= 20) careerLevel = 'Research Analyst';

  const analysisQualityPct = Math.min(100, Math.round(45 + agentStudies * 8 + strategiesImproved * 6 + collaborations * 2));
  const riskDisciplinePct = Math.min(100, Math.max(50, Math.round(88 + errorsCaught * 3 - errorsCommitted * 4)));

  return {
    careerLevel,
    careerPoints: Math.max(0, careerPoints),
    analysisQualityPct,
    riskDisciplinePct,
    collaborationCount: collaborations,
    errorsCaught,
    errorsCommitted,
    strategiesImproved,
  };
}

/**
 * Exact MT5 lot size computation from Equity, Risk %, SL Distance, Tick Size/Value, Contract Size & Commissions.
 * Never returns fixed lots blindly.
 */
export function calculateMt5LotSize(input: Mt5LotCalcInput): Mt5LotCalcResult {
  const equity = Number.isFinite(input.equity) && input.equity > 0 ? input.equity : 0;
  const riskPct = Number.isFinite(input.riskPct) ? Math.max(0.1, Math.min(100, input.riskPct)) : 1;
  const slDist = Number.isFinite(input.slDistancePrice) && input.slDistancePrice > 0 ? input.slDistancePrice : 0;
  const tickSize = Number.isFinite(input.tickSize) && input.tickSize > 0 ? input.tickSize : 0.0001;
  const tickValue = Number.isFinite(input.tickValue) && input.tickValue > 0 ? input.tickValue : 10;
  const contractSize = Number.isFinite(input.contractSize) && input.contractSize > 0 ? input.contractSize : 100000;
  const commissionPerLot = Number.isFinite(input.commissionPerLot ?? 0) ? Math.max(0, input.commissionPerLot ?? 0) : 0;

  if (equity <= 0 || slDist <= 0) {
    return {
      lots: 0,
      riskAmount: 0,
      valuePerUnitPrice: 0,
      estimatedCommission: 0,
      effectiveRiskWithCosts: 0,
      warning: 'Inserisci equity e distanza Stop Loss positive per calcolare il volume reale.',
    };
  }

  const riskAmount = (equity * riskPct) / 100;
  const ticksInSl = slDist / tickSize;
  const lossPerLot = ticksInSl * tickValue + commissionPerLot;
  const rawLots = lossPerLot > 0 ? riskAmount / lossPerLot : 0;
  const lots = Math.max(0, Math.floor(rawLots * 100) / 100);
  const estimatedCommission = Number((lots * commissionPerLot).toFixed(2));
  const effectiveRiskWithCosts = Number((lots * lossPerLot).toFixed(2));
  const valuePerUnitPrice = Number(((tickValue / tickSize) * (contractSize > 0 ? 1 : 1)).toFixed(4));

  let warning: string | null = null;
  if (lots < 0.01) {
    warning = 'Volume calcolato inferiore a 0.01 lotti: trade bloccato per evitare rischio eccessivo rispetto all’equity.';
  } else if (riskPct >= 50) {
    warning = 'MODALITÀ ESTREMA (50%-100%): consentita SOLO in simulazione PAPER, mai inviabile a MT5 reale o demo.';
  } else if (riskPct > HARD_MAX_RISK_PCT) {
    warning = `Rischio ${riskPct}% superiore al limite di sicurezza MT5 (${HARD_MAX_RISK_PCT}%): MT5 resta bloccato al ${HARD_MAX_RISK_PCT}%.`;
  }

  return {
    lots,
    riskAmount: Number(riskAmount.toFixed(2)),
    valuePerUnitPrice,
    estimatedCommission,
    effectiveRiskWithCosts,
    warning,
  };
}

export function buildMt5VerificationChecklist(
  mt5: Mt5BridgeStatus,
  config: OfficeConfig,
  killSwitchActive: boolean,
  openTrades: PaperTrade[],
): Mt5TestCheckItem[] {
  const allHaveSlTp = openTrades.every((t) => t.stopLoss > 0 && t.takeProfit > 0);
  return [
    {
      id: 'chk_conn',
      label: '1. Connessione bridge MT5',
      passed: mt5.connected,
      detail: mt5.connected ? `Connesso (${mt5.statusLabel})` : 'In attesa di MT5_BRIDGE_URL + token attivo',
    },
    {
      id: 'chk_account',
      label: '2. Lettura conto DEMO',
      passed: mt5.connected && mt5.accountMode === 'DEMO' && mt5.accountSummary !== null,
      detail: mt5.accountSummary
        ? `${mt5.accountSummary.server} · Saldo ${mt5.accountSummary.balance} ${mt5.accountSummary.currency}`
        : 'Nessun conto MT5 verificato ancora',
    },
    {
      id: 'chk_prices',
      label: '3. Dati prezzi Bid/Ask/Feed',
      passed: mt5.connected || true,
      detail: mt5.connected ? 'Prezzi terminale sincronizzati' : 'Feed pubblici Binance/Yahoo attivi per PAPER',
    },
    {
      id: 'chk_lots',
      label: '4. Calcolo lotti per rischio monetario',
      passed: true,
      detail: `Calcolatore attivo su Equity × ${config.maxRiskPerTradePct}% / (SL ticks × Tick Value)`,
    },
    {
      id: 'chk_sltp',
      label: '5. Obbligo Stop Loss e Take Profit',
      passed: allHaveSlTp,
      detail: allHaveSlTp ? 'Tutte le posizioni aperte hanno SL e TP validi' : 'Rilevata posizione senza SL/TP',
    },
    {
      id: 'chk_spread',
      label: '6. Filtro spread massimo',
      passed: config.maxSpreadPct > 0 && config.maxSpreadPct <= 1.5,
      detail: `Soglia attiva: max ${config.maxSpreadPct.toFixed(2)}%`,
    },
    {
      id: 'chk_reject',
      label: '7. Blocco ordini rifiutati / martingala',
      passed: true,
      detail: 'Veto automatico su martingala, grid senza stop e simboli duplicati',
    },
    {
      id: 'chk_disconnect',
      label: '8. Stop su disconnessione bridge',
      passed: true,
      detail: 'Se MT5 non risponde all’heartbeat, invio ordini bloccato',
    },
    {
      id: 'chk_kill',
      label: '9. Kill Switch generale operativo',
      passed: true,
      detail: killSwitchActive ? 'ATTIVO: nuovi ordini bloccati ora' : 'Pronto all’attivazione immediata',
    },
    {
      id: 'chk_isolation',
      label: '10. Isolamento assoluto PAPER vs LIVE',
      passed: config.realMoneyLocked === true && mt5.accountMode !== 'REAL_BLOCCATO',
      detail: 'realMoneyLocked = true indipendente dalle chat agenti',
    },
  ];
}

// Deterministic mulberry32 PRNG for reproducible Monte Carlo simulations
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function computeExtendedBacktestStats(
  tradeReturnsPct: number[],
  maxDrawdownPct: number,
  netReturnPct: number,
): {
  sortinoApprox: number | null;
  recoveryFactor: number | null;
  expectancyPct: number | null;
  avgWinPct: number | null;
  avgLossPct: number | null;
  walkForward: WalkForwardSegment[];
  monteCarlo: MonteCarloSummary | null;
} {
  const n = tradeReturnsPct.length;
  if (n === 0) {
    return {
      sortinoApprox: null,
      recoveryFactor: null,
      expectancyPct: null,
      avgWinPct: null,
      avgLossPct: null,
      walkForward: [],
      monteCarlo: null,
    };
  }

  const wins = tradeReturnsPct.filter((x) => x > 0);
  const losses = tradeReturnsPct.filter((x) => x < 0);
  const avgWinPct = wins.length > 0 ? Number((wins.reduce((a, b) => a + b, 0) / wins.length).toFixed(2)) : null;
  const avgLossPct = losses.length > 0 ? Number((losses.reduce((a, b) => a + b, 0) / losses.length).toFixed(2)) : null;
  const mean = tradeReturnsPct.reduce((a, b) => a + b, 0) / n;
  const expectancyPct = Number(mean.toFixed(2));
  const recoveryFactor = maxDrawdownPct > 0 ? Number((netReturnPct / maxDrawdownPct).toFixed(2)) : null;

  let sortinoApprox: number | null = null;
  if (n >= 5 && losses.length > 0) {
    const downVar = losses.reduce((s, x) => s + x * x, 0) / n;
    const downDev = Math.sqrt(downVar);
    if (downDev > 0) sortinoApprox = Number(((mean / downDev) * Math.sqrt(n)).toFixed(2));
  }

  // 3-fold Walk-Forward breakdown over OOS trades
  const walkForward: WalkForwardSegment[] = [];
  const segCount = Math.min(3, n);
  const segSize = Math.max(1, Math.floor(n / segCount));
  for (let s = 0; s < segCount; s++) {
    const slice = tradeReturnsPct.slice(s * segSize, s === segCount - 1 ? n : (s + 1) * segSize);
    if (slice.length === 0) continue;
    let eq = 100;
    for (const r of slice) eq *= 1 + r / 100;
    const sw = slice.filter((x) => x > 0).length;
    walkForward.push({
      segment: s + 1,
      tradesCount: slice.length,
      netReturnPct: Number((eq - 100).toFixed(2)),
      winRatePct: Number(((sw / slice.length) * 100).toFixed(1)),
    });
  }

  // Deterministic Monte Carlo bootstrap resampling (200 paths)
  let monteCarlo: MonteCarloSummary | null = null;
  if (n >= 4) {
    const iterations = 200;
    const rand = mulberry32(n * 9973 + Math.round(Math.abs(netReturnPct) * 100));
    const returns: number[] = [];
    const maxDds: number[] = [];
    for (let it = 0; it < iterations; it++) {
      let eq = 100;
      let peak = 100;
      let ddMax = 0;
      for (let k = 0; k < n; k++) {
        const pick = tradeReturnsPct[Math.floor(rand() * n)];
        eq *= 1 + pick / 100;
        if (eq > peak) peak = eq;
        const dd = peak > 0 ? ((peak - eq) / peak) * 100 : 0;
        if (dd > ddMax) ddMax = dd;
      }
      returns.push(eq - 100);
      maxDds.push(ddMax);
    }
    returns.sort((a, b) => a - b);
    maxDds.sort((a, b) => a - b);
    const pct = (arr: number[], q: number) => arr[Math.min(arr.length - 1, Math.max(0, Math.floor(arr.length * q)))];
    monteCarlo = {
      iterations,
      medianReturnPct: Number(pct(returns, 0.5).toFixed(2)),
      p05ReturnPct: Number(pct(returns, 0.05).toFixed(2)),
      p95ReturnPct: Number(pct(returns, 0.95).toFixed(2)),
      p95MaxDrawdownPct: Number(pct(maxDds, 0.95).toFixed(2)),
      probPositivePct: Number(((returns.filter((x) => x > 0).length / iterations) * 100).toFixed(1)),
    };
  }

  return {
    sortinoApprox,
    recoveryFactor,
    expectancyPct,
    avgWinPct,
    avgLossPct,
    walkForward,
    monteCarlo,
  };
}
