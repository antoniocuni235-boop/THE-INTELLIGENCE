import type { BacktestStrategyKey } from './indicators.js';
import type { PaperTrade, StudyRecord, TradeReviewRecord } from './types.js';

export interface StrategyProfile {
  key: BacktestStrategyKey;
  label: string;
  description: string;
  entryRule: 'trend' | 'mean_reversion' | 'breakout' | 'hybrid';
}

export const STRATEGY_PROFILES: StrategyProfile[] = [
  {
    key: 'regime_adaptive_combo',
    label: 'Regime Adaptive Multi-Factor (MTF)',
    description: 'Combina trend EMA 1h/4h con filtro RSI e stop ATR dinamico; adatta l’ingresso al regime di volatilità.',
    entryRule: 'hybrid',
  },
  {
    key: 'ema_cross_trend',
    label: 'EMA 12/34 Trend Pullback',
    description: 'Segue i trend consolidati su 1h/4h con conferma momentum e trailing stop ATR.',
    entryRule: 'trend',
  },
  {
    key: 'rsi_mean_reversion',
    label: 'RSI 14 Mean Reversion',
    description: 'Cerca rientri da eccessi di ipercomprato/ipervenduto in mercati laterali a volatilità contenuta.',
    entryRule: 'mean_reversion',
  },
  {
    key: 'volatility_breakout',
    label: 'Donchian 20 Volatility Breakout',
    description: 'Entra sulle rotture direzionali confermate da espansione di range, evitando falsi breakout in bassa volatilità.',
    entryRule: 'breakout',
  },
];

export interface StrategyLivePerformance {
  key: BacktestStrategyKey;
  label: string;
  closedTrades: number;
  wins: number;
  losses: number;
  consecutiveLosses: number;
  netPnlEur: number;
  winRatePct: number | null;
  lastBacktestPf: number | null;
  lastBacktestVerdict: string;
  status: 'ATTIVA' | 'SOSPESA_PER_PERDITE' | 'DISPONIBILE' | 'NON PROVATA';
}

function matchStrategyKey(strategyName: string): BacktestStrategyKey {
  const s = strategyName.toLowerCase();
  if (s.includes('rsi') || s.includes('mean reversion')) return 'rsi_mean_reversion';
  if (s.includes('donchian') || s.includes('breakout')) return 'volatility_breakout';
  if (s.includes('ema 12/34') || s.includes('ema cross') || s.includes('trend pullback')) return 'ema_cross_trend';
  return 'regime_adaptive_combo';
}

export function computeStrategyStats(
  closedTrades: PaperTrade[],
  studies: StudyRecord[],
  activeKey: BacktestStrategyKey,
): StrategyLivePerformance[] {
  return STRATEGY_PROFILES.map((profile) => {
    const matched = closedTrades
      .filter((t) => t.status === 'CHIUSO' && matchStrategyKey(t.strategyName) === profile.key)
      .sort((a, b) => Date.parse(b.closedAt ?? b.openedAt) - Date.parse(a.closedAt ?? a.openedAt));

    const wins = matched.filter((t) => t.pnlEur > 0).length;
    const losses = matched.filter((t) => t.pnlEur <= 0).length;
    let consecutiveLosses = 0;
    for (const t of matched) {
      if (t.pnlEur <= 0) consecutiveLosses += 1;
      else break;
    }

    const netPnlEur = Number(matched.reduce((acc, t) => acc + t.pnlEur, 0).toFixed(2));
    const winRatePct = matched.length > 0 ? Number(((wins / matched.length) * 100).toFixed(1)) : null;

    // Look for latest real out-of-sample backtest for this strategy
    const matchingStudy = studies.find(
      (st) => st.backtestSummary && matchStrategyKey(st.backtestSummary.strategyName) === profile.key,
    );
    const lastBacktestPf = matchingStudy?.backtestSummary?.profitFactor ?? null;
    const lastBacktestVerdict = matchingStudy?.backtestSummary?.verdict ?? 'NON PROVATO';

    let status: StrategyLivePerformance['status'] = 'DISPONIBILE';
    if (profile.key === activeKey) {
      status = 'ATTIVA';
    } else if (consecutiveLosses >= 2 || (matched.length >= 3 && netPnlEur < 0)) {
      status = 'SOSPESA_PER_PERDITE';
    } else if (matched.length === 0) {
      status = 'NON PROVATA';
    }

    return {
      key: profile.key,
      label: profile.label,
      closedTrades: matched.length,
      wins,
      losses,
      consecutiveLosses,
      netPnlEur,
      winRatePct,
      lastBacktestPf,
      lastBacktestVerdict,
      status,
    };
  });
}

