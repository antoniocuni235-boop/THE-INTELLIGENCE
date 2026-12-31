import { summarizeTimeframe } from '../src/shared/indicators.js';
import type {
  Candle,
  LibraryBook,
  MarketAssetClass,
  MarketSnapshot,
  MarketStatus,
  NewsItem,
  TimeframeSummary,
} from '../src/shared/types.js';

export interface SymbolDefinition {
  symbol: string;
  displayName: string;
  assetClass: MarketAssetClass;
  spreadPctDeclared: number;
  binancePair?: string;
  coingeckoId?: string;
  yahooTicker?: string;
  frankfurterBase?: string;
  frankfurterQuote?: string;
  mt5Eligible: boolean;
}

export const WATCHLIST: SymbolDefinition[] = [
  // Crypto 24/7
  { symbol: 'BTCUSD', displayName: 'Bitcoin / USD', assetClass: 'Crypto', spreadPctDeclared: 0.08, binancePair: 'BTCUSDT', coingeckoId: 'bitcoin', mt5Eligible: true },
  { symbol: 'ETHUSD', displayName: 'Ethereum / USD', assetClass: 'Crypto', spreadPctDeclared: 0.10, binancePair: 'ETHUSDT', coingeckoId: 'ethereum', mt5Eligible: true },
  { symbol: 'SOLUSD', displayName: 'Solana / USD', assetClass: 'Crypto', spreadPctDeclared: 0.14, binancePair: 'SOLUSDT', coingeckoId: 'solana', mt5Eligible: true },
  { symbol: 'BNBUSD', displayName: 'BNB / USD', assetClass: 'Crypto', spreadPctDeclared: 0.12, binancePair: 'BNBUSDT', coingeckoId: 'binancecoin', mt5Eligible: true },
  { symbol: 'XRPUSD', displayName: 'XRP / USD', assetClass: 'Crypto', spreadPctDeclared: 0.14, binancePair: 'XRPUSDT', coingeckoId: 'ripple', mt5Eligible: true },
  { symbol: 'ADAUSD', displayName: 'Cardano / USD', assetClass: 'Crypto', spreadPctDeclared: 0.16, binancePair: 'ADAUSDT', coingeckoId: 'cardano', mt5Eligible: true },

  // Forex
  { symbol: 'EURUSD', displayName: 'Euro / Dollaro USA', assetClass: 'Forex', spreadPctDeclared: 0.03, yahooTicker: 'EURUSD=X', frankfurterBase: 'EUR', frankfurterQuote: 'USD', mt5Eligible: true },
  { symbol: 'GBPUSD', displayName: 'Sterlina / Dollaro USA', assetClass: 'Forex', spreadPctDeclared: 0.04, yahooTicker: 'GBPUSD=X', frankfurterBase: 'GBP', frankfurterQuote: 'USD', mt5Eligible: true },
  { symbol: 'USDJPY', displayName: 'Dollaro USA / Yen', assetClass: 'Forex', spreadPctDeclared: 0.04, yahooTicker: 'JPY=X', frankfurterBase: 'USD', frankfurterQuote: 'JPY', mt5Eligible: true },
  { symbol: 'USDCHF', displayName: 'Dollaro USA / Franco', assetClass: 'Forex', spreadPctDeclared: 0.05, yahooTicker: 'CHF=X', frankfurterBase: 'USD', frankfurterQuote: 'CHF', mt5Eligible: true },
  { symbol: 'AUDUSD', displayName: 'Dollaro AU / Dollaro USA', assetClass: 'Forex', spreadPctDeclared: 0.05, yahooTicker: 'AUDUSD=X', frankfurterBase: 'AUD', frankfurterQuote: 'USD', mt5Eligible: true },

  // Metalli
  { symbol: 'XAUUSD', displayName: 'Oro (Futures GC=F)', assetClass: 'Metalli', spreadPctDeclared: 0.06, yahooTicker: 'GC=F', mt5Eligible: true },
  { symbol: 'XAGUSD', displayName: 'Argento (Futures SI=F)', assetClass: 'Metalli', spreadPctDeclared: 0.12, yahooTicker: 'SI=F', mt5Eligible: true },

  // Indici
  { symbol: 'SPX', displayName: 'S&P 500', assetClass: 'Indici', spreadPctDeclared: 0.05, yahooTicker: '^GSPC', mt5Eligible: true },
  { symbol: 'NDX', displayName: 'Nasdaq 100', assetClass: 'Indici', spreadPctDeclared: 0.06, yahooTicker: '^NDX', mt5Eligible: true },
  { symbol: 'DAX', displayName: 'DAX 40', assetClass: 'Indici', spreadPctDeclared: 0.06, yahooTicker: '^GDAXI', mt5Eligible: true },
  { symbol: 'FTSEMIB', displayName: 'FTSE MIB Italia', assetClass: 'Indici', spreadPctDeclared: 0.08, yahooTicker: 'FTSEMIB.MI', mt5Eligible: true },

  // Azioni / ETF
  { symbol: 'AAPL', displayName: 'Apple Inc.', assetClass: 'Azioni/ETF', spreadPctDeclared: 0.08, yahooTicker: 'AAPL', mt5Eligible: true },
  { symbol: 'MSFT', displayName: 'Microsoft Corp.', assetClass: 'Azioni/ETF', spreadPctDeclared: 0.08, yahooTicker: 'MSFT', mt5Eligible: true },
  { symbol: 'NVDA', displayName: 'NVIDIA Corp.', assetClass: 'Azioni/ETF', spreadPctDeclared: 0.10, yahooTicker: 'NVDA', mt5Eligible: true },
  { symbol: 'SPY', displayName: 'SPDR S&P 500 ETF', assetClass: 'Azioni/ETF', spreadPctDeclared: 0.05, yahooTicker: 'SPY', mt5Eligible: true },
  { symbol: 'QQQ', displayName: 'Invesco QQQ ETF', assetClass: 'Azioni/ETF', spreadPctDeclared: 0.06, yahooTicker: 'QQQ', mt5Eligible: true },

  // Materie Prime
  { symbol: 'WTI', displayName: 'Petrolio WTI', assetClass: 'Materie Prime', spreadPctDeclared: 0.10, yahooTicker: 'CL=F', mt5Eligible: true },
  { symbol: 'BRENT', displayName: 'Petrolio Brent', assetClass: 'Materie Prime', spreadPctDeclared: 0.10, yahooTicker: 'BZ=F', mt5Eligible: true },
  { symbol: 'NATGAS', displayName: 'Gas Naturale', assetClass: 'Materie Prime', spreadPctDeclared: 0.18, yahooTicker: 'NG=F', mt5Eligible: true },
];

const FETCH_TIMEOUT_MS = 7000;

async function fetchJsonWithTimeout<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; NPCTradingOffice/1.0)',
        Accept: 'application/json, text/xml, application/rss+xml, */*',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(url: string, timeoutMs = FETCH_TIMEOUT_MS, accept = 'application/rss+xml, application/xml, text/xml, */*'): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36',
        'Accept-Language': 'it-IT,it;q=0.9,en;q=0.8',
        Accept: accept,
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export function isTraditionalMarketWeekendClosed(date: Date, assetClass: MarketAssetClass): boolean {
  if (assetClass === 'Crypto') return false;
  const day = date.getUTCDay(); // 0 Sun, 6 Sat
  const hour = date.getUTCHours();
  if (day === 6) return true; // Saturday closed
  if (day === 5 && hour >= 22) return true; // Friday after 22:00 UTC
  if (day === 0 && hour < 22) return true; // Sunday before 22:00 UTC
  return false;
}

