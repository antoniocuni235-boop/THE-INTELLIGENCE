import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UNIQUE_WATCHLIST,
  buildLastRealPriceFallback,
  clearLastRealPriceCache,
  dedupeSnapshotsBySymbol,
  dedupeSymbolDefinitions,
  fetchJsonWithTimeout,
  getLastRealPrice,
  isRetryableHttpStatus,
  parseCoinbaseCandles,
  parseCoinbaseStats,
  parseKrakenOhlc,
  parseKrakenTicker,
  refreshLivePricesFast,
  rememberLastRealPrice,
  scanAllMarkets,
  type SymbolDefinition,
} from './markets';
import type { MarketSnapshot } from '../src/shared/types';

function makeSnapshot(overrides: Partial<MarketSnapshot>): MarketSnapshot {
  return {
    symbol: 'BTCUSD',
    displayName: 'Bitcoin / USD',
    assetClass: 'Crypto',
    price: 100,
    change24hPct: 1,
    high24h: 110,
    low24h: 90,
    spreadPctDeclared: 0.08,
    status: 'APERTO',
    source: 'Binance Public REST API',
    timestamp: new Date().toISOString(),
    mtf: [],
    mt5Eligible: true,
    ...overrides,
  };
}

const jsonResponse = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

test('Coinbase parser: candles newest-first -> chronological, stats change', () => {
  const candles = parseCoinbaseCandles([[7200, 9, 12, 10, 11, 5], [3600, 8, 11, 9, 10, 4], ['x', 0, 0, 0, 0, 0]]);
  assert.equal(candles.length, 2);
  assert.deepEqual(candles[0], { time: 3600000, open: 9, high: 11, low: 8, close: 10, volume: 4 });
  const q = parseCoinbaseStats({ open: '100', high: '120', low: '90', last: '110' });
  assert.equal(q?.price, 110); assert.equal(q?.change24hPct, 10); assert.equal(q?.high24h, 120);
  assert.equal(parseCoinbaseStats({ last: '0' }), null);
});

test('Kraken parser: OHLC + ticker 24h high/low', () => {
  const candles = parseKrakenOhlc({ result: { XXBTZUSD: [[3600, '9', '11', '8', '10', '9.5', '4', 7]], last: 3600 } });
  assert.deepEqual(candles[0], { time: 3600000, open: 9, high: 11, low: 8, close: 10, volume: 4 });
  const q = parseKrakenTicker({ result: { XXBTZUSD: { c: ['110', '0.1'], o: '100', h: ['115', '120'], l: ['95', '90'] } } });
  assert.equal(q?.price, 110); assert.equal(q?.change24hPct, 10); assert.equal(q?.high24h, 120); assert.equal(q?.low24h, 90);
  assert.deepEqual(parseKrakenOhlc({ result: {} }), []);
});

test('dedupe simboli e snapshot: il duplicato null non cancella il prezzo reale', () => {
  const def = (symbol: string): SymbolDefinition => ({
    symbol, displayName: symbol, assetClass: 'Crypto', spreadPctDeclared: 0.1, mt5Eligible: true,
  });
  assert.deepEqual(
    dedupeSymbolDefinitions([def('BTCUSD'), def('btcusd'), def('ETHUSD')]).map((d) => d.symbol),
    ['BTCUSD', 'ETHUSD'],
  );
  assert.equal(new Set(UNIQUE_WATCHLIST.map((d) => d.symbol)).size, UNIQUE_WATCHLIST.length);

  const real = makeSnapshot({ price: 100, timestamp: '2027-01-01T10:00:00.000Z' });
  const nullNewer = makeSnapshot({ price: null, status: 'DATA UNAVAILABLE', timestamp: '2027-01-01T11:00:00.000Z' });
  const realNewer = makeSnapshot({ price: 101, timestamp: '2027-01-01T12:00:00.000Z' });
  assert.equal(dedupeSnapshotsBySymbol([real, nullNewer])[0].price, 100);
  assert.equal(dedupeSnapshotsBySymbol([nullNewer, real])[0].price, 100);
  assert.equal(dedupeSnapshotsBySymbol([real, realNewer])[0].price, 101);
});

