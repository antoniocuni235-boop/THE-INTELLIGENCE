import type { BacktestMetrics, Candle, TimeframeSummary } from './types.js';
import { computeExtendedBacktestStats } from './intelligenceCity.js';

export function calculateEMA(values: number[], period: number): Array<number | null> {
  const result: Array<number | null> = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period) return result;

  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += values[i];
  }
  let ema = sum / period;
  result[period - 1] = ema;

  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    result[i] = ema;
  }
  return result;
}

export function calculateRSI(closes: number[], period = 14): Array<number | null> {
  const result: Array<number | null> = new Array(closes.length).fill(null);
  if (closes.length <= period) return result;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum += Math.abs(diff);
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  result[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    result[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return result;
}

export function calculateATR(candles: Candle[], period = 14): Array<number | null> {
  const result: Array<number | null> = new Array(candles.length).fill(null);
  if (candles.length <= period) return result;

  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const high = candles[i].high;
    const low = candles[i].low;
    const prevClose = candles[i - 1].close;
    const tr = Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose));
    trs.push(tr);
  }

  let sum = 0;
  for (let i = 0; i < period; i++) sum += trs[i];
  let atr = sum / period;
  result[period] = atr;

  for (let i = period; i < trs.length; i++) {
    atr = (atr * (period - 1) + trs[i]) / period;
    result[i + 1] = atr;
  }
  return result;
}

export function summarizeTimeframe(
  candles: Candle[],
  timeframe: '15m' | '1h' | '4h' | '1d',
  source: string,
): TimeframeSummary {
  if (candles.length < 2) {
    return {
      timeframe,
      trend: 'LATERALE',
      ema20: null,
      ema50: null,
      rsi14: null,
      atr14: null,
      changePct: null,
      candleCount: candles.length,
      source,
    };
  }

  const closes = candles.map((c) => c.close);
  const ema20Arr = calculateEMA(closes, 20);
  const ema50Arr = calculateEMA(closes, 50);
  const rsiArr = calculateRSI(closes, 14);
  const atrArr = calculateATR(candles, 14);

  const lastIdx = closes.length - 1;
  const ema20 = ema20Arr[lastIdx];
  const ema50 = ema50Arr[lastIdx];
  const rsi14 = rsiArr[lastIdx];
  const atr14 = atrArr[lastIdx];
  const prevClose = closes[Math.max(0, lastIdx - 1)];
  const changePct = prevClose > 0 ? ((closes[lastIdx] - prevClose) / prevClose) * 100 : null;

  let trend: TimeframeSummary['trend'] = 'LATERALE';
  if (ema20 !== null && ema50 !== null) {
    const spreadRatio = (ema20 - ema50) / ema50;
    if (spreadRatio > 0.002 && closes[lastIdx] >= ema20) {
      trend = 'RIALZISTA';
    } else if (spreadRatio < -0.002 && closes[lastIdx] <= ema20) {
      trend = 'RIBASSISTA';
    }
  } else if (changePct !== null) {
    if (changePct > 0.5) trend = 'RIALZISTA';
    else if (changePct < -0.5) trend = 'RIBASSISTA';
  }

  return {
    timeframe,
    trend,
    ema20: ema20 !== null ? Number(ema20.toPrecision(6)) : null,
    ema50: ema50 !== null ? Number(ema50.toPrecision(6)) : null,
    rsi14: rsi14 !== null ? Number(rsi14.toFixed(1)) : null,
    atr14: atr14 !== null ? Number(atr14.toPrecision(5)) : null,
    changePct: changePct !== null ? Number(changePct.toFixed(2)) : null,
    candleCount: candles.length,
    source,
  };
}

export type BacktestStrategyKey =
  | 'ema_cross_trend'
  | 'rsi_mean_reversion'
  | 'volatility_breakout'
  | 'regime_adaptive_combo';

export interface BacktestOptions {
  symbol: string;
  timeframe: string;
  source: string;
  strategyKey: BacktestStrategyKey;
  strategyName: string;
  spreadPct?: number;
  slippagePct?: number;
  commissionPct?: number;
  riskPerTradePct?: number;
  nowIso?: string;
}

/**
 * Deterministic out-of-sample backtest engine.
 * Splits candles 60% in-sample / 40% out-of-sample and measures ONLY out-of-sample
 * trades with spread, slippage, and commissions deducted.
 */
