import React, { useState } from 'react';
import { BarChart3, BookOpen, ExternalLink, FlaskConical } from 'lucide-react';
import type { Agent, BacktestMetrics, LibraryBook, MarketSnapshot, StudyRecord } from '../shared/types';
import type { BacktestStrategyKey } from '../shared/indicators';

interface LibraryViewProps {
  library: LibraryBook[];
  studies: StudyRecord[];
  agents: Agent[];
  markets: MarketSnapshot[];
  onStartStudy: (agentId?: string, bookId?: string) => Promise<void>;
  onRunBacktest: (symbol: string, timeframe: '15m' | '1h' | '4h' | '1d', strategyKey: BacktestStrategyKey) => Promise<BacktestMetrics | null>;
  onCompareStrategies: (symbol: string, timeframe: '15m' | '1h' | '4h' | '1d') => Promise<BacktestMetrics[]>;
  busy: boolean;
}

export function LibraryView({
  library,
  studies,
  agents,
  markets,
  onStartStudy,
  onRunBacktest,
  onCompareStrategies,
  busy,
}: LibraryViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('Tutte');
  const [selectedAgentId, setSelectedAgentId] = useState<string>('quant_researcher');
  const [btSymbol, setBtSymbol] = useState<string>('BTCUSD');
  const [btTimeframe, setBtTimeframe] = useState<'15m' | '1h' | '4h' | '1d'>('1h');
  const [btStrategy, setBtStrategy] = useState<BacktestStrategyKey>('regime_adaptive_combo');
  const [btResult, setBtResult] = useState<BacktestMetrics | null>(null);
  const [cmpResults, setCmpResults] = useState<BacktestMetrics[]>([]);
  const [btBusy, setBtBusy] = useState(false);

  const categories = ['Tutte', ...Array.from(new Set(library.map((b) => b.category)))];
  const filteredBooks =
    selectedCategory === 'Tutte' ? library : library.filter((b) => b.category === selectedCategory);

  const handleBacktest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBtBusy(true);
    try {
      const res = await onRunBacktest(btSymbol, btTimeframe, btStrategy);
      if (res) setBtResult(res);
    } finally {
      setBtBusy(false);
    }
  };

  const handleCompare = async () => {
    setBtBusy(true);
    try {
      const rows = await onCompareStrategies(btSymbol, btTimeframe);
      setCmpResults(rows);
    } finally {
      setBtBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Research Academy Header */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-lg font-bold text-[#0F172A]">The Research Academy & Strategy Lab</h2>
          <p className="text-xs text-[#64748B]">
            Ciclo continuo: <strong>Studio → Ipotesi → Backtest OOS 60/40 → Walk-Forward → Monte Carlo 200 → Paper Test → Memoria</strong>.
            Solo fonti pubbliche reali con link verificabili. Nessuna promessa di guadagni.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="study-agent-select" className="sr-only">Seleziona agente per studiare</label>
          <select
            id="study-agent-select"
            value={selectedAgentId}
            onChange={(e) => setSelectedAgentId(e.target.value)}
            className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-md bg-white text-[#0F172A]"
          >
            {agents.filter((a) => !a.fired && !a.poweredOff).map((a) => (
              <option key={a.id} value={a.id}>
                {a.codeNumber ? `${a.codeNumber} ` : ''}{a.name} ({a.role}) · {a.studyCount} studi
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={() => onStartStudy(selectedAgentId)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md bg-[#1E3A5F] text-white hover:bg-[#162C49] disabled:opacity-50 whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4" />
            Studia ora (Web Reale)
          </button>
        </div>
      </div>

      {/* Strategy Lab: Out-of-Sample + Walk-Forward + Monte Carlo + Multi-Strategy Compare */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-[#1E3A5F]" />
            <h3 className="text-base font-semibold text-[#0F172A]">Strategy Lab (OOS 60/40 · Walk-Forward · Monte Carlo 200)</h3>
          </div>
          <button
            type="button"
            disabled={btBusy}
            onClick={handleCompare}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#1E3A5F] text-white hover:bg-[#162C49] disabled:opacity-50 whitespace-nowrap"
          >
            <BarChart3 className="w-4 h-4" />
            {btBusy ? 'Analisi...' : 'Confronta tutte le 4 strategie'}
          </button>
        </div>

        <form onSubmit={handleBacktest} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label htmlFor="bt-symbol" className="block text-xs font-medium text-[#475569] mb-1">Mercato</label>
            <select
              id="bt-symbol"
              value={btSymbol}
              onChange={(e) => setBtSymbol(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md bg-white"
            >
              {(markets.length > 0 ? markets.map((m) => m.symbol) : ['BTCUSD', 'ETHUSD', 'SOLUSD', 'EURUSD', 'XAUUSD', 'SPX', 'AAPL']).map((sym) => (
                <option key={sym} value={sym}>{sym}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="bt-tf" className="block text-xs font-medium text-[#475569] mb-1">Timeframe</label>
            <select
              id="bt-tf"
              value={btTimeframe}
              onChange={(e) => setBtTimeframe(e.target.value as '15m' | '1h' | '4h' | '1d')}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md bg-white"
            >
              <option value="15m">15m</option>
              <option value="1h">1h</option>
              <option value="4h">4h</option>
              <option value="1d">1d</option>
            </select>
          </div>
          <div>
            <label htmlFor="bt-strat" className="block text-xs font-medium text-[#475569] mb-1">Strategia / Ipotesi</label>
            <select
              id="bt-strat"
              value={btStrategy}
              onChange={(e) => setBtStrategy(e.target.value as BacktestStrategyKey)}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md bg-white"
            >
              <option value="regime_adaptive_combo">Regime Adaptive Multi-Factor (Combinata)</option>
              <option value="ema_cross_trend">EMA 12/34 Trend Cross</option>
              <option value="rsi_mean_reversion">RSI 14 Mean Reversion</option>
              <option value="volatility_breakout">Donchian 20 Volatility Breakout</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={btBusy}
            className="px-4 py-2 text-sm font-semibold rounded-md bg-[#0F172A] text-white hover:bg-[#1E293B] disabled:opacity-50 whitespace-nowrap"
          >
            {btBusy ? 'Test in corso...' : 'Esegui Backtest OOS'}
          </button>
        </form>

        {btResult && (
          <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md space-y-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-[#0F172A]">
                {btResult.strategyName} · {btResult.symbol} ({btResult.timeframe})
              </div>
              <span
                className={`font-mono text-xs font-semibold ${
                  btResult.verdict === 'CANDIDATO PAPER' && btResult.tradesCount > 0
                    ? 'text-[#15803D]'
                    : btResult.verdict === 'SCARTATO'
                      ? 'text-[#B91C1C]'
                      : 'text-[#B45309]'
                }`}
              >
                {btResult.verdict}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono text-xs tabular-nums">
              <div><span className="text-[#64748B]">Trade OOS:</span> <strong className="text-[#0F172A]">{btResult.tradesCount}</strong></div>
              <div><span className="text-[#64748B]">Win Rate:</span> <strong className="text-[#0F172A]">{btResult.winRatePct}%</strong></div>
              <div><span className="text-[#64748B]">Profit Factor:</span> <strong className="text-[#0F172A]">{btResult.profitFactor ?? 'N/A'}</strong></div>
              <div><span className="text-[#64748B]">Max Drawdown:</span> <strong className="text-[#0F172A]">{btResult.maxDrawdownPct}%</strong></div>
              <div><span className="text-[#64748B]">Ritorno netto:</span> <strong className={btResult.netReturnPct >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}>{btResult.netReturnPct}%</strong></div>
              <div><span className="text-[#64748B]">Sortino:</span> <strong className="text-[#0F172A]">{btResult.sortinoApprox ?? 'N/A'}</strong></div>
              <div><span className="text-[#64748B]">Recovery F.:</span> <strong className="text-[#0F172A]">{btResult.recoveryFactor ?? 'N/A'}</strong></div>
              <div><span className="text-[#64748B]">Expectancy:</span> <strong className="text-[#0F172A]">{btResult.expectancyPct ?? 0}%</strong></div>
              <div><span className="text-[#64748B]">Avg Win:</span> <strong className="text-[#15803D]">{btResult.avgWinPct ?? 0}%</strong></div>
              <div><span className="text-[#64748B]">Avg Loss:</span> <strong className="text-[#B91C1C]">{btResult.avgLossPct ?? 0}%</strong></div>
            </div>

            {btResult.walkForward && btResult.walkForward.length > 0 && (
              <div className="pt-2 border-t border-[#E2E8F0] space-y-1.5">
                <div className="text-xs font-semibold text-[#0F172A]">Walk-Forward (3 finestre indipendenti):</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                  {btResult.walkForward.map((wf) => (
                    <div key={wf.segment} className="p-2 bg-white border border-[#E2E8F0] rounded">
                      <div className="text-[#64748B]">{wf.segment} · {wf.tradesCount} trade</div>
                      <div className={wf.netReturnPct >= 0 ? 'text-[#15803D] font-semibold' : 'text-[#B91C1C] font-semibold'}>
                        Net {wf.netReturnPct}% · WR {wf.winRatePct}%
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {btResult.monteCarlo && (
              <div className="pt-2 border-t border-[#E2E8F0] grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono text-xs tabular-nums">
                <div><span className="text-[#64748B]">MC Runs:</span> <strong>{btResult.monteCarlo.iterations}</strong></div>
                <div><span className="text-[#64748B]">MC p05:</span> <strong className="text-[#B91C1C]">{btResult.monteCarlo.p05ReturnPct}%</strong></div>
                <div><span className="text-[#64748B]">MC Mediana:</span> <strong>{btResult.monteCarlo.medianReturnPct}%</strong></div>
                <div><span className="text-[#64748B]">MC p95:</span> <strong className="text-[#15803D]">{btResult.monteCarlo.p95ReturnPct}%</strong></div>
                <div><span className="text-[#64748B]">Prob. &gt;0:</span> <strong>{btResult.monteCarlo.probPositivePct}%</strong></div>
              </div>
            )}

            <p className="text-xs text-[#475569]">
              {btResult.tradesCount === 0 ? 'NON PROVATO: 0 trade OOS, nessun successo. ' : ''}{btResult.verdictReason} · Fonte completa: {btResult.source} · Candele: {btResult.candlesCount} (IS {btResult.inSampleCount} / OOS {btResult.outOfSampleCount}).
            </p>
          </div>
        )}

        {cmpResults.length > 0 && (
          <div className="overflow-x-auto border border-[#E2E8F0] rounded-md">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F8FAFC] text-[#475569] font-semibold border-b border-[#E2E8F0]">
                <tr>
                  <th className="px-3 py-2">Strategia</th>
                  <th className="px-3 py-2">Trade</th>
                  <th className="px-3 py-2">Net %</th>
                  <th className="px-3 py-2">PF</th>
                  <th className="px-3 py-2">Sortino</th>
                  <th className="px-3 py-2">Max DD</th>
                  <th className="px-3 py-2">MC p05 / p95</th>
                  <th className="px-3 py-2">Verdetto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] font-mono tabular-nums">
                {cmpResults.map((r) => (
                  <tr key={r.strategyName} className="hover:bg-[#F8FAFC]">
                    <td className="px-3 py-2 font-sans font-semibold text-[#0F172A]">{r.strategyName}</td>
                    <td className="px-3 py-2">{r.tradesCount}</td>
                    <td className={r.tradesCount === 0 ? 'px-3 py-2 text-[#B45309] font-semibold' : r.netReturnPct >= 0 ? 'px-3 py-2 text-[#15803D] font-semibold' : 'px-3 py-2 text-[#B91C1C] font-semibold'}>{r.netReturnPct}%</td>
                    <td className="px-3 py-2">{r.profitFactor ?? 'N/A'}</td>
                    <td className="px-3 py-2">{r.sortinoApprox ?? 'N/A'}</td>
                    <td className="px-3 py-2">{r.maxDrawdownPct}%</td>
                    <td className="px-3 py-2">{r.monteCarlo ? `${r.monteCarlo.p05ReturnPct}% / ${r.monteCarlo.p95ReturnPct}%` : 'N/A'}</td>
                    <td className={`px-3 py-2 font-sans font-semibold ${r.tradesCount === 0 ? 'text-[#B45309]' : ''}`}>{r.tradesCount === 0 ? 'NON PROVATO (0 trade)' : r.verdict}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Saved Study Log */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
          <h3 className="text-base font-semibold text-[#0F172A]">Studi salvati in database ({studies.length})</h3>
          <span className="text-xs text-[#64748B]">Ogni studio include ipotesi, link verificabile e test</span>
        </div>
        {studies.length === 0 ? (
          <div className="p-6 text-sm text-[#64748B]">
            Contatore reale: <strong>0 studi</strong>. Premi <strong>Studia ora</strong> per far ricercare una fonte reale e testare un’ipotesi fuori campione.
          </div>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {studies.map((s) => (
              <div key={s.id} className="p-4 space-y-1.5 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="font-semibold text-[#0F172A]">
                    {s.title}
                    {s.isNovelStrategy ? ' · Nuova combinazione' : ''}
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#1E3A5F]">{s.outcome}</span>
                </div>
                <div className="text-xs text-[#64748B] font-mono">
                  {s.timestamp.slice(0, 16).replace('T', ' ')} UTC · {s.agentName} · {s.authorOrSource} · {s.urlVerifiedType === 'web_grounded' ? 'Link web verificato' : 'Catalogo pubblico'}
                </div>
                <p className="text-[#334155]"><strong>Concetto:</strong> {s.conceptLearned}</p>
                <p className="text-[#475569]"><strong>Ipotesi:</strong> {s.hypothesis}</p>
                {s.backtestSummary && (
                  <p className="text-xs font-mono text-[#0F172A] tabular-nums">
                    Backtest OOS ({s.backtestSummary.symbol} {s.backtestSummary.timeframe}, {s.backtestSummary.candlesCount} candele, fonte {s.backtestSummary.source}): {s.backtestSummary.tradesCount} trade · Net {s.backtestSummary.netReturnPct}% · DD {s.backtestSummary.maxDrawdownPct}% · PF {s.backtestSummary.profitFactor ?? 'N/A'} · Verdetto: {s.backtestSummary.verdict}
                  </p>
                )}
                {s.collaborators.length > 0 && (
                  <p className="text-xs text-[#64748B]">Collaborazione: {s.collaborators.join(', ')}</p>
                )}
                {s.url && (
                  <a href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A5F] underline">
                    Apri fonte verificabile
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Real Books & Public Sources Catalog */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-[#0F172A]">Catalogo Libri e Fonti Pubbliche Reali ({library.length})</h3>
          <div className="flex flex-wrap gap-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                  selectedCategory === cat ? 'bg-[#1E3A5F] text-white' : 'text-[#475569] hover:bg-[#F1F5F9]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
        <div className="divide-y divide-[#F1F5F9]">
          {filteredBooks.map((book) => {
            const learners = agents.filter((a) => a.booksCompletedIds.includes(book.id));
            return (
              <div key={book.id} className="p-4 flex flex-wrap items-start justify-between gap-4 hover:bg-[#F8FAFC]">
                <div className="space-y-1 flex-1 min-w-[240px]">
                  <div className="text-sm font-semibold text-[#0F172A]">{book.title}</div>
                  <div className="text-xs text-[#64748B]">
                    {book.author} · {book.category} · {book.difficulty} · {book.sourceType}
                  </div>
                  <p className="text-xs text-[#334155]">{book.keyConcept}</p>
                  <p className="text-xs text-[#64748B]">{book.verificationNote}</p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <a href={book.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A5F] underline">
                      Apri scheda / fonte
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <span className="text-xs text-[#64748B] font-mono tabular-nums">
                      Studiato da {learners.length} agenti
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onStartStudy(selectedAgentId, book.id)}
                  className="px-3 py-2 text-xs font-semibold rounded-md border border-[#CBD5E1] text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-50 whitespace-nowrap"
                >
                  Assegna studio
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