test('cache ultimo prezzo reale: validazione, no sovrascrittura vecchia, scadenza', () => {
  clearLastRealPriceCache();
  const now = new Date('2027-01-02T12:00:00.000Z');
  const entry = {
    symbol: 'BTCUSD', price: 100, change24hPct: 1, high24h: 110, low24h: 90,
    timestamp: '2027-01-02T11:00:00.000Z', source: 'Binance Public REST API',
  };
  assert.equal(rememberLastRealPrice(entry, now), true);
  // Più vecchio: non sovrascrive. Invalidi: mai in cache (niente inventato).
  assert.equal(rememberLastRealPrice({ ...entry, price: 99, timestamp: '2027-01-02T10:00:00.000Z' }, now), false);
  assert.equal(rememberLastRealPrice({ ...entry, symbol: 'ETHUSD', price: 0 }, now), false);
  assert.equal(rememberLastRealPrice({ ...entry, symbol: 'ETHUSD', price: Number.NaN }, now), false);
  assert.equal(rememberLastRealPrice({ ...entry, symbol: 'ETHUSD', timestamp: 'non-una-data' }, now), false);
  assert.equal(rememberLastRealPrice({ ...entry, symbol: 'ETHUSD', timestamp: '2027-01-02T14:00:00.000Z' }, now), false);
  assert.equal(getLastRealPrice('BTCUSD', 'Crypto', now)?.price, 100);
  assert.equal(getLastRealPrice('ETHUSD', 'Crypto', now), undefined);
  // Crypto scade dopo 24h; tradizionale dopo 96h (weekend lungo).
  assert.equal(getLastRealPrice('BTCUSD', 'Crypto', new Date('2027-01-03T12:00:01.000Z')), undefined);
  assert.equal(rememberLastRealPrice({ ...entry, symbol: 'AAPL', timestamp: '2027-01-02T11:00:00.000Z' }, now), true);
  assert.equal(getLastRealPrice('AAPL', 'Azioni/ETF', new Date('2027-01-06T10:00:00.000Z'))?.price, 100);
  assert.equal(getLastRealPrice('AAPL', 'Azioni/ETF', new Date('2027-01-06T12:00:01.000Z')), undefined);
  clearLastRealPriceCache();
});

test('fallback cache: timestamp originale, status non eseguibile, mtf vuota', () => {
  const def = UNIQUE_WATCHLIST.find((d) => d.symbol === 'BTCUSD')!;
  const now = new Date('2027-01-02T12:00:00.000Z');
  const cached = {
    symbol: 'BTCUSD', price: 100, change24hPct: 1, high24h: 110, low24h: 90,
    timestamp: '2027-01-02T11:00:00.000Z', source: 'Binance Public REST API',
  };
  const open = buildLastRealPriceFallback(def, cached, now, { sessionOpen: true, reason: 'Fonti giù.' });
  assert.equal(open.price, 100);
  assert.equal(open.timestamp, cached.timestamp); // mai riscritto a "ora"
  assert.equal(open.status, 'DATA UNAVAILABLE');
  assert.deepEqual(open.mtf, []);
  assert.match(open.source, /Ultimo prezzo reale noto \(cache\) · Binance/);
  assert.match(open.errorReason ?? '', /nessun prezzo inventato/);
  const closed = buildLastRealPriceFallback(def, cached, now, { sessionOpen: false, reason: 'Fonti giù.' });
  assert.equal(closed.status, 'CHIUSO');
  // Niente doppio prefisso se la fonte è già etichettata cache.
  const again = buildLastRealPriceFallback(def, { ...cached, source: open.source }, now, {
    sessionOpen: true, reason: 'Fonti giù.',
  });
  assert.equal(again.source, open.source);
});