export function buildPostMortemReview(
  trade: PaperTrade,
  activeStrategy: BacktestStrategyKey,
  stats: StrategyLivePerformance[],
): {
  review: TradeReviewRecord;
  nextStrategyKey: BacktestStrategyKey;
  rotated: boolean;
  rotationReason: string | null;
} {
  const isWin = trade.pnlEur > 0;
  const currentKey = matchStrategyKey(trade.strategyName);
  const currentStat = stats.find((s) => s.key === currentKey);
  const totalCosts = Number((trade.spreadCostEur + trade.slippageCostEur).toFixed(2));

  let diagnosis = '';
  let lesson = '';

  if (isWin) {
    diagnosis = `${trade.ticketId} (${trade.symbol} ${trade.direction}) chiuso in profitto netto ${trade.pnlEur.toFixed(2)} € (${trade.outcome}). Costi inclusi: ${totalCosts.toFixed(2)} €`;
    lesson = 'Allineamento segnale-regime confermato. Mantenere stop loss e dimensione rischio invariata (mai aumentare leva dopo una vincita).';
  } else {
    if (trade.outcome === 'STOP_LOSS') {
      diagnosis = `${trade.ticketId} (${trade.symbol} ${trade.direction}) ha toccato STOP LOSS (${trade.pnlEur.toFixed(2)} €, costi ${totalCosts.toFixed(2)} €). Il prezzo ha invertito contro il segnale "${trade.strategyName}".`;
      lesson = 'Verificare se il regime di volatilità era laterale/rumoroso e se lo spread/costi hanno pesato troppo rispetto allo stop. Ridurre esposizione su asset correlati.';
    } else {
      diagnosis = `${trade.ticketId} (${trade.symbol} ${trade.direction}) chiuso in perdita ${trade.pnlEur.toFixed(2)} € (${trade.outcome}, costi ${totalCosts.toFixed(2)} €).`;
      lesson = 'Rivedere timing di uscita e qualità della conferma multi-timeframe prima del prossimo ingresso.';
    }
  }

  let nextStrategyKey: BacktestStrategyKey = activeStrategy;
  let rotated = false;
  let rotationReason: string | null = null;

  // Automatic strategy rotation: if the active strategy suffers 2+ consecutive losses
  // or negative net PnL over >= 3 closed trades, switch to the best available non-suspended alternative.
  const shouldRotate =
    currentKey === activeStrategy &&
    currentStat &&
    (currentStat.consecutiveLosses >= 2 || (currentStat.closedTrades >= 3 && currentStat.netPnlEur < 0));

  if (shouldRotate) {
    const candidates = stats
      .filter((s) => s.key !== activeStrategy && s.consecutiveLosses < 2)
      .sort((a, b) => {
        // Prefer real positive PnL, then higher backtest profit factor, then fewer losses
        if (b.netPnlEur !== a.netPnlEur) return b.netPnlEur - a.netPnlEur;
        const pfA = a.lastBacktestPf ?? 0;
        const pfB = b.lastBacktestPf ?? 0;
        if (pfB !== pfA) return pfB - pfA;
        return a.losses - b.losses;
      });

    if (candidates.length > 0) {
      nextStrategyKey = candidates[0].key;
      rotated = true;
      rotationReason = `Strategia "${currentStat.label}" sospesa (${currentStat.consecutiveLosses} perdite consecutive, PnL ${currentStat.netPnlEur.toFixed(2)} €). Rotazione automatica verso "${candidates[0].label}" per test PAPER controllato.`;
      lesson = `${lesson} ${rotationReason}`;
    }
  }

  const review: TradeReviewRecord = {
    id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ticketId: trade.ticketId,
    symbol: trade.symbol,
    direction: trade.direction,
    strategyName: trade.strategyName,
    outcome: isWin ? 'WIN' : 'LOSS',
    pnlEur: trade.pnlEur,
    costsEur: totalCosts,
    diagnosis,
    lesson,
    rotatedToStrategy: rotated ? STRATEGY_PROFILES.find((p) => p.key === nextStrategyKey)?.label ?? nextStrategyKey : null,
  };

  return { review, nextStrategyKey, rotated, rotationReason };
}

export function getStrategyProfile(key: BacktestStrategyKey): StrategyProfile {
  return STRATEGY_PROFILES.find((p) => p.key === key) ?? STRATEGY_PROFILES[0];
}
