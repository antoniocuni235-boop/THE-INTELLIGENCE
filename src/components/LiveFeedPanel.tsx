import React, { useEffect, useRef, useState } from 'react';
import { Activity, ChevronDown, ChevronUp, Radio } from 'lucide-react';
import { dataAgeLabel, formatSignedPct, formatTickPrice } from '../shared/format';

/**
 * Pannello Live Feed richiudibile (chiuso di default: non intasa l'ufficio).
 * L'EventSource verso GET /api/live-feed (SSE, tick 1s) si apre solo quando il
 * pannello è aperto e si chiude alla chiusura/smontaggio del componente.
 */

interface LivePrice {
  symbol: string;
  displayName: string;
  assetClass: string;
  price: number | null;
  change24hPct: number | null;
  status: string;
  source: string;
  timestamp: string;
  candlesCount: number;
}

interface LiveAgent {
  id: string;
  codeNumber: string | null;
  name: string;
  role: string;
  department: string;
  status: string;
  currentZone: string;
  currentTask: string;
  motivation: string | null;
  lastDecision: string | null;
  updatedAt: string;
}

interface LiveDecision {
  id: string;
  timestamp: string;
  symbol: string;
  direction: string;
  action: string;
  reason: string;
  proposedBy: string;
  paperTradeId: string | null;
}

interface LiveDialogue {
  id: string;
  timestamp: string;
  fromAgentName: string;
  toAgentName: string;
  topic: string;
  symbol: string | null;
  message: string;
  reply: string;
}

interface LiveFeedTick {
  type: 'tick';
  serverTime: string;
  timestampUtc: string;
  prices: LivePrice[];
  agents: LiveAgent[];
  recentDecisions: LiveDecision[];
  recentVetoes: LiveDecision[];
  vetoesCount: number;
  lounge: {
    unlocked: boolean;
    stateLabel: string;
    reason: string;
    dailyPnlEur: number;
    netClosedPnlEur: number;
    closedTradesCount: number;
    riskViolationsCount: number;
    agentsInLounge: Array<{ id: string; name: string; role: string }>;
  };
  recentDialogues: LiveDialogue[];
  killSwitchActive: boolean;
  paused: boolean;
  lastScanAt: string | null;
  lastScanStatus: string;
}

const ZONE_LABELS: Record<string, string> = {
  scrivanie: 'Scrivanie',
  biblioteca: 'Biblioteca',
  riunioni: 'Riunioni',
  mercati: 'Mercati',
  profit_lounge: 'Profit Lounge',
};

function utcHms(iso: string): string {
  return iso.length >= 19 ? iso.slice(11, 19) : iso;
}

