import React, { useCallback, useEffect, useState } from 'react';
import {
  MessageSquare,
  Pause,
  Play,
} from 'lucide-react';
import { BottomChatBar } from './components/BottomChatBar';
import { AgentOfficePanels } from './components/AgentOfficePanels';
const Office3DScene = React.lazy(() => import('./components/Office3DScene').then((m) => ({ default: m.Office3DScene })));
import { NpcDossierModal } from './components/NpcDossierModal';
import { LiveFeedPanel } from './components/LiveFeedPanel';
import { MarketsView } from './components/MarketsView';
import { LibraryView } from './components/LibraryView';
import { OperationsView } from './components/OperationsView';
import { Mt5AndRulesView } from './components/Mt5AndRulesView';
import { OwnerChatDrawer } from './components/OwnerChatDrawer';
import { TransparencyTable } from './components/TransparencyTable';
import { GrandAgentTable } from './components/GrandAgentTable';
import type { BacktestStrategyKey } from './shared/indicators';
import type { Agent, BacktestMetrics, OfficeConfig, OfficeStateResponse } from './shared/types';
import { apiFetch, subscribeOwnerApiToken } from './api';

type TabKey = 'ufficio' | 'tabella' | 'mercati' | 'biblioteca' | 'operazioni' | 'mt5';

const NAV_TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'ufficio', label: 'Ufficio' },
  { key: 'tabella', label: 'Tabella' },
  { key: 'mercati', label: 'Mercati' },
  { key: 'biblioteca', label: 'Biblioteca' },
  { key: 'operazioni', label: 'Operazioni' },
  { key: 'mt5', label: 'MT5 & Regole' },
];

