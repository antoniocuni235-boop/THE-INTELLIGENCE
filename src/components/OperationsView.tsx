import React from 'react';
import { RefreshCw } from 'lucide-react';
import { formatTickPrice } from '../shared/format';
import type {
  Agent,
  DecisionRecord,
  Mt5BridgeStatus,
  PaperTrade,
  PerformanceStats,
  StrategyStatusRow,
  TradeReviewRecord,
  AgentWorkTask,
} from '../shared/types';

export interface GroupedWorkTask {
  task: AgentWorkTask;
  count: number;
  duplicates: AgentWorkTask[];
}

/** Raggruppa task identici (agente+kind+stato+input) in una riga ×N; rappresentante = primo (più recente in lista). */
export function groupWorkTasks(workTasks: AgentWorkTask[]): GroupedWorkTask[] {
  const groups = new Map<string, GroupedWorkTask>();
  const out: GroupedWorkTask[] = [];
  for (const t of workTasks) {
    const inputKey = (t.input || t.title || '').trim().replace(/\s+/g, ' ').toLowerCase();
    const key = `${t.agentId}|${t.kind}|${t.status}|${inputKey}`;
    const existing = groups.get(key);
    if (existing) {
      existing.count += 1;
      existing.duplicates.push(t);
    } else {
      const row: GroupedWorkTask = { task: t, count: 1, duplicates: [] };
      groups.set(key, row);
      out.push(row);
    }
  }
  return out;
}

interface OperationsViewProps {
  mt5: Mt5BridgeStatus;
  paperTrades: PaperTrade[];
  decisions: DecisionRecord[];
  performance: PerformanceStats;
  agents: Agent[];
  paperCapitalEur: number;
  strategyStats: StrategyStatusRow[];
  tradeReviews: TradeReviewRecord[];
  workTasks?: AgentWorkTask[];
  onClosePaperTrade: (ticketId: string) => Promise<void>;
  onRefreshMt5: () => Promise<void>;
  adminUnlocked?: boolean;
  busy: boolean;
}