export function LiveFeedPanel() {
  const [open, setOpen] = useState(false);
  const [tick, setTick] = useState<LiveFeedTick | null>(null);
  const [connected, setConnected] = useState(false);
  const [lastHeartbeatUtc, setLastHeartbeatUtc] = useState<string | null>(null);
  const [reconnectNonce, setReconnectNonce] = useState(0);
  const sourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    const source = new EventSource('/api/live-feed');
    sourceRef.current = source;

    const onTick = (event: MessageEvent<string>) => {
      try {
        setTick(JSON.parse(event.data) as LiveFeedTick);
        setConnected(true);
      } catch {
        // Tick malformato ignorato: il prossimo arriva tra 1s.
      }
    };
    const onHeartbeat = (event: MessageEvent<string>) => {
      try {
        const data = JSON.parse(event.data) as { serverTime?: string };
        if (data.serverTime) setLastHeartbeatUtc(utcHms(data.serverTime));
        setConnected(true);
      } catch {
        // Heartbeat malformato ignorato.
      }
    };
    let reconnectTimer: number | undefined;
    const onError = () => {
      // EventSource ritenta da solo (retry: 3000 dal server); segnaliamo solo lo stato.
      setConnected(false);
      if (source.readyState === EventSource.CLOSED) {
        // Connessione chiusa definitivamente: ricrea la sorgente dopo 3s, senza martellare.
        reconnectTimer = window.setTimeout(() => setReconnectNonce((n) => n + 1), 3000);
      }
    };

    source.addEventListener('tick', onTick);
    source.addEventListener('heartbeat', onHeartbeat);
    source.addEventListener('error', onError);
    return () => {
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer);
      source.removeEventListener('tick', onTick);
      source.removeEventListener('heartbeat', onHeartbeat);
      source.removeEventListener('error', onError);
      source.close();
      if (sourceRef.current === source) sourceRef.current = null;
      setConnected(false);
    };
  }, [open, reconnectNonce]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={false}
        aria-label="Apri pannello live feed"
        className="fixed left-2 bottom-[118px] sm:left-3 md:bottom-[92px] z-40 inline-flex items-center gap-1.5 px-2 py-1 text-[10px] font-semibold rounded-md border border-[#26406B] bg-[#0B1424]/90 text-[#F8FAFC] shadow-lg hover:bg-[#14233C] whitespace-nowrap"
      >
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#4ADE80] opacity-60" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-[#4ADE80]" />
        </span>
        LIVE FEED
        <ChevronDown className="w-3.5 h-3.5" />
      </button>
    );
  }

  const groupedDecisions = (() => {
    const rows = tick?.recentDecisions ?? [];
    const groups = new Map<string, { decision: LiveDecision; count: number }>();
    const out: Array<{ decision: LiveDecision; count: number }> = [];
    for (const d of rows) {
      if (d.action !== 'VETO_BLOCCATO') { out.push({ decision: d, count: 1 }); continue; }
      const key = `${d.symbol}|${d.direction}|${d.reason.slice(0, 100).toLowerCase()}`;
      const existing = groups.get(key);
      if (existing) existing.count += 1;
      else { const row = { decision: d, count: 1 }; groups.set(key, row); out.push(row); }
    }
    return out;
  })();
  const btc = tick?.prices.find((p) => p.symbol === 'BTCUSD');
  const activeAgents = tick?.agents.filter((a) => a.status !== 'licenziato' && a.status !== 'spento') ?? [];

  return (
    <section
      aria-label="Pannello live feed"
      className="fixed left-2 bottom-[118px] sm:left-3 md:bottom-[92px] z-40 w-[min(92vw,384px)] max-h-[min(58dvh,calc(100dvh-220px))] flex flex-col rounded-lg border border-[#26406B] bg-[#0B1424]/95 text-[#F8FAFC] shadow-2xl overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#1E3356] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Radio className={`w-4 h-4 shrink-0 ${connected ? 'text-[#4ADE80]' : 'text-[#FBBF24]'}`} />
          <span className="text-xs font-bold tracking-wide whitespace-nowrap">LIVE FEED</span>
          <span className="font-mono text-[11px] text-[#CBD5E1] whitespace-nowrap">
            {tick ? `${tick.timestampUtc} UTC` : 'connessione…'}
          </span>
          <span
            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded whitespace-nowrap ${
              connected ? 'bg-[#0D2A1F] text-[#4ADE80]' : 'bg-[#3B2A12] text-[#FBBF24]'
            }`}
          >
            {connected ? 'SSE 1s' : 'RICONNESSIONE'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-expanded={true}
          aria-label="Chiudi pannello live feed"
          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded border border-[#26406B] bg-[#14233C] hover:bg-[#1E3356] whitespace-nowrap shrink-0"
        >
          Chiudi
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 space-y-3 text-xs">
        {!tick ? (
          <p className="text-[#94A3B8]">In attesa del primo tick dal server…</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-[#CBD5E1]">
              <span>
                BTC{' '}
                <strong className="text-white">{formatTickPrice(btc?.price ?? null, 'BTCUSD')}</strong>{' '}
                <span className={(btc?.change24hPct ?? 0) >= 0 ? 'text-[#4ADE80]' : 'text-[#F87171]'}>
                  {(btc?.change24hPct ?? 0) >= 0 ? '+' : ''}
                  {btc?.change24hPct ?? 'N/D'}%
                </span>{' '}
                · {btc?.candlesCount ?? 0} candele 1h reali
              </span>
              <span>{activeAgents.length}/{tick.agents.length} agenti attivi</span>
              <span>Scan: {tick.lastScanStatus}{tick.paused ? ' · PAUSA' : ''}</span>
              {tick.killSwitchActive && <span className="text-[#F87171] font-bold">KILL SWITCH</span>}
              {lastHeartbeatUtc && <span>Heartbeat {lastHeartbeatUtc} UTC</span>}
            </div>

            {/* Prezzi tick */}
            <div>
              <h3 className="flex items-center gap-1.5 font-semibold text-[#E2E8F0] mb-1.5">
                <Activity className="w-3.5 h-3.5 text-[#7DD3FC]" /> Prezzi live ({tick.prices.length})
              </h3>
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                {tick.prices.map((p) => (
                  <div key={p.symbol} className="rounded border border-[#1E3356] bg-[#101E35] px-2 py-1.5 font-mono text-[11px]">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                      <span className="font-semibold text-white">{p.symbol} · {p.displayName}</span>
                      <span className="whitespace-nowrap">
                        <span className={p.price === null ? 'text-[#64748B]' : 'text-white'}>{formatTickPrice(p.price, p.symbol)}</span>{' '}
                        <span className={(p.change24hPct ?? 0) >= 0 ? 'text-[#4ADE80]' : 'text-[#F87171]'}>{formatSignedPct(p.change24hPct)}</span>
                      </span>
                    </div>
                    <div className="mt-0.5 break-words text-[#94A3B8]">Fonte completa: {p.source} · {p.timestamp} · {dataAgeLabel(p.timestamp)} · stato {p.status} · candele {p.candlesCount}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Agenti: zona / task / motivazione */}
            <div>
              <h3 className="font-semibold text-[#E2E8F0] mb-1.5">Agenti ora ({tick.agents.length})</h3>
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                {tick.agents.map((a) => (
                  <div key={a.id} className="rounded border border-[#1E3356] bg-[#101E35] px-2 py-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                      <span className="font-semibold text-white">
                        {a.codeNumber ? `#${a.codeNumber} ` : ''}
                        {a.name}
                      </span>
                      <span className="font-mono text-[10px] text-[#7DD3FC]">
                        {ZONE_LABELS[a.currentZone] ?? a.currentZone} · {a.status}
                      </span>
                    </div>
                    <div className="text-[#CBD5E1] mt-0.5">{a.currentTask}</div>
                    {a.motivation && (
                      <div className="text-[#FDE68A] mt-0.5">Motivazione: {a.motivation}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Decisioni / veti recenti */}
            <div>
              <h3 className="font-semibold text-[#E2E8F0] mb-1.5">
                Decisioni recenti · veti totali {tick.vetoesCount}
              </h3>
              {tick.recentDecisions.length === 0 ? (
                <p className="text-[#94A3B8]">Nessuna decisione registrata finora.</p>
              ) : (
                <div className="space-y-1.5">
                  {groupedDecisions.map(({ decision: d, count }) => (
                    <div
                      key={d.id}
                      className={`rounded border px-2 py-1.5 ${
                        d.action === 'VETO_BLOCCATO'
                          ? 'border-[#7F1D1D] bg-[#2A1215]'
                          : 'border-[#1E3356] bg-[#101E35]'
                      }`}
                    >
                      <div className="flex flex-wrap justify-between gap-x-2 font-mono text-[10px]">
                        <span className={d.action === 'VETO_BLOCCATO' ? 'text-[#F87171] font-bold' : 'text-[#7DD3FC]'}>
                          {d.action}{count > 1 ? ` ×${count} raggruppati` : ''} · {d.symbol} {d.direction}
                          {d.paperTradeId ? ` · ${d.paperTradeId}` : ''}
                        </span>
                        <span className="text-[#94A3B8]">{utcHms(d.timestamp)} UTC</span>
                      </div>
                      <div className="text-[#E2E8F0] mt-0.5">{d.reason}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Profit Lounge */}
            <div className="rounded border border-[#1E3356] bg-[#101E35] px-2 py-1.5">
              <div className="flex flex-wrap justify-between gap-x-2">
                <span className="font-semibold text-white">The Profit Lounge</span>
                <span
                  className={`font-mono text-[10px] font-bold ${
                    tick.lounge.unlocked ? 'text-[#4ADE80]' : 'text-[#FBBF24]'
                  }`}
                >
                  {tick.lounge.stateLabel}
                </span>
              </div>
              <div className="text-[#CBD5E1] mt-0.5">{tick.lounge.reason}</div>
              <div className="font-mono text-[11px] text-[#94A3B8] mt-0.5">
                PnL chiuso {tick.lounge.netClosedPnlEur.toFixed(2)} € · oggi {tick.lounge.dailyPnlEur.toFixed(2)} € ·{' '}
                {tick.lounge.closedTradesCount} chiusi · violazioni {tick.lounge.riskViolationsCount}
                {tick.lounge.agentsInLounge.length > 0
                  ? ` · dentro: ${tick.lounge.agentsInLounge.map((a) => a.name).join(', ')}`
                  : ' · nessuno dentro'}
              </div>
            </div>

            {/* Ultimo dialogo tra agenti */}
            {tick.recentDialogues[0] && (
              <div>
                <h3 className="font-semibold text-[#E2E8F0] mb-1.5">Ultimo dialogo agenti</h3>
                <div className="rounded border border-[#1E3356] bg-[#101E35] px-2 py-1.5">
                  <div className="font-mono text-[10px] text-[#94A3B8]">
                    {tick.recentDialogues[0].fromAgentName} → {tick.recentDialogues[0].toAgentName}
                    {tick.recentDialogues[0].symbol ? ` · ${tick.recentDialogues[0].symbol}` : ''} ·{' '}
                    {utcHms(tick.recentDialogues[0].timestamp)} UTC
                  </div>
                  <div className="text-[#E2E8F0] mt-0.5">{tick.recentDialogues[0].message}</div>
                  <div className="text-[#CBD5E1] mt-0.5">{tick.recentDialogues[0].reply}</div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