export function isEquitySessionOpen(date: Date, symbol: string): boolean {
  if (isTraditionalMarketWeekendClosed(date, 'Azioni/ETF')) return false;
  const day = date.getUTCDay();
  if (day === 0 || day === 6) return false;
  const mins = date.getUTCHours() * 60 + date.getUTCMinutes();
  if (symbol === 'DAX' || symbol === 'FTSEMIB') {
    // Roughly 08:00 - 16:30 UTC
    return mins >= 8 * 60 && mins <= 16 * 60 + 30;
  }
  // US Equities/Indices roughly 14:30 - 21:00 UTC
  return mins >= 14 * 60 + 30 && mins <= 21 * 60;
}

async function fetchBinanceKlines(pair: string, interval: '15m' | '1h' | '4h' | '1d', limit = 120): Promise<Candle[]> {
  const url = `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(pair)}&interval=${interval}&limit=${limit}`;
  const raw = await fetchJsonWithTimeout<Array<[number, string, string, string, string, string]>>(url);
  if (!Array.isArray(raw)) return [];
  return raw.map((row) => ({
    time: Number(row[0]),
    open: Number(row[1]),
    high: Number(row[2]),
    low: Number(row[3]),
    close: Number(row[4]),
    volume: Number(row[5]),
  })).filter((c) => Number.isFinite(c.close) && c.close > 0);
}

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      meta?: {
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        regularMarketDayHigh?: number;
        regularMarketDayLow?: number;
        regularMarketTime?: number;
        currency?: string;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
    }>;
  };
}

async function fetchYahooCandles(ticker: string, interval: '15m' | '1h' | '1d', range: string): Promise<{
  candles: Candle[];
  meta?: NonNullable<NonNullable<YahooChartResponse['chart']>['result']>[number]['meta'];
}> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=${interval}&range=${range}`;
  const data = await fetchJsonWithTimeout<YahooChartResponse>(url);
  const result = data.chart?.result?.[0];
  if (!result || !result.timestamp || !result.indicators?.quote?.[0]) {
    return { candles: [], meta: result?.meta };
  }
  const q = result.indicators.quote[0];
  const candles: Candle[] = [];
  for (let i = 0; i < result.timestamp.length; i++) {
    const c = q.close?.[i];
    const o = q.open?.[i];
    const h = q.high?.[i];
    const l = q.low?.[i];
    if (c == null || o == null || h == null || l == null) continue;
    candles.push({
      time: result.timestamp[i] * 1000,
      open: o,
      high: h,
      low: l,
      close: c,
      volume: q.volume?.[i] ?? 0,
    });
  }
  return { candles, meta: result.meta };
}

function aggregateCandles(candles: Candle[], group: number): Candle[] {
  const out: Candle[] = [];
  for (let i = 0; i + group <= candles.length; i += group) {
    const slice = candles.slice(i, i + group);
    out.push({
      time: slice[0].time,
      open: slice[0].open,
      high: Math.max(...slice.map((c) => c.high)),
      low: Math.min(...slice.map((c) => c.low)),
      close: slice[slice.length - 1].close,
      volume: slice.reduce((sum, c) => sum + (c.volume || 0), 0),
    });
  }
  return out;
}

async function fetchCoinbaseHistorical(symbol: string, timeframe: '15m' | '1h' | '4h' | '1d'): Promise<Candle[]> {
  const product = COINBASE_PRODUCTS[symbol];
  if (!product) return [];
  const granularity = timeframe === '15m' ? 900 : timeframe === '1h' ? 3600 : timeframe === '4h' ? 14400 : 86400;
  const end = new Date();
  const start = new Date(end.getTime() - granularity * 299 * 1000);
  const url = `https://api.exchange.coinbase.com/products/${product}/candles?granularity=${granularity}&start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`;
  return parseCoinbaseCandles(await fetchJsonWithTimeout<unknown>(url));
}

async function fetchKrakenHistorical(symbol: string, timeframe: '15m' | '1h' | '4h' | '1d'): Promise<Candle[]> {
  const pair = KRAKEN_PAIRS[symbol];
  if (!pair) return [];
  const interval = timeframe === '15m' ? 15 : timeframe === '1h' ? 60 : timeframe === '4h' ? 240 : 1440;
  return parseKrakenOhlc(await fetchJsonWithTimeout<unknown>(
    `https://api.kraken.com/0/public/OHLC?pair=${encodeURIComponent(pair)}&interval=${interval}`,
  ));
}

export const MIN_BACKTEST_CANDLES = 200;

export async function fetchHistoricalCandlesForBacktest(
  symbol: string,
  timeframe: '15m' | '1h' | '4h' | '1d' = '1h',
): Promise<{ candles: Candle[]; source: string; spreadPct: number }> {
  const def = WATCHLIST.find((w) => w.symbol === symbol);
  if (!def) throw new Error(`Simbolo ${symbol} non presente in watchlist.`);
  const attempts: Array<{ candles: Candle[]; source: string }> = [];
  const remember = (candles: Candle[], source: string) => {
    const clean = candles.filter(validCandle).sort((a, b) => a.time - b.time);
    if (clean.length) attempts.push({ candles: clean, source });
    return clean;
  };

  if (def.binancePair) {
    try {
      const candles = remember(await fetchBinanceKlines(def.binancePair, timeframe, 500), 'Binance Public REST API');
      if (candles.length >= MIN_BACKTEST_CANDLES) return { candles, source: attempts.at(-1)!.source, spreadPct: def.spreadPctDeclared };
    } catch { /* real fallback below */ }
  }

  const yahooTicker = def.yahooTicker ?? CRYPTO_YAHOO_TICKERS[symbol];
  if (yahooTicker) {
    try {
      const interval = timeframe === '4h' ? '1h' : timeframe;
      const range = timeframe === '15m' ? '60d' : timeframe === '1d' ? '5y' : '60d';
      const raw = (await fetchYahooCandles(yahooTicker, interval, range)).candles;
      const candles = remember(timeframe === '4h' ? aggregateCandles(raw, 4) : raw,
        `Yahoo Finance Chart API (${yahooTicker}${timeframe === '4h' ? ', 1h aggregato 4h' : ''})`);
      if (candles.length >= MIN_BACKTEST_CANDLES) return { candles, source: attempts.at(-1)!.source, spreadPct: def.spreadPctDeclared };
    } catch { /* real fallback below */ }
  }

  if (def.assetClass === 'Crypto') {
    for (const [fn, label] of [
      [fetchCoinbaseHistorical, 'Coinbase Exchange Public API'],
      [fetchKrakenHistorical, 'Kraken Public API'],
    ] as const) {
      try {
        const candles = remember(await fn(symbol, timeframe), `${label} (${symbol}, candles ${timeframe})`);
        if (candles.length >= MIN_BACKTEST_CANDLES) return { candles, source: attempts.at(-1)!.source, spreadPct: def.spreadPctDeclared };
      } catch { /* try next real source */ }
    }
  }

  const best = attempts.sort((a, b) => b.candles.length - a.candles.length)[0];
  throw new Error(
    `Backtest non eseguito: servono almeno ${MIN_BACKTEST_CANDLES} candele reali ${timeframe}; ` +
    (best ? `migliore fonte ${best.source} ne ha restituite ${best.candles.length}.` : 'nessuna fonte reale raggiungibile.'),
  );
}