export function runOutOfSampleBacktest(
  candles: Candle[],
  options: BacktestOptions,
): BacktestMetrics {
  const spreadPct = options.spreadPct ?? 0.08;
  const slippagePct = options.slippagePct ?? 0.04;
  const commissionPct = options.commissionPct ?? 0.06;
  const riskPct = Math.min(2.0, Math.max(0.25, options.riskPerTradePct ?? 1.0));
  const roundTripCostPct = spreadPct + slippagePct + commissionPct * 2;
  const testedAt = options.nowIso ?? new Date().toISOString();

  if (candles.length < 200) {
    return {
      symbol: options.symbol,
      timeframe: options.timeframe,
      strategyName: options.strategyName,
      candlesCount: candles.length,
      inSampleCount: Math.floor(candles.length * 0.6),
      outOfSampleCount: candles.length - Math.floor(candles.length * 0.6),
      tradesCount: 0,
      winRatePct: 0,
      profitFactor: null,
      maxDrawdownPct: 0,
      netReturnPct: 0,
      avgSpreadPct: spreadPct,
      slippagePct,
      commissionPct,
      sharpeApprox: null,
      verdict: 'NON PROVATO',
      verdictReason: `Candele insufficienti (${candles.length} < 200) per split fuori campione serio.`,
      source: options.source,
      testedAt,
    };
  }

  const closes = candles.map((c) => c.close);
  const emaFast = calculateEMA(closes, 12);
  const emaSlow = calculateEMA(closes, 34);
  const emaTrend = calculateEMA(closes, 55);
  const rsi14 = calculateRSI(closes, 14);
  const atr14 = calculateATR(candles, 14);

  const splitIndex = Math.floor(candles.length * 0.6);
  const inSampleCount = splitIndex;
  const outOfSampleCount = candles.length - splitIndex;

  let equity = 100;
  let peakEquity = 100;
  let maxDrawdownPct = 0;

  interface OpenPos {
    direction: 'LONG' | 'SHORT';
    entry: number;
    sl: number;
    tp: number;
    riskFrac: number;
  }

  let openPos: OpenPos | null = null;
  const tradeReturnsPct: number[] = [];

  for (let i = splitIndex; i < candles.length; i++) {
    const bar = candles[i];
    if (openPos) {
      let exitPrice: number | null = null;
      if (openPos.direction === 'LONG') {
        if (bar.low <= openPos.sl) exitPrice = openPos.sl;
        else if (bar.high >= openPos.tp) exitPrice = openPos.tp;
      } else {
        if (bar.high >= openPos.sl) exitPrice = openPos.sl;
        else if (bar.low <= openPos.tp) exitPrice = openPos.tp;
      }

      if (exitPrice !== null) {
        const rawReturn =
          openPos.direction === 'LONG'
            ? (exitPrice - openPos.entry) / openPos.entry
            : (openPos.entry - exitPrice) / openPos.entry;
        const slFrac = Math.abs(openPos.entry - openPos.sl) / openPos.entry;
        const positionWeight = slFrac > 0 ? Math.min(1.0, openPos.riskFrac / slFrac) : 0.25;
        const netTradePct = (rawReturn - roundTripCostPct / 100) * positionWeight * 100;
        tradeReturnsPct.push(netTradePct);
        equity *= 1 + netTradePct / 100;
        if (equity > peakEquity) peakEquity = equity;
        const dd = peakEquity > 0 ? ((peakEquity - equity) / peakEquity) * 100 : 0;
        if (dd > maxDrawdownPct) maxDrawdownPct = dd;
        openPos = null;
      }
      continue;
    }

    const ef = emaFast[i - 1];
    const es = emaSlow[i - 1];
    const efPrev = emaFast[i - 2];
    const esPrev = emaSlow[i - 2];
    const et = emaTrend[i - 1];
    const r = rsi14[i - 1];
    const atr = atr14[i - 1];

    if (ef === null || es === null || efPrev === null || esPrev === null || atr === null || atr <= 0) {
      continue;
    }

    let signal: 'LONG' | 'SHORT' | null = null;
    if (options.strategyKey === 'ema_cross_trend') {
      if (efPrev <= esPrev && ef > es) signal = 'LONG';
      else if (efPrev >= esPrev && ef < es) signal = 'SHORT';
    } else if (options.strategyKey === 'rsi_mean_reversion') {
      if (r !== null && r < 32 && bar.open > bar.close * 0.995) signal = 'LONG';
      else if (r !== null && r > 68 && bar.open < bar.close * 1.005) signal = 'SHORT';
    } else if (options.strategyKey === 'volatility_breakout') {
      const lookback = candles.slice(Math.max(0, i - 20), i);
      const high20 = Math.max(...lookback.map((c) => c.high));
      const low20 = Math.min(...lookback.map((c) => c.low));
      if (candles[i - 1].close > high20 * 0.999) signal = 'LONG';
      else if (candles[i - 1].close < low20 * 1.001) signal = 'SHORT';
    } else {
      // regime_adaptive_combo: trend filter + RSI pullback + ATR stop
      if (et !== null && r !== null) {
        if (candles[i - 1].close > et && ef > es && r >= 38 && r <= 58) signal = 'LONG';
        else if (candles[i - 1].close < et && ef < es && r >= 42 && r <= 62) signal = 'SHORT';
      }
    }

    if (signal) {
      const entry = bar.open;
      const stopMult = 1.6;
      const tpMult = 2.6;
      const sl = signal === 'LONG' ? entry - atr * stopMult : entry + atr * stopMult;
      const tp = signal === 'LONG' ? entry + atr * tpMult : entry - atr * tpMult;
      openPos = {
        direction: signal,
        entry,
        sl,
        tp,
        riskFrac: riskPct / 100,
      };
    }
  }

  const tradesCount = tradeReturnsPct.length;
  const wins = tradeReturnsPct.filter((x) => x > 0);
  const losses = tradeReturnsPct.filter((x) => x < 0);
  const grossWin = wins.reduce((s, x) => s + x, 0);
  const grossLoss = Math.abs(losses.reduce((s, x) => s + x, 0));
  const winRatePct = tradesCount > 0 ? Number(((wins.length / tradesCount) * 100).toFixed(1)) : 0;
  const profitFactor =
    grossLoss > 0 ? Number((grossWin / grossLoss).toFixed(2)) : grossWin > 0 ? 9.99 : null;
  const netReturnPct = Number((equity - 100).toFixed(2));

  let sharpeApprox: number | null = null;
  if (tradesCount >= 5) {
    const mean = tradeReturnsPct.reduce((s, x) => s + x, 0) / tradesCount;
    const variance =
      tradeReturnsPct.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, tradesCount - 1);
    const std = Math.sqrt(variance);
    if (std > 0) sharpeApprox = Number(((mean / std) * Math.sqrt(tradesCount)).toFixed(2));
  }

  let verdict: BacktestMetrics['verdict'] = 'NON PROVATO';
  let verdictReason = `Solo ${tradesCount} trade fuori campione (servono >= 15 trade OOS per una prima valutazione; mai garantito).`;

  if (tradesCount >= 15) {
    if (netReturnPct > 0 && profitFactor !== null && profitFactor >= 1.15 && maxDrawdownPct <= 15) {
      verdict = 'CANDIDATO PAPER';
      verdictReason = `Fuori campione positivo dopo costi (${netReturnPct}%, PF ${profitFactor}, DD ${maxDrawdownPct.toFixed(1)}%). Idoneo solo a test PAPER, non soldi reali.`;
    } else {
      verdict = 'SCARTATO';
      verdictReason = `Non supera soglie minime fuori campione (${netReturnPct}%, PF ${profitFactor ?? 'N/A'}, DD ${maxDrawdownPct.toFixed(1)}%).`;
    }
  }

  const extended = computeExtendedBacktestStats(tradeReturnsPct, maxDrawdownPct, netReturnPct);

  return {
    symbol: options.symbol,
    timeframe: options.timeframe,
    strategyName: options.strategyName,
    candlesCount: candles.length,
    inSampleCount,
    outOfSampleCount,
    tradesCount,
    winRatePct,
    profitFactor,
    maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
    netReturnPct,
    avgSpreadPct: spreadPct,
    slippagePct,
    commissionPct,
    sharpeApprox,
    sortinoApprox: extended.sortinoApprox,
    recoveryFactor: extended.recoveryFactor,
    expectancyPct: extended.expectancyPct,
    avgWinPct: extended.avgWinPct,
    avgLossPct: extended.avgLossPct,
    walkForward: extended.walkForward,
    monteCarlo: extended.monteCarlo,
    verdict,
    verdictReason,
    source: options.source,
    testedAt,
  };
}