test('retry: solo transient, backoff, Retry-After, niente retry su 451', async () => {
  assert.equal(isRetryableHttpStatus(500), true);
  assert.equal(isRetryableHttpStatus(429), true);
  assert.equal(isRetryableHttpStatus(451), false);
  assert.equal(isRetryableHttpStatus(404), false);

  const sleeps: number[] = [];
  const sleepImpl = async (ms: number) => { sleeps.push(ms); };

  let calls = 0;
  const flaky = (async () => (++calls === 1 ? jsonResponse({}, 503) : jsonResponse({ ok: true }))) as typeof fetch;
  assert.deepEqual(
    await fetchJsonWithTimeout('https://example.test/flaky', { fetchImpl: flaky, sleepImpl, retryDelayMs: 10 }),
    { ok: true },
  );
  assert.equal(calls, 2);
  assert.deepEqual(sleeps, [10]);

  calls = 0;
  const geo = (async () => { calls++; return jsonResponse({}, 451); }) as typeof fetch;
  await assert.rejects(
    fetchJsonWithTimeout('https://example.test/geo', { fetchImpl: geo, sleepImpl }),
    /HTTP 451/,
  );
  assert.equal(calls, 1);

  calls = 0;
  sleeps.length = 0;
  const limited = (async () =>
    ++calls === 1 ? jsonResponse({}, 429, { 'retry-after': '1' }) : jsonResponse({ ok: 1 })) as typeof fetch;
  await fetchJsonWithTimeout('https://example.test/limited', { fetchImpl: limited, sleepImpl, retryDelayMs: 10 });
  assert.deepEqual(sleeps, [1000]); // Retry-After rispettato (cappato a 2s)

  calls = 0;
  const hanging = (async () => { calls++; return new Promise<Response>(() => undefined); }) as typeof fetch;
  await assert.rejects(
    fetchJsonWithTimeout('https://example.test/hanging', {
      fetchImpl: hanging, sleepImpl, timeoutMs: 20, retries: 1, retryDelayMs: 1,
    }),
    /Timeout 20ms/,
  );
  assert.equal(calls, 2); // timeout = transient, un retry poi basta
});

test('dedupe in-flight: richieste identiche concorrenti = una sola fetch', async () => {
  let calls = 0;
  const slow = (async () => {
    calls++;
    await new Promise((r) => setTimeout(r, 30));
    return jsonResponse({ n: calls });
  }) as typeof fetch;
  const [a, b] = await Promise.all([
    fetchJsonWithTimeout<{ n: number }>('https://example.test/same', { fetchImpl: slow }),
    fetchJsonWithTimeout<{ n: number }>('https://example.test/same', { fetchImpl: slow }),
  ]);
  assert.equal(calls, 1);
  assert.deepEqual(a, b);
  await fetchJsonWithTimeout('https://example.test/same', { fetchImpl: slow });
  assert.equal(calls, 2); // dopo il settle, nuova richiesta vera
});