export function OperationsView({
  mt5,
  paperTrades,
  decisions,
  performance,
  agents,
  paperCapitalEur,
  strategyStats,
  tradeReviews,
  workTasks = [],
  onClosePaperTrade,
  onRefreshMt5,
  adminUnlocked = false,
  busy,
}: OperationsViewProps) {
  const rankedAgents = agents
    .filter((a) => a.measuredTrades > 0 && a.score !== null)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  const groupedWorkTasks = groupWorkTasks(workTasks);

  const groupedDecisions = (() => {
    const groups = new Map<string, { decision: DecisionRecord; count: number }>();
    const out: Array<{ decision: DecisionRecord; count: number }> = [];
    for (const d of decisions) {
      if (d.action !== 'VETO_BLOCCATO') { out.push({ decision: d, count: 1 }); continue; }
      const key = `${d.symbol}|${d.direction}|${d.reason.slice(0, 100).toLowerCase()}`;
      const existing = groups.get(key);
      if (existing) existing.count += 1;
      else { const row = { decision: d, count: 1 }; groups.set(key, row); out.push(row); }
    }
    return out;
  })();

  return (
    <div className="space-y-6">
      {/* Real Performance Strip */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold text-[#0F172A]">Performance Reale PAPER (con costi inclusi)</h2>
          <span
            className={`font-mono text-xs font-semibold ${
              performance.verdict === 'NON PROVATO'
                ? 'text-[#B45309]'
                : performance.verdict === 'NEGATIVO'
                  ? 'text-[#B91C1C]'
                  : 'text-[#15803D]'
            }`}
          >
            {performance.verdict}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-sm">
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md">
            <div className="text-xs text-[#64748B]">Capitale PAPER</div>
            <div className="font-mono font-semibold text-[#0F172A] tabular-nums">{paperCapitalEur.toLocaleString('it-IT')} €</div>
          </div>
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md">
            <div className="text-xs text-[#64748B]">Trade chiusi</div>
            <div className="font-mono font-semibold text-[#0F172A] tabular-nums">{performance.totalClosedTrades}</div>
          </div>
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md">
            <div className="text-xs text-[#64748B]">Win Rate</div>
            <div className="font-mono font-semibold text-[#0F172A] tabular-nums">
              {performance.winRatePct === null ? 'NON PROVATO' : `${performance.winRatePct}%`}
            </div>
          </div>
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md">
            <div className="text-xs text-[#64748B]">Profit Factor</div>
            <div className="font-mono font-semibold text-[#0F172A] tabular-nums">
              {performance.profitFactor === null ? 'NON PROVATO' : performance.profitFactor.toFixed(2)}
            </div>
          </div>
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md">
            <div className="text-xs text-[#64748B]">Max Drawdown</div>
            <div className="font-mono font-semibold text-[#0F172A] tabular-nums">{performance.maxDrawdownPct.toFixed(2)}%</div>
          </div>
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md">
            <div className="text-xs text-[#64748B]">PnL totale netto paper</div>
            <div className={`font-mono font-semibold tabular-nums ${performance.totalNetPnlEur >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
              {performance.totalNetPnlEur.toFixed(2)} €
            </div>
          </div>
        </div>
        <p className="text-xs text-[#64748B]">
          {performance.verdictNote} Realizzato lordo {performance.realizedGrossPnlEur.toFixed(2)} € + non realizzato lordo {performance.unrealizedGrossPnlEur.toFixed(2)} € − costi spread/slippage {performance.totalCostsEur.toFixed(2)} € = totale netto {performance.totalNetPnlEur.toFixed(2)} €.
        </p>
      </section>


      {/* Coda lavoro agenti visibile vera */}
      <section className="bg-[#07111f] text-slate-100 border border-amber-500/30 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10">
          <h3 className="text-base font-bold">Lavoro agenti vero · coda persistente ({workTasks.length})</h3>
          <p className="text-xs text-slate-300">
            In corso {workTasks.filter(t=>t.status==='IN_CORSO').length} · In coda {workTasks.filter(t=>t.status==='IN_CODA').length} · Completati {workTasks.filter(t=>t.status==='COMPLETATO').length} · Artefatti {workTasks.filter(t=>t.artifact).length} · Bloccati/falliti {workTasks.filter(t=>t.status==='BLOCCATO_APPROVAZIONE'||t.status==='FALLITO').length}{groupedWorkTasks.length!==workTasks.length?` · righe raggruppate ${groupedWorkTasks.length} (duplicati ×N)`:''}. Server Render continuo, stato salvato DB.
          </p>
        </div>
        <div className="max-h-[70dvh] overflow-auto divide-y divide-white/5">
          {groupedWorkTasks.slice(0,120).map(({task:t,count,duplicates})=>{const pct=t.progressPct??(t.status==='COMPLETATO'?100:t.status==='IN_CORSO'?50:5);return (
            <article key={t.id} className="p-4 space-y-2">
              <div className="flex flex-wrap justify-between gap-2">
                <strong>{t.agentName} · {t.kind}{count>1&&<span className="ml-2 rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-[11px] text-amber-300">×{count} raggruppati</span>}</strong><span className="font-mono text-[11px] text-slate-400">ID {t.id}</span>
                <span className="font-mono text-xs">{t.status} · {pct}%</span>
              </div>
              <div className="text-sm">{t.title}</div>
              <div className="h-2 rounded bg-white/10 overflow-hidden"><div className="h-full bg-amber-400" style={{width:`${pct}%`}}/></div>
              <div className="text-xs text-slate-300">{t.phase??t.status} · creato {t.createdAt.slice(0,16).replace('T',' ')} UTC{t.completedAt?` · finito ${t.completedAt.slice(0,16).replace('T',' ')} UTC`:''}</div>
              {(t.blockedReason||t.error)&&<p className="text-xs text-red-300">Bloccato/motivo: {t.blockedReason||t.error}</p>}
              {t.proof?.length>0&&<p className="text-xs text-emerald-300">Prove: {t.proof.join(' · ')}</p>}
              {(t.dependencies?.length??0)>0&&<p className="text-xs text-slate-400">Dipendenze/collaboratori: {(t.dependencies??[]).join(' · ')}</p>}
              {(t.log?.length??0)>0&&<details><summary className="cursor-pointer text-xs font-bold text-slate-300">Log task ({t.log?.length})</summary><pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-black/40 p-3 text-xs">{t.log?.map(l=>`${l.timestamp} ${l.event}: ${l.detail}`).join('\n')}</pre></details>}
              {count>1&&<details><summary className="cursor-pointer text-xs font-bold text-amber-300">Duplicati raggruppati ×{count}: altri {duplicates.length} task identici</summary><pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-black/40 p-3 text-xs">{duplicates.map(d=>`${d.id} · ${d.status} · ${d.progressPct??(d.status==='COMPLETATO'?100:0)}% · creato ${d.createdAt.slice(0,16).replace('T',' ')} UTC${d.completedAt?` · finito ${d.completedAt.slice(0,16).replace('T',' ')} UTC`:''}`).join('\n')}</pre></details>}
              {t.sources?.map(src=><div key={src.url}><a className="text-xs text-sky-300 underline" href={src.url} target="_blank" rel="noreferrer">{src.title}</a></div>)}
              {t.artifact&&<details><summary className="cursor-pointer text-xs font-bold text-amber-300">Artefatto {t.artifact.kind}: {t.artifact.title}</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-black/40 p-3 text-xs">{t.artifact.content}</pre>{t.artifact.url&&<a className="text-xs text-sky-300 underline" href={t.artifact.url} target="_blank" rel="noreferrer">Link artefatto/fonte</a>}</details>}
              {!t.artifact&&t.output&&<details><summary className="cursor-pointer text-xs font-bold">Output</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-black/40 p-3 text-xs">{t.output}</pre></details>}
            </article>)})}
          {workTasks.length===0&&<p className="p-4 text-sm">Nessun task salvato: scrivi comando in chat, niente Admin per lavoro interno.</p>}
        </div>
      </section>

      {/* Live MT5 Demo Positions (real terminal sync only when verified DEMO) */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">
              Operazioni MT5 Demo Live ({mt5.livePositions.length})
            </h3>
            <p className="text-xs text-[#64748B]">
              Stato bridge:{' '}
              <strong className={mt5.connected ? 'text-[#15803D]' : 'text-[#B91C1C]'}>{mt5.statusLabel}</strong>
              {mt5.accountSummary
                ? ` · ${mt5.accountSummary.server} · Saldo ${mt5.accountSummary.balance.toFixed(2)} ${mt5.accountSummary.currency} · Equity ${mt5.accountSummary.equity.toFixed(2)} ${mt5.accountSummary.currency}`
                : ' · Configura il bridge nella scheda "MT5 & Regole" per collegare il tuo terminale MT5 Demo.'}
            </p>
          </div>
          {adminUnlocked && <button
            type="button"
            disabled={busy}
            onClick={onRefreshMt5}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-[#CBD5E1] text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Test MT5 Admin
          </button>}
        </div>
        {!mt5.connected ? (
          <div className="p-4 text-sm text-[#64748B]">
            {mt5.message} Nessuna operazione MT5 inventata: finché il bridge non è verificato <strong>DEMO</strong>, gli agenti registrano solo ticket interni <strong>PAPER</strong> qui sotto.
          </div>
        ) : mt5.livePositions.length === 0 ? (
          <div className="p-4 text-sm text-[#64748B]">
            Bridge MT5 Demo collegato e verificato. Al momento ci sono <strong>0 posizioni aperte</strong> sul tuo terminale MT5 Demo.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                  <th className="py-2.5 px-4 whitespace-nowrap">Ticket MT5</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Simbolo</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Dir. / Lotti</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Prezzo Ap. / Att.</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">SL / TP</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Profitto MT5</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Commento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {mt5.livePositions.map((p) => (
                  <tr key={String(p.ticket)} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-4 font-mono text-xs font-semibold text-[#0F172A] whitespace-nowrap">
                      #{p.ticket}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-[#0F172A] whitespace-nowrap">{p.symbol}</td>
                    <td className="py-2.5 px-4 font-mono text-xs whitespace-nowrap">
                      <span className={p.direction === 'BUY' ? 'text-[#15803D] font-semibold' : 'text-[#B91C1C] font-semibold'}>
                        {p.direction}
                      </span>{' '}
                      · {p.volume}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      {formatTickPrice(p.openPrice, p.symbol)} → {formatTickPrice(p.currentPrice, p.symbol)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      SL {formatTickPrice(p.stopLoss, p.symbol)} · TP {formatTickPrice(p.takeProfit, p.symbol)}
                    </td>
                    <td className={`py-2.5 px-4 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${p.profit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                      {p.profit.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#64748B] whitespace-nowrap">{p.comment || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Paper Trades Table */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-[#0F172A]">Ticket Interni PAPER ({paperTrades.length})</h3>
          <span className="text-xs text-[#B45309] font-medium">Etichetta: PAPER (o MT5_DEMO se inviato al bridge verificato)</span>
        </div>
        {paperTrades.length === 0 ? (
          <div className="p-6 text-sm text-[#64748B]">
            Contatore reale: <strong>0 trade paper</strong>. Un ticket viene aperto solo quando uno scan reale trova un segnale multi-timeframe approvato da Chief + Risk Manager + Watchdog senza veti.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                  <th className="py-2.5 px-4 whitespace-nowrap">Ticket</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Simbolo</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Dir.</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Ingresso</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">SL / TP</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Rischio</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">PnL netto</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Esito / Azione</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {paperTrades.map((t) => (
                  <tr key={t.ticketId} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-4 font-mono text-xs whitespace-nowrap">
                      <div className="font-semibold text-[#0F172A]">{t.ticketId}</div>
                      <div className={t.label === 'MT5_DEMO' ? 'text-[#15803D] font-semibold' : 'text-[#B45309]'}>
                        {t.label === 'MT5_DEMO' && t.mt5Ticket ? `MT5 #${t.mt5Ticket}` : t.label}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-[#0F172A]">{t.symbol}</div>
                      <div className="text-xs text-[#64748B]">{t.source}</div>
                    </td>
                    <td className={`py-2.5 px-4 font-mono text-xs font-semibold whitespace-nowrap ${t.direction === 'LONG' ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                      {t.direction}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">{formatTickPrice(t.entryPrice, t.symbol)}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <div>SL {formatTickPrice(t.stopLoss, t.symbol)}</div>
                      <div className="text-[#64748B]">TP {formatTickPrice(t.takeProfit, t.symbol)}</div>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      {t.riskPct}% ({t.riskEur.toFixed(0)} €)
                    </td>
                    <td className={`py-2.5 px-4 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${t.pnlEur >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                      {t.pnlEur.toFixed(2)} €
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      {t.status === 'APERTO' && adminUnlocked ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onClosePaperTrade(t.ticketId)}
                          className="px-2.5 py-1 text-xs font-semibold rounded-md border border-[#CBD5E1] text-[#0F172A] hover:bg-[#F1F5F9]"
                        >
                          Chiudi
                        </button>
                      ) : (
                        <span className="font-mono text-xs text-[#475569]">{t.status === 'APERTO' ? 'APERTO · chiusura Admin' : t.outcome}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Best / Worst Real Measured Ranking */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-4">
        <h3 className="text-base font-semibold text-[#0F172A] mb-2">Classifica Agenti (Solo risultati veri misurati)</h3>
        {rankedAgents.length === 0 ? (
          <p className="text-sm text-[#64748B]">
            NON PROVATO — Nessun trade PAPER chiuso ancora. Migliori e peggiori vengono calcolati esclusivamente su risultati reali misurati nel database.
          </p>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {rankedAgents.map((a) => (
              <div key={a.id} className="py-2 flex items-center justify-between text-sm">
                <span><strong>{a.name}</strong> · {a.role}</span>
                <span className="font-mono text-xs tabular-nums">
                  {a.measuredTrades} trade · {a.measuredPnl.toFixed(2)} € ({a.score?.toFixed(2)} €/trade)
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Autonomous Strategy Rotation Table */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-[#0F172A]">Strategie &amp; Rotazione Automatica</h3>
          <span className="text-xs text-[#64748B]">Sospensione automatica dopo 2 perdite consecutive</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                <th className="py-2.5 px-4 whitespace-nowrap">Strategia</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Stato</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Trade</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Perdite consec.</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">PnL netto</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Backtest PF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {strategyStats.map((st) => (
                <tr key={st.key}>
                  <td className="py-2.5 px-4 font-semibold text-[#0F172A] whitespace-nowrap">{st.label}</td>
                  <td className="py-2.5 px-4 font-mono text-xs whitespace-nowrap">
                    <span className={
                      st.status === 'ATTIVA'
                        ? 'text-[#15803D] font-bold'
                        : st.status === 'SOSPESA_PER_PERDITE'
                          ? 'text-[#B91C1C] font-bold'
                          : 'text-[#64748B]'
                    }>
                      {st.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">{st.closedTrades}</td>
                  <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">{st.consecutiveLosses}</td>
                  <td className={`py-2.5 px-4 text-right font-mono text-xs font-semibold tabular-nums ${st.netPnlEur >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                    {st.netPnlEur.toFixed(2)} €
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                    {st.lastBacktestPf === null ? st.lastBacktestVerdict : st.lastBacktestPf.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Auto-Review Post-Mortem Log */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0]">
          <h3 className="text-base font-semibold text-[#0F172A]">Auto-Revisione Operazioni (Post-Mortem Automatico)</h3>
        </div>
        {tradeReviews.length === 0 ? (
          <div className="p-6 text-sm text-[#64748B]">
            Nessuna operazione PAPER chiusa ancora. Ogni volta che un ticket si chiude, gli agenti analizzano automaticamente cosa è successo, salvano la lezione in memoria e ruotano strategia in caso di perdite ripetute.
          </div>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {tradeReviews.map((rev) => (
              <div key={rev.id} className="p-4 space-y-1 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-semibold text-[#0F172A]">
                    {rev.ticketId} · {rev.symbol} {rev.direction}{' '}
                    <span className={rev.outcome === 'WIN' ? 'text-[#15803D]' : 'text-[#B91C1C]'}>
                      ({rev.outcome} {rev.pnlEur.toFixed(2)} €)
                    </span>
                  </span>
                  <span className="font-mono text-xs text-[#64748B]">{rev.timestamp.slice(0, 16).replace('T', ' ')} UTC</span>
                </div>
                <p className="text-[#334155] text-xs">{rev.diagnosis}</p>
                <p className="text-[#1E3A5F] text-xs font-medium">Lezione salvata: {rev.lesson}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Decisions & Vetoes Log */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0]">
          <h3 className="text-base font-semibold text-[#0F172A]">Decisioni e Veti (Chief + Risk Manager + Watchdog)</h3>
        </div>
        {decisions.length === 0 ? (
          <div className="p-6 text-sm text-[#64748B]">Nessuna decisione o riunione registrata ancora.</div>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {groupedDecisions.map(({ decision: d, count }) => (
              <div key={d.id} className="p-4 space-y-1.5 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-semibold text-[#0F172A]">{d.symbol} · {d.action}{count > 1 ? ` ×${count} raggruppati` : ''}</span>
                  <span className="font-mono text-xs text-[#64748B]">{d.timestamp.slice(0, 16).replace('T', ' ')} UTC</span>
                </div>
                <p className="text-[#334155] whitespace-pre-wrap">{d.reason}</p>
                {d.votes.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs">
                    {d.votes.map((v) => (
                      <div key={v.agentId} className="p-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded">
                        <div className={`font-semibold ${v.approved ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                          {v.role}: {v.approved ? 'APPROVATO' : 'VETO'}
                        </div>
                        <div className="text-[#475569] mt-0.5">{v.reason}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
