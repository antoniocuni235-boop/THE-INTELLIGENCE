export function formatTickPrice(price: number | null | undefined, symbol = ''): string {
  if (price === null || price === undefined || !Number.isFinite(price)) return 'N/D';
  const abs = Math.abs(price);
  const fx = /^(EURUSD|GBPUSD|AUDUSD|USDCHF)$/.test(symbol);
  const jpy = symbol === 'USDJPY';
  const decimals = fx ? 5 : jpy ? 3 : abs >= 10000 ? 2 : abs >= 100 ? 2 : abs >= 1 ? 4 : abs >= 0.01 ? 6 : 8;
  return price.toLocaleString('it-IT', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatSignedPct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'N/D';
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
}

export function dataAgeLabel(timestamp: string | null | undefined, maxAgeMinutes = 15, nowMs = Date.now()): string {
  if (!timestamp) return 'timestamp assente · STALE';
  const ms = Date.parse(timestamp);
  if (!Number.isFinite(ms)) return 'timestamp non valido · STALE';
  const ageMin = Math.max(0, Math.round((nowMs - ms) / 60000));
  return `età ${ageMin} min${ageMin > maxAgeMinutes ? ' · STALE' : ''}`;
}

export function formatEurSigned(value: number): string {
  return `${value > 0 ? '+' : ''}${value.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}