test('scan con tutte le fonti giù: ultimo reale da prev/cache, resto null onesto', async () => {
  clearLastRealPriceCache();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => jsonResponse({}, 404)) as typeof fetch;
  try {
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const prev = [
      makeSnapshot({ symbol: 'BTCUSD', price: 100, timestamp: hourAgo }),
      // Duplicato null più recente: non deve cancellare il prezzo reale.
      makeSnapshot({ symbol: 'BTCUSD', price: null, status: 'DATA UNAVAILABLE', timestamp: new Date().toISOString() }),
      makeSnapshot({
        symbol: 'AAPL', displayName: 'Apple Inc.', assetClass: 'Azioni/ETF',
        price: 200, source: 'Yahoo Finance Chart API (AAPL)', timestamp: hourAgo,
      }),
    ];
    const { snapshots, status, errors } = await scanAllMarkets(prev);
    assert.equal(snapshots.length, UNIQUE_WATCHLIST.length);
    assert.equal(new Set(snapshots.map((s) => s.symbol)).size, snapshots.length);
    const btc = snapshots.find((s) => s.symbol === 'BTCUSD')!;
    assert.equal(btc.price, 100);
    assert.equal(btc.timestamp, hourAgo);
    assert.equal(btc.status, 'DATA UNAVAILABLE');
    assert.deepEqual(btc.mtf, []);
    assert.match(btc.source, /Ultimo prezzo reale noto \(cache\)/);
    const aapl = snapshots.find((s) => s.symbol === 'AAPL')!;
    assert.equal(aapl.price, 200);
    assert.equal(aapl.timestamp, hourAgo);
    assert.notEqual(aapl.status, 'APERTO'); // DATA UNAVAILABLE o CHIUSO, mai live finto
    const eth = snapshots.find((s) => s.symbol === 'ETHUSD')!;
    assert.equal(eth.price, null); // nessun reale noto: nessun prezzo inventato
    assert.equal(eth.status, 'DATA UNAVAILABLE');
    assert.equal(status, 'ERRORE'); // 0 freschi: la cache non maschera il guasto
    assert.ok(errors.some((e) => e.includes('2 simboli con ultimo prezzo reale noto')));

    // Senza prev, la cache di processo conserva ancora l'ultimo reale.
    const again = await scanAllMarkets([]);
    assert.equal(again.snapshots.find((s) => s.symbol === 'BTCUSD')?.price, 100);

    // Cache svuotata e nessun prev: tutto DATA UNAVAILABLE con price null.
    clearLastRealPriceCache();
    const empty = await scanAllMarkets([]);
    assert.ok(empty.snapshots.every((s) => s.price === null && s.status === 'DATA UNAVAILABLE'));
    assert.equal(empty.status, 'ERRORE');
  } finally {
    globalThis.fetch = originalFetch;
    clearLastRealPriceCache();
  }
});

test('tick veloce fonti giù: blip tollerato, stale declassato, null riempito da cache', async () => {
  clearLastRealPriceCache();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => jsonResponse({}, 404)) as typeof fetch;
  try {
    const now = Date.now();
    rememberLastRealPrice({
      symbol: 'SOLUSD', price: 50, change24hPct: null, high24h: null, low24h: null,
      timestamp: new Date(now - 30 * 60 * 1000).toISOString(), source: 'Kraken Public API',
    });
    const existing = [
      makeSnapshot({ symbol: 'BTCUSD', price: 100, timestamp: new Date(now - 20 * 60 * 1000).toISOString() }),
      makeSnapshot({ symbol: 'BTCUSD', price: null, status: 'DATA UNAVAILABLE', timestamp: new Date(now).toISOString() }),
      makeSnapshot({ symbol: 'ETHUSD', displayName: 'Ethereum / USD', price: 10, timestamp: new Date(now - 60 * 1000).toISOString() }),
      makeSnapshot({ symbol: 'SOLUSD', displayName: 'Solana / USD', price: null, status: 'DATA UNAVAILABLE', timestamp: new Date(now).toISOString() }),
    ];
    const { snapshots, updatedCount } = await refreshLivePricesFast(existing);
    assert.equal(updatedCount, 0);
    assert.equal(snapshots.length, 3); // dedupe BTC
    const btc = snapshots.find((s) => s.symbol === 'BTCUSD')!;
    assert.equal(btc.price, 100); // reale vecchio mostrato...
    assert.equal(btc.status, 'DATA UNAVAILABLE'); // ...ma non come live
    assert.match(btc.source, /Ultimo prezzo reale noto \(cache\)/);
    const eth = snapshots.find((s) => s.symbol === 'ETHUSD')!;
    assert.equal(eth.price, 10);
    assert.equal(eth.status, 'APERTO'); // blip di 1 min, timestamp dichiara l'età
    const sol = snapshots.find((s) => s.symbol === 'SOLUSD')!;
    assert.equal(sol.price, 50);
    assert.equal(sol.status, 'DATA UNAVAILABLE');
  } finally {
    globalThis.fetch = originalFetch;
    clearLastRealPriceCache();
  }
});