/**
 * Snapshot arricchito con le candele reali già fetchate per gli indicatori MTF
 * (Binance klines 1h / Yahoo chart 1h): nessun fetch extra. Il campo è opzionale
 * e locale finché `MarketSnapshot` in shared/types non lo dichiara; a runtime
 * viaggia in /api/state e nella persistenza JSON così com'è.
 */
export type MarketSnapshotWithCandles = MarketSnapshot & {
  candles?: Candle[];
  candlesTimeframe?: '1h';
  candlesSource?: string;
};

/** Candele tenute nello snapshot: BTC >= 60 garantite, payload /api/state contenuto. */
const SNAPSHOT_CANDLES_MAX = 60;

function snapshotCandles(candles: Candle[] | undefined): Candle[] | undefined {
  if (!candles || candles.length === 0) return undefined;
  return candles.slice(-SNAPSHOT_CANDLES_MAX).map((c) => ({ ...c }));
}

function prevCandles(prev: MarketSnapshot | undefined): Candle[] | undefined {
  return snapshotCandles((prev as MarketSnapshotWithCandles | undefined)?.candles);
}

/** Ticker Yahoo per le candele crypto quando Binance è irraggiungibile (es. HTTP 451 geo). */
const CRYPTO_YAHOO_TICKERS: Record<string, string> = {
  BTCUSD: 'BTC-USD',
  ETHUSD: 'ETH-USD',
  SOLUSD: 'SOL-USD',
  BNBUSD: 'BNB-USD',
  XRPUSD: 'XRP-USD',
  ADAUSD: 'ADA-USD',
  DOGEUSD: 'DOGE-USD',
};

/**
 * Fallback candele 1h reali via Yahoo, chiamato SOLO se le klines Binance
 * mancano: nel percorso normale non aggiunge né fetch né latenza allo scan.
 */