export default function App() {
  const [state, setState] = useState<OfficeStateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('ufficio');
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [focusedAgentId, setFocusedAgentId] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [bottomChatOpen, setBottomChatOpen] = useState(false);
  const [bottomChatTarget, setBottomChatTarget] = useState<string>('ALL');
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  useEffect(() => subscribeOwnerApiToken(setAdminUnlocked), []);

  const showNotice = useCallback((kind: 'ok' | 'err', text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 6000);
  }, []);

  const fetchState = useCallback(async () => {
    try {
      const res = await apiFetch('/api/state');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as OfficeStateResponse;
      setState(data);
    } catch (err) {
      showNotice('err', `Errore connessione server: ${err instanceof Error ? err.message : 'rete non disponibile'}`);
    } finally {
      setLoading(false);
    }
  }, [showNotice]);

  useEffect(() => {
    void fetchState();
    const id = window.setInterval(() => {
      void fetchState();
    }, 4000);
    return () => window.clearInterval(id);
  }, [fetchState]);

  const handleScanNow = async () => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/scan', { method: 'POST' });
      const data = await res.json();
      if (data.state) setState(data.state);
      showNotice(res.ok ? 'ok' : 'err', data.message || 'Scan completato.');
    } catch {
      showNotice('err', 'Errore durante lo scan mercati.');
    } finally {
      setBusy(false);
    }
  };

  const handleStartStudy = async (agentId?: string, bookId?: string) => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/study', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId, bookId }),
      });
      const data = await res.json();
      if (data.state) setState(data.state);
      if (res.ok) {
        showNotice('ok', `Studio salvato: "${data.study.title}" (${data.study.outcome}).`);
      } else {
        showNotice('err', data.message || 'Studio AI non disponibile.');
      }
    } catch {
      showNotice('err', 'Errore durante lo studio.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunBacktest = async (
    symbol: string,
    timeframe: '15m' | '1h' | '4h' | '1d',
    strategyKey: BacktestStrategyKey,
  ): Promise<BacktestMetrics | null> => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/backtest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol, timeframe, strategyKey }),
      });
      const data = await res.json();
      if (data.state) setState(data.state);
      if (res.ok) {
        showNotice('ok', `Backtest OOS completato su ${symbol} (${data.result.verdict}).`);
        return data.result as BacktestMetrics;
      }
      showNotice('err', data.message || 'Backtest non riuscito.');
      return null;
    } catch {
      showNotice('err', 'Errore di rete durante backtest.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePause = async () => {
    if (!state) return;
    setBusy(true);
    try {
      const nextPaused = !state.config.autoScanPaused;
      const res = await apiFetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autoScanPaused: nextPaused }),
      });
      const data = await res.json();
      if (data.state) setState(data.state);
      showNotice(
        res.ok ? 'ok' : 'err',
        res.ok
          ? nextPaused
            ? 'Scan automatico messo in pausa.'
            : 'Scan automatico ripreso.'
          : data.message || 'Errore aggiornamento scan automatico.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveConfig = async (patch: Partial<OfficeConfig>) => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (data.state) setState(data.state);
      showNotice(res.ok ? 'ok' : 'err', res.ok ? 'Regole rischio salvate nel database.' : data.message || 'Errore salvataggio.');
    } finally {
      setBusy(false);
    }
  };

  const handleAgentAction = async (
    agentId: string,
    action: 'fire' | 'rehire' | 'power_off' | 'power_on',
  ) => {
    setBusy(true);
    try {
      const res = await apiFetch(`/api/agents/${encodeURIComponent(agentId)}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (data.state) setState(data.state);
      showNotice(res.ok ? 'ok' : 'err', res.ok ? `Azione "${action}" registrata nel database.` : data.message || 'Errore azione.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendChat = async (targetAgentId: string | 'ALL', message: string) => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetAgentId, message }),
      });
      const data = await res.json();
      if (data.state) setState(data.state);
      if (!res.ok) showNotice('err', data.message || 'Risposta AI non disponibile.');
    } catch {
      showNotice('err', 'Errore invio comando.');
    } finally {
      setBusy(false);
    }
  };

  const handleClosePaperTrade = async (ticketId: string) => {
    setBusy(true);
    try {
      const res = await apiFetch(`/api/paper-trades/${encodeURIComponent(ticketId)}/close`, { method: 'POST' });
      const data = await res.json();
      if (data.state) setState(data.state);
      showNotice(res.ok ? 'ok' : 'err', res.ok ? `${ticketId} chiuso.` : data.message || 'Errore chiusura.');
    } finally {
      setBusy(false);
    }
  };

  const handleTestMt5 = async () => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/mt5/test', { method: 'POST' });
      const data = await res.json();
      if (data.state) setState(data.state);
      showNotice(data.mt5?.connected ? 'ok' : 'err', data.mt5?.message || data.message || 'Test MT5 eseguito.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestRisk = async (riskPct: number) => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/risk/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ riskPct }),
      });
      const data = await res.json();
      if (data.state) setState(data.state);
      showNotice(res.ok ? 'ok' : 'err', res.ok ? `Richiesta rischio PAPER ${riskPct}% in attesa di conferma.` : data.message || 'Errore richiesta rischio.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRisk = async () => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/risk/confirm', { method: 'POST' });
      const data = await res.json();
      if (data.state) setState(data.state);
      showNotice(res.ok ? 'ok' : 'err', data.message || 'Rischio confermato.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelRisk = async () => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/risk/cancel', { method: 'POST' });
      const data = await res.json();
      if (data.state) setState(data.state);
      showNotice(res.ok ? 'ok' : 'err', res.ok ? 'Richiesta modifica rischio annullata.' : data.message || 'Errore annullamento richiesta rischio.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleKillSwitch = async () => {
    if (!state) return;
    setBusy(true);
    try {
      const next = !state.killSwitchActive;
      const res = await apiFetch('/api/kill-switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: next }),
      });
      const data = await res.json();
      if (data.state) setState(data.state);
      showNotice(!res.ok || next ? 'err' : 'ok', data.message || 'Stato Kill Switch aggiornato.');
    } finally {
      setBusy(false);
    }
  };

  const handleCompareStrategies = async (
    symbol: string,
    timeframe: '15m' | '1h' | '4h' | '1d',
  ): Promise<BacktestMetrics[]> => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/strategy-lab/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol, timeframe }),
      });
      const data = await res.json();
      if (data.state) setState(data.state);
      if (res.ok && Array.isArray(data.results)) {
        showNotice('ok', `Strategy Lab: confrontate ${data.results.length} strategie su ${symbol}.`);
        return data.results as BacktestMetrics[];
      }
      showNotice('err', data.message || 'Confronto strategie non disponibile.');
      return [];
    } finally {
      setBusy(false);
    }
  };

  // Click agente dai pannelli ufficio: focus camera 3D + destinatario chat sotto.
  const handlePanelAgentClick = useCallback((agentId: string) => {
    setFocusedAgentId(agentId);
    setBottomChatTarget(agentId);
  }, []);

  const selectedAgent: Agent | null =
    state && selectedAgentId ? state.agents.find((a) => a.id === selectedAgentId) ?? null : null;

  const isOfficeFullScreen = activeTab === 'ufficio';

  return (
    <div
      className={
        isOfficeFullScreen
          ? 'h-dvh bg-[#0B1424] text-white flex flex-col overflow-hidden'
          : 'min-h-screen bg-[#F4F5F7] text-[#0F172A] flex flex-col'
      }
    >
      {/* Top Bar: slim dark navy on Ufficio full-screen, light bar on sub-views */}
      <header
        className={`sticky top-0 z-30 shrink-0 border-b ${
          isOfficeFullScreen
            ? 'bg-[#0B1424] border-[#1E3356] text-white'
            : 'bg-white border-[#E2E8F0] text-[#0F172A]'
        }`}
      >
        <div
          className={`max-w-[1600px] mx-auto px-3 sm:px-5 flex items-center justify-between gap-3 sm:gap-6 ${
            isOfficeFullScreen ? 'h-9 sm:h-11' : 'h-14'
          }`}
        >
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('ufficio');
            }}
            className={`text-[13px] sm:text-base font-bold tracking-tight whitespace-nowrap shrink-0 ${
              isOfficeFullScreen ? 'text-[#F8FAFC]' : 'text-[#0F172A]'
            }`}
          >
            The Intelligence City
          </a>

          <nav
            aria-label="Navigazione principale"
            className={`hidden md:flex items-center gap-5 text-xs sm:text-sm font-medium ${
              isOfficeFullScreen ? 'text-[#94A3B8]' : 'text-[#475569]'
            }`}
          >
            {NAV_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === t.key
                    ? isOfficeFullScreen
                      ? 'border-[#D4AF37] text-white font-semibold'
                      : 'border-[#1E3A5F] text-[#0F172A] font-semibold'
                    : isOfficeFullScreen
                      ? 'border-transparent hover:text-white'
                      : 'border-transparent hover:text-[#0F172A]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>

          {isOfficeFullScreen ? (
            <div className="flex items-center gap-2.5 text-xs shrink-0">
              {state && (
                <span className="hidden sm:inline font-mono text-[11px] text-[#CBD5E1] whitespace-nowrap">
                  {state.counters.activeAgents}/{state.counters.totalAgents} Agenti · MT5:{' '}
                  <strong className={state.mt5.connected ? 'text-[#4ADE80]' : 'text-[#FBBF24]'}>
                    {state.mt5.statusLabel}
                  </strong>
                </span>
              )}
              {adminUnlocked && <button
                type="button"
                disabled={busy || !state}
                onClick={handleTogglePause}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] sm:px-2.5 sm:py-1 sm:text-xs font-semibold rounded border border-[#26406B] bg-[#14233C] text-[#F8FAFC] hover:bg-[#1E3356] disabled:opacity-50 whitespace-nowrap"
              >
                {state?.config.autoScanPaused ? (
                  <Play className="w-3.5 h-3.5 text-[#4ADE80]" />
                ) : (
                  <Pause className="w-3.5 h-3.5 text-[#D4AF37]" />
                )}
                {state?.config.autoScanPaused ? 'Riprendi' : 'Pausa'}
              </button>}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setChatOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-md bg-[#1E3A5F] text-white hover:bg-[#162C49] whitespace-nowrap shrink-0"
            >
              <MessageSquare className="w-4 h-4" />
              Chat comando
            </button>
          )}
        </div>

        {/* Compact mobile tab strip (< md) */}
        <div
          className={`md:hidden border-t flex items-center justify-between px-1.5 ${
            isOfficeFullScreen ? 'border-[#1E3356] bg-[#0B1424]' : 'border-[#F1F5F9] bg-white'
          }`}
        >
          {NAV_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`px-1 py-1.5 text-[10.5px] font-semibold border-b-2 whitespace-nowrap shrink-0 ${
                activeTab === t.key
                  ? isOfficeFullScreen
                    ? 'border-[#D4AF37] text-white'
                    : 'border-[#1E3A5F] text-[#0F172A]'
                  : isOfficeFullScreen
                    ? 'border-transparent text-[#94A3B8]'
                    : 'border-transparent text-[#64748B]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      {isOfficeFullScreen ? (
        <>
          <main id="top" className="flex-1 min-h-0 relative bg-[#0B1424]">
            {notice && (
              <div
                role="status"
                className={`absolute top-3 right-3 z-40 max-w-md px-3.5 py-2 rounded-md border text-xs sm:text-sm font-medium shadow-lg ${
                  notice.kind === 'ok'
                    ? 'bg-[#0D2A1F] border-[#15803D] text-[#BBF7D0]'
                    : 'bg-[#3B1219] border-[#B91C1C] text-[#FECACA]'
                }`}
              >
                {notice.text}
              </div>
            )}

            {loading || !state ? (
              <div className="w-full h-full flex items-center justify-center text-sm text-[#CBD5E1]">
                Caricamento quartier generale 3D · 30 AI TRADING AGENTS...
              </div>
            ) : (
              <React.Suspense fallback={<div className="p-6 text-sm">Caricamento ufficio 3D…</div>}><Office3DScene
                fullHeight
                agents={state.agents}
                markets={state.markets}
                paperTrades={state.paperTrades}
                studies={state.studies}
                workTasks={state.workTasks}
                agentDialogues={state.agentDialogues}
                news={state.news}
                activeMeetingSummary={state.activeMeetingSummary}
                mt5StatusLabel={state.mt5.statusLabel}
                mt5Connected={state.mt5.connected}
                mt5AccountMode={state.mt5.accountMode}
                activeStrategyLabel={state.autonomousMode.activeStrategyLabel}
                paused={state.config.autoScanPaused}
                profitLounge={state.profitLounge}
                killSwitchActive={state.killSwitchActive}
                focusedAgentId={focusedAgentId}
                onClearFocusAgent={() => setFocusedAgentId(null)}
                onSelectAgent={(ag) => setSelectedAgentId(ag.id)}
              /></React.Suspense>
            )}

            {/* Overlay pannelli ufficio: sinistro progetti/prove/task, destro
                comunicazioni/operazioni/PnL. Desktop visibili, mobile a toggle.
                La chat sotto (BottomChatBar) resta invariata. */}
            {state && (
              <AgentOfficePanels
                state={state}
                focusedAgentId={focusedAgentId}
                chatTargetId={bottomChatTarget}
                onAgentClick={handlePanelAgentClick}
              />
            )}
          </main>

          {state && (
            <BottomChatBar
              agents={state.agents}
              messages={state.messages}
              agentDialogues={state.agentDialogues}
              profitLounge={state.profitLounge}
              pendingRiskConfirmation={state.pendingRiskConfirmation}
              onConfirmRisk={handleConfirmRisk}
              onCancelRisk={handleCancelRisk}
              onSend={handleSendChat}
              busy={busy}
              expanded={bottomChatOpen}
              onToggleExpanded={() => setBottomChatOpen((v) => !v)}
              targetAgentId={bottomChatTarget}
              onChangeTarget={setBottomChatTarget}
              adminUnlocked={adminUnlocked}
            />
          )}
        </>
      ) : (
        <>
          <main id="top" className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-5 py-3 sm:py-4 space-y-4">
            {notice && (
              <div
                role="status"
                className={`px-4 py-2.5 rounded-md border text-sm font-medium ${
                  notice.kind === 'ok'
                    ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                    : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                }`}
              >
                {notice.text}
              </div>
            )}

            {loading || !state ? (
              <div className="bg-white border border-[#E2E8F0] rounded-lg p-10 text-center text-sm text-[#64748B]">
                Caricamento database persistente · 30 AI TRADING AGENTS...
              </div>
            ) : (
              <>
                <section aria-label="Stato autonomo e contatori live" className="bg-white border border-[#E2E8F0] rounded-lg px-4 py-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
                    <span>
                      Lavoro autonomo 24/7 (scan ogni 5 min, studio e riunioni automatici). Strategia attiva: <strong className="text-[#0F172A]">{state.autonomousMode.activeStrategyLabel}</strong> · Cambi: {state.autonomousMode.strategySwitchesCount}
                    </span>
                    <div className="flex items-center gap-3 font-mono">
                      <span>
                        Rischio max: {state.config.maxRiskPerTradePct}% (stop obbl.) · Soldi reali bloccati
                      </span>
                      {adminUnlocked && <button
                        type="button"
                        disabled={busy}
                        onClick={handleTogglePause}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-sans font-semibold rounded border border-[#CBD5E1] text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-50 whitespace-nowrap"
                      >
                        {state.config.autoScanPaused ? <Play className="w-3.5 h-3.5 text-[#15803D]" /> : <Pause className="w-3.5 h-3.5 text-[#B45309]" />}
                        {state.config.autoScanPaused ? 'Riprendi' : 'Pausa'}
                      </button>}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-[#F1F5F9] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-sm">
                    <div>
                      <div className="text-xs text-[#64748B]">Agenti attivi</div>
                      <div className="font-mono text-lg font-semibold text-[#0F172A] tabular-nums" data-testid="counter-agents">
                        {state.counters.activeAgents}/{state.counters.totalAgents}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#64748B]">Mercati aperti</div>
                      <div className="font-mono text-lg font-semibold text-[#0F172A] tabular-nums">
                        {state.counters.marketOpenCount}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#64748B]">Studi salvati</div>
                      <div className="font-mono text-lg font-semibold text-[#0F172A] tabular-nums" data-testid="counter-studies">
                        {state.counters.studiesCount}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#64748B]">Decisioni / Veti</div>
                      <div className="font-mono text-lg font-semibold text-[#0F172A] tabular-nums">
                        {state.counters.decisionsCount} / {state.counters.vetoesCount}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#64748B]">Trade PAPER</div>
                      <div className="font-mono text-lg font-semibold text-[#0F172A] tabular-nums">
                        {state.counters.paperTradesOpen} ap. · {state.counters.paperTradesClosed} ch.
                      </div>
                    </div>
                    <div className="col-span-2 lg:col-span-1">
                      <div className="text-xs text-[#64748B]">PnL PAPER totale netto</div>
                      <div className={`font-mono text-lg font-semibold tabular-nums ${state.performance.totalNetPnlEur >= 0 ? 'text-[#0F172A]' : 'text-[#B91C1C]'}`}>
                        {state.performance.totalNetPnlEur.toFixed(2)} €
                      </div>
                      <div className="text-[11px] leading-relaxed text-[#64748B]">
                        Realizzato lordo {state.performance.realizedGrossPnlEur.toFixed(2)} € + non realizzato lordo {state.performance.unrealizedGrossPnlEur.toFixed(2)} € − costi {state.performance.totalCostsEur.toFixed(2)} €
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#64748B]">Esito metodo</div>
                      <div className="font-mono text-sm font-semibold text-[#B45309] pt-1">
                        {state.performance.verdict}
                      </div>
                    </div>
                  </div>
                </section>

                {activeTab === 'tabella' && (
                  <GrandAgentTable state={state} onAgentClick={(id)=>{setFocusedAgentId(id);setBottomChatTarget(id);setActiveTab('ufficio');}} />
                )}
                {activeTab === 'mercati' && (
                  <MarketsView
                    markets={state.markets}
                    news={state.news}
                    lastScanAt={state.lastScanAt}
                    lastScanStatus={state.lastScanStatus}
                    onScanNow={handleScanNow}
                    busy={busy}
                  />
                )}

                {activeTab === 'biblioteca' && (
                  <LibraryView
                    library={state.library}
                    studies={state.studies}
                    agents={state.agents}
                    markets={state.markets}
                    onStartStudy={handleStartStudy}
                    onRunBacktest={handleRunBacktest}
                    onCompareStrategies={handleCompareStrategies}
                    busy={busy}
                  />
                )}

                {activeTab === 'operazioni' && (
                  <OperationsView
                    mt5={state.mt5}
                    paperTrades={state.paperTrades}
                    decisions={state.decisions}
                    performance={state.performance}
                    agents={state.agents}
                    paperCapitalEur={state.config.paperCapitalEur}
                    strategyStats={state.strategyStats}
                    tradeReviews={state.tradeReviews}
                    onClosePaperTrade={handleClosePaperTrade}
                    onRefreshMt5={handleTestMt5}
                    adminUnlocked={adminUnlocked}
                    busy={busy}
                  />
                )}

                {activeTab === 'mt5' && (
                  <div className="space-y-6">
                    <Mt5AndRulesView
                      mt5={state.mt5}
                      config={state.config}
                      ownerActions={state.ownerActions}
                      killSwitchActive={state.killSwitchActive}
                      pendingRiskConfirmation={state.pendingRiskConfirmation}
                      onTestMt5={handleTestMt5}
                      onSaveConfig={handleSaveConfig}
                      onRequestRisk={handleRequestRisk}
                      onConfirmRisk={handleConfirmRisk}
                      onCancelRisk={handleCancelRisk}
                      onToggleKillSwitch={handleToggleKillSwitch}
                      adminUnlocked={adminUnlocked}
                      busy={busy}
                    />
                    <TransparencyTable compact />
                  </div>
                )}
              </>
            )}
          </main>

          <footer className="border-t border-[#E2E8F0] bg-white mt-8">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 text-xs text-[#64748B] flex flex-wrap items-center justify-between gap-2">
              <span>
                The Intelligence City · {state?.counters.totalAgents ?? 30} AI TRADING AGENTS specializzati.
              </span>
              <span>
                Nessuna promessa di guadagno · Soldi reali sempre bloccati · MT5 Demo: {state?.mt5.statusLabel ?? 'NON COLLEGATO'}.
              </span>
            </div>
          </footer>
        </>
      )}

      {/* Live feed SSE richiudibile (chiuso di default, non intasa l'ufficio) */}
      <LiveFeedPanel />

      {/* Agent Full Dossier Modal */}
      {selectedAgent && state && (
        <NpcDossierModal
          agent={selectedAgent}
          logs={state.auditLogs}
          studies={state.studies}
          library={state.library}
          agentDialogues={state.agentDialogues}
          decisions={state.decisions}
          workTasks={state.workTasks}
          structuredMemories={state.structuredMemories}
          onClose={() => setSelectedAgentId(null)}
          onFocusCamera={(id) => {
            setActiveTab('ufficio');
            setFocusedAgentId(id);
          }}
          onAgentAction={handleAgentAction}
          adminUnlocked={adminUnlocked}
          onSendDirectCommand={async (agentId, msg) => {
            setBottomChatTarget(agentId);
            await handleSendChat(agentId, msg);
            setSelectedAgentId(null);
            if (isOfficeFullScreen) setBottomChatOpen(true);
            else setChatOpen(true);
          }}
          onStartStudy={async (agentId) => {
            await handleStartStudy(agentId);
          }}
          busy={busy}
        />
      )}

      {/* Chat Drawer (for non-office tabs) */}
      {state && !isOfficeFullScreen && (
        <OwnerChatDrawer
          open={chatOpen}
          onClose={() => setChatOpen(false)}
          agents={state.agents}
          messages={state.messages}
          onSend={handleSendChat}
          busy={busy}
        />
      )}
    </div>
  );
}
