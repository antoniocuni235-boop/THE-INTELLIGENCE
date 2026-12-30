import React, { useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import type { MarketAssetClass, MarketSnapshot, NewsItem } from '../shared/types';

interface MarketsViewProps {
  markets: MarketSnapshot[];
  news: NewsItem[];
  lastScanAt: string | null;
  lastScanStatus: string;
  onScanNow: () => Promise<void>;
  busy: boolean;
}

const ASSET_FILTERS: Array<'TUTTI' | MarketAssetClass> = [
  'TUTTI',
  'Crypto',
  'Forex',
  'Metalli',
  'Indici',
  'Azioni/ETF',
  'Materie Prime',
];

function formatPrice(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return 'DATA UNAVAILABLE';
  if (val >= 1000) return val.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (val >= 10) return val.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  return val.toLocaleString('it-IT', { minimumFractionDigits: 4, maximumFractionDigits: 5 });
}

export function MarketsView({
  markets,
  news,
  lastScanAt,
  lastScanStatus,
  onScanNow,
  busy,
}: MarketsViewProps) {
  const [filter, setFilter] = useState<'TUTTI' | MarketAssetClass>('TUTTI');
  const filtered = filter === 'TUTTI' ? markets : markets.filter((m) => m.assetClass === filter);

  return (
    <div className="space-y-6">
      {/* Header & controls */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A]">Mercati Reali 24/7 — Tutti gli Asset</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Ultimo scan: {lastScanAt ? `${new Date(lastScanAt).toLocaleString('it-IT')} (${lastScanStatus})` : 'MAI ESEGUITO'} ·
            Scan automatico server ogni 5 minuti anche a pagina chiusa
          </p>
        </div>
        <button
          type="button"
          onClick={onScanNow}
          disabled={busy}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md bg-[#1E3A5F] text-white hover:bg-[#162C49] disabled:opacity-50 whitespace-nowrap"
        >
          <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
          Scan ora
        </button>
      </div>

      {/* Interactive segmented filter */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtro classe asset">
        {ASSET_FILTERS.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              filter === cat
                ? 'bg-[#1E3A5F] text-white'
                : 'bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Market table */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#64748B]">
            Nessun dato di mercato caricato ancora. Premi <strong>Scan ora</strong> per interrogare le API pubbliche reali.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                  <th className="py-3 px-4 whitespace-nowrap">Simbolo</th>
                  <th className="py-3 px-4 whitespace-nowrap">Classe</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Prezzo reale</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Var. 24h</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Spread dich.</th>
                  <th className="py-3 px-4 whitespace-nowrap">Multi-Timeframe</th>
                  <th className="py-3 px-4 whitespace-nowrap">Stato</th>
                  <th className="py-3 px-4 whitespace-nowrap">Fonte e Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {filtered.map((m) => (
                  <tr key={m.symbol} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-[#0F172A]">{m.symbol}</div>
                      <div className="text-xs text-[#64748B]">{m.displayName}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475569] whitespace-nowrap">{m.assetClass}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                      {formatPrice(m.price)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                        m.change24hPct === null
                          ? 'text-[#64748B]'
                          : m.change24hPct >= 0
                            ? 'text-[#15803D]'
                            : 'text-[#B91C1C]'
                      }`}
                    >
                      {m.change24hPct === null ? 'N/D' : `${m.change24hPct >= 0 ? '+' : ''}${m.change24hPct.toFixed(2)}%`}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#475569] tabular-nums whitespace-nowrap">
                      {m.spreadPctDeclared.toFixed(2)}%
                    </td>
                    <td className="py-3 px-4 text-xs text-[#334155] min-w-[200px]">
                      {m.mtf.length === 0 ? (
                        <span className="text-[#94A3B8]">Dati candele non disponibili</span>
                      ) : (
                        <div className="flex flex-col gap-0.5 font-mono">
                          {m.mtf.map((tf) => (
                            <span key={tf.timeframe}>
                              {tf.timeframe}: {tf.trend} {tf.rsi14 !== null ? `· RSI ${tf.rsi14}` : ''}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td
                      className={`py-3 px-4 font-mono text-xs font-semibold whitespace-nowrap ${
                        m.status === 'APERTO'
                          ? 'text-[#15803D]'
                          : m.status === 'CHIUSO'
                            ? 'text-[#B45309]'
                            : 'text-[#B91C1C]'
                      }`}
                    >
                      {m.status}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475569] min-w-[180px]">
                      <div className="truncate max-w-[220px]" title={m.source}>{m.source}</div>
                      <div className="font-mono text-[#64748B]">{m.timestamp.slice(0, 16).replace('T', ' ')} UTC</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Real News Feed */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0]">
          <h3 className="text-base font-semibold text-[#0F172A]">News Macro & Mercati (Fonti reali RSS con link)</h3>
          <p className="text-xs text-[#64748B]">CoinDesk, BCE, Federal Reserve, Yahoo Finance · Nessuna notizia inventata</p>
        </div>
        {news.length === 0 ? (
          <div className="p-6 text-sm text-[#64748B]">
            DATA UNAVAILABLE — Nessun feed RSS pubblico raggiunto nell’ultimo scan.
          </div>
        ) : (
          <ul className="divide-y divide-[#F1F5F9]">
            {news.map((n) => (
              <li key={n.id} className="px-4 py-3 flex flex-wrap items-start justify-between gap-2 hover:bg-[#F8FAFC]">
                <div className="min-w-0 flex-1">
                  <a
                    href={n.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-medium text-[#0F172A] hover:text-[#1E3A5F] inline-flex items-center gap-1.5"
                  >
                    <span>{n.title}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[#64748B]" />
                  </a>
                  <div className="text-xs text-[#64748B] mt-0.5 font-mono">
                    {n.source} · {n.category} · {n.publishedAt.slice(0, 16).replace('T', ' ')} UTC
                  </div>
                </div>
                <span className={`text-xs font-mono font-semibold whitespace-nowrap ${n.riskImpact === 'ALTO' ? 'text-[#B91C1C]' : 'text-[#64748B]'}`}>
                  {n.riskImpact === 'ALTO' ? 'IMPATTO ALTO' : 'NORMALE'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