async function fetchCryptoCandlesYahooFallback(
  symbol: string,
): Promise<{ candles: Candle[]; source: string } | null> {
  const ticker = CRYPTO_YAHOO_TICKERS[symbol];
  if (!ticker) return null;
  try {
    const { candles } = await fetchYahooCandles(ticker, '1h', '10d');
    const sliced = snapshotCandles(candles);
    if (sliced && sliced.length > 0) {
      return { candles: sliced, source: `Yahoo Finance Chart API (${ticker}, 1h)` };
    }
  } catch {
    // Fonte fallback non raggiungibile: restano le ultime candele reali note.
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/* Fallback crypto reali Coinbase Exchange + Kraken (public REST, no key)      */
/* -------------------------------------------------------------------------- */

export interface CryptoFallbackQuote {
  price: number;
  change24hPct: number | null;
  high24h: number | null;
  low24h: number | null;
  timestamp: string;
  source: string;
  candles: Candle[];
  candlesSource: string;
}

const COINBASE_PRODUCTS: Record<string, string> = {
  BTCUSD: 'BTC-USD', ETHUSD: 'ETH-USD', SOLUSD: 'SOL-USD', XRPUSD: 'XRP-USD',
  DOGEUSD: 'DOGE-USD', ADAUSD: 'ADA-USD',
};
const KRAKEN_PAIRS: Record<string, string> = {
  BTCUSD: 'XBTUSD', ETHUSD: 'ETHUSD', SOLUSD: 'SOLUSD', XRPUSD: 'XRPUSD',
  DOGEUSD: 'DOGEUSD', ADAUSD: 'ADAUSD', BNBUSD: 'BNBUSD',
};

function validCandle(c: Candle): boolean {
  return [c.time,c.open,c.high,c.low,c.close].every(Number.isFinite) && c.close > 0 && c.high >= c.low;
}

/** Coinbase candles: [timeSec, low, high, open, close, volume], newest first. */
export function parseCoinbaseCandles(raw: unknown): Candle[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((row) => {
    const r = Array.isArray(row) ? row : [];
    return { time: Number(r[0]) * 1000, low: Number(r[1]), high: Number(r[2]), open: Number(r[3]), close: Number(r[4]), volume: Number(r[5] ?? 0) };
  }).filter(validCandle).sort((a,b) => a.time - b.time);
}

export function parseCoinbaseStats(raw: unknown): Omit<CryptoFallbackQuote,'candles'|'candlesSource'|'source'> | null {
  const d = raw as { open?: string; high?: string; low?: string; last?: string; volume?: string } | null;
  const price = Number(d?.last); const open = Number(d?.open);
  if (!Number.isFinite(price) || price <= 0) return null;
  return {
    price,
    change24hPct: Number.isFinite(open) && open > 0 ? Number((((price-open)/open)*100).toFixed(2)) : null,
    high24h: Number.isFinite(Number(d?.high)) ? Number(d?.high) : null,
    low24h: Number.isFinite(Number(d?.low)) ? Number(d?.low) : null,
    // Coinbase /stats has no event time: fetch time is declared as such by caller source.
    timestamp: new Date().toISOString(),
  };
}

/** Kraken OHLC rows: [timeSec, open, high, low, close, vwap, volume, count]. */
export function parseKrakenOhlc(raw: unknown): Candle[] {
  const result = (raw as { result?: Record<string, unknown> } | null)?.result;
  if (!result) return [];
  const rows = Object.entries(result).find(([k,v]) => k !== 'last' && Array.isArray(v))?.[1];
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => {
    const r = Array.isArray(row) ? row : [];
    return { time: Number(r[0]) * 1000, open: Number(r[1]), high: Number(r[2]), low: Number(r[3]), close: Number(r[4]), volume: Number(r[6] ?? 0) };
  }).filter(validCandle).sort((a,b) => a.time - b.time);
}

export function parseKrakenTicker(raw: unknown): Omit<CryptoFallbackQuote,'candles'|'candlesSource'|'source'> | null {
  const result = (raw as { result?: Record<string, { c?: string[]; o?: string; h?: string[]; l?: string[] }> } | null)?.result;
  const d = result ? Object.values(result)[0] : undefined;
  const price = Number(d?.c?.[0]); const open = Number(d?.o);
  if (!Number.isFinite(price) || price <= 0) return null;
  // h/l arrays are [today, last 24h]; use 24h when present.
  const high = Number(d?.h?.[1] ?? d?.h?.[0]); const low = Number(d?.l?.[1] ?? d?.l?.[0]);
  return {
    price,
    change24hPct: Number.isFinite(open) && open > 0 ? Number((((price-open)/open)*100).toFixed(2)) : null,
    high24h: Number.isFinite(high) ? high : null,
    low24h: Number.isFinite(low) ? low : null,
    timestamp: new Date().toISOString(),
  };
}

async function fetchCoinbaseFallback(symbol: string): Promise<CryptoFallbackQuote | null> {
  const product = COINBASE_PRODUCTS[symbol];
  if (!product) return null;
  const [statsRaw, candlesRaw] = await Promise.all([
    fetchJsonWithTimeout<unknown>(`https://api.exchange.coinbase.com/products/${product}/stats`),
    fetchJsonWithTimeout<unknown>(`https://api.exchange.coinbase.com/products/${product}/candles?granularity=3600`),
  ]);
  const quote = parseCoinbaseStats(statsRaw);
  const candles = snapshotCandles(parseCoinbaseCandles(candlesRaw));
  if (!quote || !candles?.length) return null;
  return { ...quote, source: `Coinbase Exchange Public API (${product}, stats+candles 1h, fetch UTC)`, candles, candlesSource: `Coinbase Exchange Public API (${product}, candles 1h)` };
}

async function fetchKrakenFallback(symbol: string): Promise<CryptoFallbackQuote | null> {
  const pair = KRAKEN_PAIRS[symbol];
  if (!pair) return null;
  const [tickerRaw, ohlcRaw] = await Promise.all([
    fetchJsonWithTimeout<unknown>(`https://api.kraken.com/0/public/Ticker?pair=${encodeURIComponent(pair)}`),
    fetchJsonWithTimeout<unknown>(`https://api.kraken.com/0/public/OHLC?pair=${encodeURIComponent(pair)}&interval=60`),
  ]);
  const quote = parseKrakenTicker(tickerRaw);
  const candles = snapshotCandles(parseKrakenOhlc(ohlcRaw));
  if (!quote || !candles?.length) return null;
  return { ...quote, source: `Kraken Public API (${pair}, ticker+OHLC 1h, fetch UTC)`, candles, candlesSource: `Kraken Public API (${pair}, OHLC 1h)` };
}

/** Ordered real fallback: Coinbase Exchange, then Kraken. Never fabricates. */
export async function fetchCryptoExchangeFallback(symbol: string): Promise<CryptoFallbackQuote | null> {
  for (const fn of [fetchCoinbaseFallback, fetchKrakenFallback]) {
    try { const q = await fn(symbol); if (q) return q; } catch { /* try next real source */ }
  }
  return null;
}

function mergeRecentPrices(prev: number[] | undefined, candleCloses: number[], latestPrice: number): number[] {
  const base = prev && prev.length >= 6 ? [...prev] : candleCloses.slice(-24);
  if (Number.isFinite(latestPrice) && latestPrice > 0) {
    if (base.length === 0 || base[base.length - 1] !== latestPrice) {
      base.push(latestPrice);
    }
  }
  return base.slice(-28);
}

export async function scanAllMarkets(prevSnapshots: MarketSnapshot[] = []): Promise<{
  snapshots: MarketSnapshot[];
  status: 'OK' | 'PARZIALE' | 'ERRORE';
  errors: string[];
}> {
  const now = new Date();
  const nowIso = now.toISOString();
  const errors: string[] = [];
  const prevBySymbol = new Map(prevSnapshots.map((s) => [s.symbol, s]));

  // Pre-fetch Binance 24h tickers in one call
  let binanceMap = new Map<string, { lastPrice: number; priceChangePercent: number; highPrice: number; lowPrice: number }>();
  try {
    const pairs = WATCHLIST.filter((w) => w.binancePair).map((w) => `"${w.binancePair}"`).join(',');
    const url = `https://api.binance.com/api/v3/ticker/24hr?symbols=[${pairs}]`;
    const rows = await fetchJsonWithTimeout<Array<{ symbol: string; lastPrice: string; priceChangePercent: string; highPrice: string; lowPrice: string }>>(url);
    if (Array.isArray(rows)) {
      for (const r of rows) {
        binanceMap.set(r.symbol, {
          lastPrice: Number(r.lastPrice),
          priceChangePercent: Number(r.priceChangePercent),
          highPrice: Number(r.highPrice),
          lowPrice: Number(r.lowPrice),
        });
      }
    }
  } catch (err) {
    errors.push(`Binance bulk ticker non raggiungibile: ${err instanceof Error ? err.message : 'errore'}`);
  }

  // Fallback CoinGecko map for crypto if Binance fails
  let cgMap: Record<string, { usd?: number; usd_24h_change?: number }> = {};
  if (binanceMap.size < 4) {
    try {
      const ids = WATCHLIST.filter((w) => w.coingeckoId).map((w) => w.coingeckoId).join(',');
      const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=usd&include_24hr_change=true`;
      cgMap = await fetchJsonWithTimeout<Record<string, { usd?: number; usd_24h_change?: number }>>(url);
    } catch (err) {
      errors.push(`CoinGecko fallback non raggiungibile: ${err instanceof Error ? err.message : 'errore'}`);
    }
  }

  // Pre-fetch Frankfurter ECB rates for Forex fallback
  let ecbRates: Record<string, number> = {};
  try {
    const data = await fetchJsonWithTimeout<{ rates?: Record<string, number> }>('https://api.frankfurter.app/latest?from=USD&to=EUR,GBP,JPY,CHF,AUD');
    ecbRates = data.rates ?? {};
  } catch {
    // Non-fatal fallback
  }

  const snapshots: MarketSnapshot[] = [];
  const BATCH_SIZE = 5;
  for (let i = 0; i < WATCHLIST.length; i += BATCH_SIZE) {
    const batch = WATCHLIST.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.all(
      batch.map(async (def): Promise<MarketSnapshotWithCandles> => {
      const prevSnap = prevBySymbol.get(def.symbol);
      // CRYPTO
      if (def.assetClass === 'Crypto' && def.binancePair) {
        const b = binanceMap.get(def.binancePair);
        if (b && Number.isFinite(b.lastPrice) && b.lastPrice > 0) {
          const mtf: TimeframeSummary[] = [];
          let candleCloses: number[] = [];
          let realCandles: Candle[] | undefined;
          try {
            const [c1h, c4h, c1d] = await Promise.all([
              fetchBinanceKlines(def.binancePair, '1h', 80),
              fetchBinanceKlines(def.binancePair, '4h', 80),
              fetchBinanceKlines(def.binancePair, '1d', 80),
            ]);
            candleCloses = c1h.map((c) => c.close);
            realCandles = snapshotCandles(c1h);
            mtf.push(summarizeTimeframe(c1h, '1h', 'Binance Public API'));
            mtf.push(summarizeTimeframe(c4h, '4h', 'Binance Public API'));
            mtf.push(summarizeTimeframe(c1d, '1d', 'Binance Public API'));
          } catch {
            // Price still valid even if klines rate-limited
          }
          let candlesSource = 'Binance Public API (klines 1h)';
          if (!realCandles) {
            const fallback = await fetchCryptoCandlesYahooFallback(def.symbol);
            if (fallback) {
              realCandles = fallback.candles;
              candlesSource = fallback.source;
              if (mtf.length === 0 && realCandles.length >= 20) {
                mtf.push(summarizeTimeframe(realCandles, '1h', fallback.source));
              }
            }
          }
          return {
            symbol: def.symbol,
            displayName: def.displayName,
            assetClass: def.assetClass,
            price: b.lastPrice,
            change24hPct: Number(b.priceChangePercent.toFixed(2)),
            high24h: b.highPrice,
            low24h: b.lowPrice,
            spreadPctDeclared: def.spreadPctDeclared,
            status: 'APERTO',
            source: 'Binance Public REST API',
            timestamp: nowIso,
            mtf,
            mt5Eligible: def.mt5Eligible,
            recentPrices: mergeRecentPrices(prevSnap?.recentPrices, candleCloses, b.lastPrice),
            // Candele 1h reali appena fetchate; se le klines sono rate-limited
            // restano le ultime candele reali note (timestamp incluso, mai inventate).
            candles: realCandles ?? prevCandles(prevSnap),
            candlesTimeframe: '1h',
            candlesSource,
          } satisfies MarketSnapshotWithCandles;
        }

        const exchangeFallback = await fetchCryptoExchangeFallback(def.symbol);
        if (exchangeFallback) {
          return {
            symbol: def.symbol, displayName: def.displayName, assetClass: def.assetClass,
            price: exchangeFallback.price, change24hPct: exchangeFallback.change24hPct,
            high24h: exchangeFallback.high24h, low24h: exchangeFallback.low24h,
            spreadPctDeclared: def.spreadPctDeclared, status: 'APERTO',
            source: exchangeFallback.source, timestamp: exchangeFallback.timestamp,
            mtf: exchangeFallback.candles.length >= 20 ? [summarizeTimeframe(exchangeFallback.candles, '1h', exchangeFallback.candlesSource)] : [],
            mt5Eligible: def.mt5Eligible,
            recentPrices: mergeRecentPrices(prevSnap?.recentPrices, exchangeFallback.candles.map((c) => c.close), exchangeFallback.price),
            candles: exchangeFallback.candles, candlesTimeframe: '1h', candlesSource: exchangeFallback.candlesSource,
          } satisfies MarketSnapshotWithCandles;
        }

        const cg = def.coingeckoId ? cgMap[def.coingeckoId] : undefined;
        if (cg?.usd && cg.usd > 0) {
          const knownCandles = prevCandles(prevSnap);
          const fallback = knownCandles ? null : await fetchCryptoCandlesYahooFallback(def.symbol);
          const cgCandles = knownCandles ?? fallback?.candles;
          return {
            symbol: def.symbol,
            displayName: def.displayName,
            assetClass: def.assetClass,
            price: cg.usd,
            change24hPct: cg.usd_24h_change != null ? Number(cg.usd_24h_change.toFixed(2)) : null,
            high24h: null,
            low24h: null,
            spreadPctDeclared: def.spreadPctDeclared,
            status: 'APERTO',
            source: 'CoinGecko Public API',
            timestamp: nowIso,
            mtf:
              cgCandles && cgCandles.length >= 20
                ? [summarizeTimeframe(cgCandles, '1h', fallback?.source ?? 'Candele reali note 1h')]
                : [],
            mt5Eligible: def.mt5Eligible,
            candles: cgCandles,
            candlesTimeframe: '1h',
            candlesSource: fallback?.source ?? 'Ultime candele reali note (1h)',
          } satisfies MarketSnapshotWithCandles;
        }

        const unavailableFallback = prevCandles(prevSnap)
          ? null
          : await fetchCryptoCandlesYahooFallback(def.symbol);
        return {
          symbol: def.symbol,
          displayName: def.displayName,
          assetClass: def.assetClass,
          price: null,
          change24hPct: null,
          high24h: null,
          low24h: null,
          spreadPctDeclared: def.spreadPctDeclared,
          status: 'DATA UNAVAILABLE',
          source: 'Nessuna fonte crypto disponibile (Binance/Coinbase/Kraken/CoinGecko/Yahoo)',
          timestamp: nowIso,
          errorReason: 'Binance, Coinbase Exchange, Kraken e CoinGecko non hanno risposto.',
          mtf: [],
          mt5Eligible: def.mt5Eligible,
          candles: prevCandles(prevSnap) ?? unavailableFallback?.candles,
          candlesTimeframe: '1h',
          candlesSource: unavailableFallback?.source ?? 'Ultime candele reali note (1h)',
        } satisfies MarketSnapshotWithCandles;
      }

      // TRADITIONAL MARKETS (Forex, Metals, Indices, Stocks/ETF, Commodities)
      const isWeekendClosed = isTraditionalMarketWeekendClosed(now, def.assetClass);
      const isSessionOpen =
        def.assetClass === 'Indici' || def.assetClass === 'Azioni/ETF'
          ? isEquitySessionOpen(now, def.symbol)
          : !isWeekendClosed;
      const computedStatus: MarketStatus = isSessionOpen ? 'APERTO' : 'CHIUSO';

      if (def.yahooTicker) {
        try {
          const { candles, meta } = await fetchYahooCandles(def.yahooTicker, '1h', '10d');
          const price = meta?.regularMarketPrice ?? (candles.length ? candles[candles.length - 1].close : null);
          const prevClose = meta?.chartPreviousClose ?? (candles.length > 1 ? candles[0].close : null);
          if (price !== null && Number.isFinite(price) && price > 0) {
            const change24hPct =
              prevClose && prevClose > 0 ? Number((((price - prevClose) / prevClose) * 100).toFixed(2)) : null;
            const mtf: TimeframeSummary[] = [];
            if (candles.length >= 20) {
              mtf.push(summarizeTimeframe(candles, '1h', `Yahoo Finance (${def.yahooTicker})`));
            }
            const ts = meta?.regularMarketTime
              ? new Date(meta.regularMarketTime * 1000).toISOString()
              : nowIso;
            const cleanPrice = Number(price.toPrecision(6));
            return {
              symbol: def.symbol,
              displayName: def.displayName,
              assetClass: def.assetClass,
              price: cleanPrice,
              change24hPct,
              high24h: meta?.regularMarketDayHigh ?? null,
              low24h: meta?.regularMarketDayLow ?? null,
              spreadPctDeclared: def.spreadPctDeclared,
              status: computedStatus,
              source: `Yahoo Finance Chart API (${def.yahooTicker})`,
              timestamp: ts,
              mtf,
              mt5Eligible: def.mt5Eligible,
              recentPrices: mergeRecentPrices(
                prevSnap?.recentPrices,
                candles.map((c) => Number(c.close.toPrecision(6))),
                cleanPrice,
              ),
              candles: snapshotCandles(candles) ?? prevCandles(prevSnap),
              candlesTimeframe: '1h',
              candlesSource: `Yahoo Finance Chart API (${def.yahooTicker}, 1h)`,
            } satisfies MarketSnapshotWithCandles;
          }
        } catch (err) {
          errors.push(`${def.symbol} Yahoo error: ${err instanceof Error ? err.message : 'errore'}`);
        }
      }

      // Forex fallback via Frankfurter ECB
      if (def.assetClass === 'Forex' && def.frankfurterBase && def.frankfurterQuote) {
        let rate: number | null = null;
        if (def.frankfurterBase === 'USD' && ecbRates[def.frankfurterQuote]) {
          rate = ecbRates[def.frankfurterQuote];
        } else if (def.frankfurterQuote === 'USD' && ecbRates[def.frankfurterBase]) {
          rate = 1 / ecbRates[def.frankfurterBase];
        }
        if (rate !== null && Number.isFinite(rate) && rate > 0) {
          return {
            symbol: def.symbol,
            displayName: def.displayName,
            assetClass: def.assetClass,
            price: Number(rate.toFixed(5)),
            change24hPct: null,
            high24h: null,
            low24h: null,
            spreadPctDeclared: def.spreadPctDeclared,
            status: computedStatus,
            source: 'Frankfurter ECB (Tasso di riferimento)',
            timestamp: nowIso,
            mtf: [],
            mt5Eligible: def.mt5Eligible,
            candles: prevCandles(prevSnap),
            candlesTimeframe: '1h',
            candlesSource: 'Ultime candele reali note (Yahoo Finance 1h)',
          } satisfies MarketSnapshotWithCandles;
        }
      }

      return {
        symbol: def.symbol,
        displayName: def.displayName,
        assetClass: def.assetClass,
        price: null,
        change24hPct: null,
        high24h: null,
        low24h: null,
        spreadPctDeclared: def.spreadPctDeclared,
        status: 'DATA UNAVAILABLE',
        source: 'Fonte pubblica non disponibile',
        timestamp: nowIso,
        errorReason: 'Impossibile ottenere quotazione reale in questo scan.',
        mtf: [],
        mt5Eligible: def.mt5Eligible,
        candles: prevCandles(prevSnap),
        candlesTimeframe: '1h',
        candlesSource: 'Ultime candele reali note (Yahoo Finance 1h)',
      } satisfies MarketSnapshotWithCandles;
      }),
    );
    snapshots.push(...batchResults);
    if (i + BATCH_SIZE < WATCHLIST.length) {
      await new Promise((r) => setTimeout(r, 120));
    }
  }

  const availableCount = snapshots.filter((s) => s.price !== null).length;
  const status: 'OK' | 'PARZIALE' | 'ERRORE' =
    availableCount === snapshots.length ? 'OK' : availableCount > 0 ? 'PARZIALE' : 'ERRORE';

  return { snapshots, status, errors };
}

let yahooRotationCursor = 0;

/**
 * Lightweight 10s real-price ticker for live crypto & rotating open traditional assets.
 * Preserves all existing MTF indicator objects while appending real live price ticks.
 */
export async function refreshLivePricesFast(existing: MarketSnapshot[]): Promise<{
  snapshots: MarketSnapshot[];
  updatedCount: number;
}> {
  if (existing.length === 0) return { snapshots: existing, updatedCount: 0 };

  const now = new Date();
  const nowIso = now.toISOString();
  const nextBySymbol = new Map<string, MarketSnapshotWithCandles>(
    existing.map((s) => {
      const withCandles = s as MarketSnapshotWithCandles;
      return [
        s.symbol,
        {
          ...withCandles,
          recentPrices: s.recentPrices ? [...s.recentPrices] : [],
          candles: snapshotCandles(withCandles.candles),
        },
      ];
    }),
  );

  // Il tick live aggiorna close/high/low dell'ultima candela 1h reale solo
  // finché siamo dentro la sua ora: nessuna candela nuova inventata.
  const applyTickToLastCandle = (snap: MarketSnapshotWithCandles, price: number) => {
    const last = snap.candles?.[snap.candles.length - 1];
    if (!last || !Number.isFinite(price) || price <= 0) return;
    const nowMs = Date.now();
    if (nowMs >= last.time && nowMs < last.time + 60 * 60 * 1000) {
      last.close = price;
      if (price > last.high) last.high = price;
      if (price < last.low) last.low = price;
    }
  };
  let updatedCount = 0;
  const liveCryptoUpdated = new Set<string>();

  // 1) Crypto pairs in one single fast Binance 24hr ticker call pairs in one single fast Binance 24hr ticker call
  try {
    const pairs = WATCHLIST.filter((w) => w.binancePair).map((w) => `"${w.binancePair}"`).join(',');
    const url = `https://api.binance.com/api/v3/ticker/24hr?symbols=[${pairs}]`;
    const rows = await fetchJsonWithTimeout<
      Array<{ symbol: string; lastPrice: string; priceChangePercent: string; highPrice: string; lowPrice: string }>
    >(url);
    if (Array.isArray(rows)) {
      for (const r of rows) {
        const def = WATCHLIST.find((w) => w.binancePair === r.symbol);
        const snap = def ? nextBySymbol.get(def.symbol) : undefined;
        const lastPrice = Number(r.lastPrice);
        if (snap && Number.isFinite(lastPrice) && lastPrice > 0) {
          snap.price = lastPrice;
          snap.change24hPct = Number(Number(r.priceChangePercent).toFixed(2));
          snap.high24h = Number(r.highPrice);
          snap.low24h = Number(r.lowPrice);
          snap.status = 'APERTO';
          snap.timestamp = nowIso;
          snap.source = 'Binance Public REST API (Live)';
          snap.recentPrices = mergeRecentPrices(snap.recentPrices, [], lastPrice);
          applyTickToLastCandle(snap, lastPrice);
          updatedCount += 1;
          liveCryptoUpdated.add(snap.symbol);
        }
      }
    }
  } catch {
    // Fallback Coinbase/Kraken below; otherwise keep last verified snapshot
  }

  const missingCrypto = WATCHLIST.filter((w) => w.assetClass === 'Crypto' && !liveCryptoUpdated.has(w.symbol));
  if (missingCrypto.length > 0) {
    await Promise.all(missingCrypto.map(async (def) => {
      const snap = nextBySymbol.get(def.symbol);
      const q = await fetchCryptoExchangeFallback(def.symbol);
      if (!snap || !q) return;
      snap.price = q.price; snap.change24hPct = q.change24hPct; snap.high24h = q.high24h; snap.low24h = q.low24h;
      snap.status = 'APERTO'; snap.timestamp = q.timestamp; snap.source = q.source;
      snap.recentPrices = mergeRecentPrices(snap.recentPrices, q.candles.map((c) => c.close), q.price);
      snap.candles = q.candles; snap.candlesTimeframe = '1h'; snap.candlesSource = q.candlesSource;
      if (q.candles.length >= 20) snap.mtf = [summarizeTimeframe(q.candles, '1h', q.candlesSource)];
      updatedCount += 1;
    }));
  }

  // 2) Rolling batch of 5 traditional open/featured Yahoo tickers (1m intraday latest price)
  const tradDefs = WATCHLIST.filter((w) => w.yahooTicker);
  const tradBatch: SymbolDefinition[] = [];
  for (let i = 0; i < Math.min(5, tradDefs.length); i++) {
    tradBatch.push(tradDefs[(yahooRotationCursor + i) % tradDefs.length]);
  }
  yahooRotationCursor = (yahooRotationCursor + 5) % Math.max(1, tradDefs.length);

  await Promise.all(
    tradBatch.map(async (def) => {
      if (!def.yahooTicker) return;
      const snap = nextBySymbol.get(def.symbol);
      if (!snap) return;
      const isWeekendClosed = isTraditionalMarketWeekendClosed(now, def.assetClass);
      const isSessionOpen =
        def.assetClass === 'Indici' || def.assetClass === 'Azioni/ETF'
          ? isEquitySessionOpen(now, def.symbol)
          : !isWeekendClosed;
      snap.status = isSessionOpen ? 'APERTO' : 'CHIUSO';

      if (!isSessionOpen) return;
      try {
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(def.yahooTicker)}?interval=1m&range=1d`;
        const data = await fetchJsonWithTimeout<YahooChartResponse>(url);
        const res = data.chart?.result?.[0];
        const meta = res?.meta;
        const rawClose = res?.indicators?.quote?.[0]?.close?.filter((v): v is number => v != null) ?? [];
        const price = meta?.regularMarketPrice ?? (rawClose.length ? rawClose[rawClose.length - 1] : null);
        if (price !== null && Number.isFinite(price) && price > 0) {
          const clean = Number(price.toPrecision(6));
          snap.price = clean;
          const prevClose = meta?.chartPreviousClose;
          if (prevClose && prevClose > 0) {
            snap.change24hPct = Number((((clean - prevClose) / prevClose) * 100).toFixed(2));
          }
          snap.timestamp = meta?.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : nowIso;
          snap.recentPrices = mergeRecentPrices(
            snap.recentPrices,
            rawClose.slice(-24).map((v) => Number(v.toPrecision(6))),
            clean,
          );
          applyTickToLastCandle(snap, clean);
          updatedCount += 1;
        }
      } catch {
        // Keep last verified price
      }
    }),
  );

  return {
    snapshots: WATCHLIST.map((w) => nextBySymbol.get(w.symbol)!).filter(Boolean),
    updatedCount,
  };
}

export interface RealPublicStudySource {
  title: string;
  author: string;
  summary: string;
  url: string;
  sourceLabel: string;
}

/**
 * Fetches verifiable public quantitative finance preprints (arXiv q-fin) or Wikipedia financial reference
 * so real study cycles always ground in live public literature even without paid search quota.
 */
export async function fetchRealPublicStudyContext(book: LibraryBook, customQuery?: string | null): Promise<RealPublicStudySource | null> {
  const rawQuery = (customQuery && customQuery.trim().length > 2 ? customQuery.trim() : `${book.category} ${book.title}`).trim();
  const qLower = rawQuery.toLowerCase();

  // GitHub public repository search for MQL5 / EA / algorithmic strategy / quantitative code queries
  if (
    qLower.includes('mql5') ||
    qLower.includes('mt5') ||
    qLower.includes('expert advisor') ||
    qLower.includes('github') ||
    qLower.includes('scalping') ||
    qLower.includes('smc') ||
    qLower.includes('ict') ||
    qLower.includes('volume profile')
  ) {
    try {
      const ghQuery = encodeURIComponent(`${rawQuery.replace(/youtube|video|trascrizione/gi, '').trim()} trading`);
      const ghUrl = `https://api.github.com/search/repositories?q=${ghQuery}&sort=stars&order=desc&per_page=3`;
      const gh = await fetchJsonWithTimeout<{
        items?: Array<{ full_name?: string; html_url?: string; description?: string; stargazers_count?: number; owner?: { login?: string } }>;
      }>(ghUrl);
      const repo = gh.items?.[0];
      if (repo?.full_name && repo.html_url && isSafeHttpUrl(repo.html_url)) {
        return {
          title: `GitHub: ${repo.full_name} (${repo.stargazers_count ?? 0}★)`,
          author: repo.owner?.login ?? 'GitHub Open Source',
          summary: (repo.description || 'Repository open source verificabile di trading quantitativo / MQL5.').slice(0, 320),
          url: repo.html_url,
          sourceLabel: 'GitHub Public API (Codice verificabile)',
        };
      }
    } catch {
      // Fallback to arXiv / Wikipedia below
    }
  }

  const terms = rawQuery
    .replace(/[^\w\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 3)
    .map((w) => `all:${encodeURIComponent(w)}`);

  if (terms.length > 0) {
    try {
      const arxivUrl = `https://export.arxiv.org/api/query?search_query=cat:q-fin*+AND+${terms.join('+AND+')}&max_results=3&sortBy=submittedDate&sortOrder=descending`;
      const xml = await fetchTextWithTimeout(arxivUrl);
      const entry = xml.split(/<entry>/i)[1];
      if (entry) {
        const title = extractXmlTag(entry, 'title').replace(/\s+/g, ' ');
        const summary = extractXmlTag(entry, 'summary').replace(/\s+/g, ' ').slice(0, 320);
        const author = extractXmlTag(entry, 'name') || 'arXiv q-fin';
        const idUrl = extractXmlTag(entry, 'id').replace(/^http:\/\//i, 'https://');
        if (title && isSafeHttpUrl(idUrl)) {
          return {
            title,
            author,
            summary,
            url: idUrl,
            sourceLabel: 'arXiv Quantitative Finance (API pubblica reale)',
          };
        }
      }
    } catch {
      // Fallback to Wikipedia REST API below
    }
  }

  const wikiTerms: Record<string, string> = {
    'Quant & Backtest': 'Backtesting',
    Rischio: 'Kelly_criterion',
    'Market Microstructure': 'Market_microstructure',
    Macro: 'Monetary_policy',
    Forex: 'Foreign_exchange_market',
    Crypto: 'Bitcoin',
    Trading: 'Technical_analysis',
    Statistica: 'Statistical_hypothesis_testing',
    Psicologia: 'Behavioral_economics',
    Opzioni: 'Black%E2%80%93Scholes_model',
    Azioni: 'Modern_portfolio_theory',
  };
  const slug = wikiTerms[book.category] ?? 'Algorithmic_trading';
  try {
    const wikiUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`;
    const wiki = await fetchJsonWithTimeout<{ title?: string; extract?: string; content_urls?: { desktop?: { page?: string } } }>(wikiUrl);
    const pageUrl = wiki.content_urls?.desktop?.page;
    if (wiki.extract && pageUrl && isSafeHttpUrl(pageUrl)) {
      return {
        title: wiki.title ?? book.title,
        author: 'Wikipedia Financial Reference',
        summary: wiki.extract.slice(0, 320),
        url: pageUrl,
        sourceLabel: 'Wikipedia REST API (Fonte pubblica)',
      };
    }
  } catch {
    // Non-fatal fallback
  }

  return null;
}

function extractXmlTag(block: string, tag: string): string {
  const regex = new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`, 'i');
  const match = block.match(regex);
  return (match?.[1] ?? '').trim().replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}


export interface WebResearchResult {
  title: string;
  url: string;
  channel?: string;
  snippet?: string;
  source: 'YouTube' | 'Web';
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)))
    .replace(/\\u0026/g, '&').replace(/\\\//g, '/')
    .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function jsonStringField(block: string, field: string): string {
  const match = block.match(new RegExp(`"${field}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"`));
  if (!match) return '';
  try { return JSON.parse(`"${match[1]}"`) as string; } catch { return decodeHtmlEntities(match[1]); }
}

/** Parse public YouTube results HTML. Exported for deterministic tests. */
export function parseYouTubeSearchHtml(html: string, limit = 5): WebResearchResult[] {
  const results: WebResearchResult[] = [];
  const seen = new Set<string>();
  // videoRenderer blocks in ytInitialData; bounded slices avoid regex backtracking.
  const starts = [...html.matchAll(/"videoRenderer"\s*:\s*\{/g)].map((m) => m.index ?? 0);
  for (const start of starts) {
    const block = html.slice(start, start + 9000);
    const videoId = jsonStringField(block, 'videoId');
    if (!/^[A-Za-z0-9_-]{6,20}$/.test(videoId) || seen.has(videoId)) continue;
    const titleBlock = block.match(/"title"\s*:\s*\{([\s\S]{0,1800}?)\}\s*,\s*"(?:longBylineText|ownerText|shortBylineText|publishedTimeText|lengthText)"/)?.[1] ?? block;
    const titleRuns = [...titleBlock.matchAll(/"text"\s*:\s*"((?:\\.|[^"\\])*)"/g)]
      .map((m) => { try { return JSON.parse(`"${m[1]}"`) as string; } catch { return m[1]; } });
    const title = decodeHtmlEntities(titleRuns.join('') || jsonStringField(block, 'simpleText'));
    const channelBlock = block.match(/"(?:longBylineText|ownerText|shortBylineText)"\s*:\s*\{([\s\S]{0,1600}?)\}/)?.[1] ?? '';
    const channel = decodeHtmlEntities(jsonStringField(channelBlock, 'text'));
    if (!title) continue;
    seen.add(videoId);
    results.push({
      title,
      channel: channel || undefined,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      source: 'YouTube',
    });
    if (results.length >= limit) break;
  }
  if (results.length) return results;

  // RSS / Atom fallback shape (also useful if YouTube serves a feed-like page).
  for (const entry of html.split(/<entry>/i).slice(1)) {
    const title = decodeHtmlEntities(extractXmlTag(entry, 'title'));
    const videoId = extractXmlTag(entry, 'yt:videoId');
    const channel = decodeHtmlEntities(extractXmlTag(entry, 'name'));
    if (!title || !/^[A-Za-z0-9_-]{6,20}$/.test(videoId) || seen.has(videoId)) continue;
    seen.add(videoId);
    results.push({ title, channel: channel || undefined, url: `https://www.youtube.com/watch?v=${videoId}`, source: 'YouTube' });
    if (results.length >= limit) break;
  }
  return results;
}

export async function searchYouTubePublic(query: string, limit = 5): Promise<WebResearchResult[]> {
  const q = query.trim().slice(0, 180);
  if (!q) return [];
  const html = await fetchTextWithTimeout(
    `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&hl=it`,
    9000,
    'text/html,application/xhtml+xml,*/*',
  );
  return parseYouTubeSearchHtml(html, limit);
}

export function parseDuckDuckGoHtml(html: string, limit = 5): WebResearchResult[] {
  const results: WebResearchResult[] = [];
  const seen = new Set<string>();
  const anchorRe = /<a[^>]+class="[^"]*result__a[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  for (const match of html.matchAll(anchorRe)) {
    let url = decodeHtmlEntities(match[1]);
    try {
      const parsed = new URL(url, 'https://html.duckduckgo.com');
      url = parsed.searchParams.get('uddg') ?? parsed.toString();
    } catch { continue; }
    if (!isSafeHttpUrl(url) || seen.has(url)) continue;
    const title = decodeHtmlEntities(match[2]);
    if (!title) continue;
    seen.add(url);
    results.push({ title, url, source: 'Web' });
    if (results.length >= limit) break;
  }
  return results;
}

export async function searchWebPublic(query: string, limit = 5): Promise<WebResearchResult[]> {
  const q = query.trim().slice(0, 180);
  if (!q) return [];
  try {
    const html = await fetchTextWithTimeout(
      `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`,
      9000,
      'text/html,application/xhtml+xml,*/*',
    );
    const parsed = parseDuckDuckGoHtml(html, limit);
    if (parsed.length) return parsed;
  } catch { /* Bing RSS fallback below */ }
  const rss = await fetchTextWithTimeout(
    `https://www.bing.com/search?format=rss&q=${encodeURIComponent(q)}`,
    9000,
    'application/rss+xml,application/xml,text/xml,*/*',
  );
  const results: WebResearchResult[] = [];
  for (const item of rss.split(/<item>/i).slice(1)) {
    const title = decodeHtmlEntities(extractXmlTag(item, 'title'));
    const url = decodeHtmlEntities(extractXmlTag(item, 'link'));
    const snippet = decodeHtmlEntities(extractXmlTag(item, 'description'));
    if (!title || !isSafeHttpUrl(url)) continue;
    results.push({ title, url, snippet: snippet || undefined, source: 'Web' });
    if (results.length >= limit) break;
  }
  return results;
}

export async function fetchPublicNews(): Promise<{ items: NewsItem[]; errors: string[] }> {
  const feeds = [
    { name: 'CoinDesk RSS', url: 'https://www.coindesk.com/arc/outboundfeeds/rss/', category: 'Crypto' },
    { name: 'BCE Press RSS', url: 'https://www.ecb.europa.eu/rss/press.html', category: 'Macro/BCE' },
    { name: 'Federal Reserve RSS', url: 'https://www.federalreserve.gov/feeds/press_monetary.xml', category: 'Macro/FED' },
    { name: 'Yahoo Finance News', url: 'https://finance.yahoo.com/news/rssindex', category: 'Mercati' },
  ];

  const items: NewsItem[] = [];
  const errors: string[] = [];

  await Promise.all(
    feeds.map(async (feed) => {
      try {
        const xml = await fetchTextWithTimeout(feed.url);
        const blocks = xml.split(/<item\b[^>]*>/i).slice(1, 6);
        for (const block of blocks) {
          const title = extractXmlTag(block, 'title');
          const link = extractXmlTag(block, 'link');
          const pubDate = extractXmlTag(block, 'pubDate');
          if (!title || !isSafeHttpUrl(link)) continue;
          const lower = title.toLowerCase();
          const highRisk =
            lower.includes('fomc') ||
            lower.includes('rate decision') ||
            lower.includes('interest rate') ||
            lower.includes('inflation') ||
            lower.includes('cpi') ||
            lower.includes('nonfarm') ||
            lower.includes('payroll') ||
            lower.includes('monetary policy');
          const parsedDate = Date.parse(pubDate);
          items.push({
            id: `news_${Math.abs(title.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 0))}`,
            title,
            source: feed.name,
            url: link,
            publishedAt: Number.isFinite(parsedDate) ? new Date(parsedDate).toISOString() : new Date().toISOString(),
            category: feed.category,
            riskImpact: highRisk ? 'ALTO' : 'NORMALE',
          });
        }
      } catch (err) {
        errors.push(`${feed.name}: ${err instanceof Error ? err.message : 'non disponibile'}`);
      }
    }),
  );

  // Deduplicate by title & sort newest first
  const seen = new Set<string>();
  const unique = items
    .filter((i) => {
      const k = i.title.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, 18);

  return { items: unique, errors };
}
