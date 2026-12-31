import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, MessageSquare, Send, Users } from 'lucide-react';
import type {
  Agent,
  AgentDialogue,
  ChatMessage,
  PendingRiskConfirmation,
  ProfitLoungeStatus,
} from '../shared/types';

interface BottomChatBarProps {
  agents: Agent[];
  messages: ChatMessage[];
  agentDialogues: AgentDialogue[];
  profitLounge?: ProfitLoungeStatus;
  pendingRiskConfirmation?: PendingRiskConfirmation | null;
  onConfirmRisk?: () => Promise<void>;
  onCancelRisk?: () => Promise<void>;
  onSend: (targetAgentId: string | 'ALL', message: string) => Promise<void>;
  busy: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
  targetAgentId?: string;
  onChangeTarget?: (target: string) => void;
  adminUnlocked?: boolean;
}

export function BottomChatBar({
  agents,
  messages,
  agentDialogues,
  profitLounge,
  pendingRiskConfirmation,
  onConfirmRisk,
  onCancelRisk,
  onSend,
  busy,
  expanded,
  onToggleExpanded,
  targetAgentId,
  onChangeTarget,
  adminUnlocked = false,
}: BottomChatBarProps) {
  const [internalTarget, setInternalTarget] = useState<string>('ALL');
  const [drawerTab, setDrawerTab] = useState<'chat' | 'dialogues'>('chat');
  const target = targetAgentId ?? internalTarget;
  const setTarget = (next: string) => {
    setInternalTarget(next);
    onChangeTarget?.(next);
  };
  const [text, setText] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (expanded && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [expanded, messages.length, agentDialogues.length, drawerTab]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setText('');
    setDrawerTab('chat');
    if (!expanded) onToggleExpanded();
    await onSend(target, trimmed);
  };

  const recentMessages = messages.slice(-12);
  const recentDialogues = agentDialogues.slice(0, 10);

  return (
    <div className="relative z-30 bg-[#0B1424] border-t border-[#1E3356] text-white shrink-0">
      {/* Inline Pending Risk Confirmation Bar (PAPER simulation only) */}
      {pendingRiskConfirmation && adminUnlocked && (
        <div
          className={`px-3 sm:px-4 py-2 border-b text-xs flex flex-wrap items-center justify-between gap-2 ${
            pendingRiskConfirmation.severity === 'ESTREMO'
              ? 'bg-[#450A0A] border-[#DC2626] text-[#FEE2E2]'
              : pendingRiskConfirmation.severity === 'ALTO'
                ? 'bg-[#451A03] border-[#D97706] text-[#FEF3C7]'
                : 'bg-[#172554] border-[#3B82F6] text-[#DBEAFE]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="leading-snug">
              <strong>Rischio PAPER {pendingRiskConfirmation.requestedRiskPct}% ({pendingRiskConfirmation.severity}):</strong>{' '}
              {pendingRiskConfirmation.warningMessage}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={busy}
              onClick={onConfirmRisk}
              className="px-3 py-1 rounded bg-[#D4AF37] text-[#0B1424] font-semibold hover:bg-[#E3C152] whitespace-nowrap"
            >
              Conferma {pendingRiskConfirmation.requestedRiskPct}%
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onCancelRisk}
              className="px-2.5 py-1 rounded bg-[#0B1424] border border-[#475569] text-[#E2E8F0] hover:bg-[#1E293B] whitespace-nowrap"
            >
              Annulla
            </button>
          </div>
        </div>
      )}

      {/* Expandable grounded chat & peer collaborations drawer */}
      {expanded && (
        <div
          className="absolute bottom-full left-0 right-0 bg-[#0D182C] border-t border-[#26406B] shadow-2xl max-h-[34dvh] sm:max-h-[36dvh] flex flex-col"
          role="region"
          aria-label="Cronologia chat e collaborazioni agenti"
        >
          <div className="px-4 py-2 border-b border-[#1E3356] flex flex-wrap items-center justify-between gap-2 text-xs text-[#CBD5E1]">
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Vista pannello chat">
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'chat'}
                onClick={() => setDrawerTab('chat')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-semibold transition-colors whitespace-nowrap ${
                  drawerTab === 'chat'
                    ? 'bg-[#D4AF37] text-[#0B1424]'
                    : 'bg-[#162542] text-[#CBD5E1] hover:bg-[#1E3356]'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Chat ({messages.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'dialogues'}
                onClick={() => setDrawerTab('dialogues')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-semibold transition-colors whitespace-nowrap ${
                  drawerTab === 'dialogues'
                    ? 'bg-[#D4AF37] text-[#0B1424]'
                    : 'bg-[#162542] text-[#CBD5E1] hover:bg-[#1E3356]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Collaborazioni agenti ({agentDialogues.length})
              </button>
            </div>
            <div className="flex items-center gap-3">
              {profitLounge && (
                <span className={`font-mono text-[11px] whitespace-nowrap ${profitLounge.unlocked ? 'text-[#4ADE80]' : 'text-[#FCA5A5]'}`}>
                  Lounge: {profitLounge.unlocked ? `SBLOCCATA (+${profitLounge.netClosedPnlEur.toFixed(2)} €)` : 'BLOCCATA'}
                </span>
              )}
              <button
                type="button"
                onClick={onToggleExpanded}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#162542] hover:bg-[#1E3356] text-[#E2E8F0] shrink-0"
              >
                <ChevronDown className="w-3.5 h-3.5" />
                Chiudi
              </button>
            </div>
          </div>

          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto px-3 sm:px-4 py-2.5 space-y-2 max-w-[1200px] w-full mx-auto"
          >
            {drawerTab === 'chat' ? (
              recentMessages.length === 0 ? (
                <p className="text-xs text-[#94A3B8] py-2">
                  Comandi rapidi: &quot;Analizzate Bitcoin&quot;, &quot;Confrontate tutte le strategie&quot;, &quot;Controllate gli errori degli ultimi 30 giorni&quot;, &quot;Mostratemi le cinque migliori opportunità&quot;, &quot;Preparate un rapporto completo&quot;, &quot;Fate una riunione tutti e {agents.length}&quot;.
                </p>
              ) : (
                recentMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`p-2.5 rounded-lg border text-xs sm:text-sm leading-relaxed ${
                      m.senderType === 'PROPRIETARIO'
                        ? 'bg-[#1E3A5F] border-[#3B6499] text-white ml-8'
                        : m.senderType === 'SISTEMA'
                          ? 'bg-[#3F161D] border-[#7F1D1D] text-[#FECACA] mr-6'
                          : 'bg-[#13223D] border-[#26406B] text-[#F1F5F9] mr-6'
                    }`}
                  >
                    <div className="text-[11px] font-mono text-[#93C5FD] mb-0.5">
                      {m.senderName} · {m.timestamp.slice(11, 19)} UTC
                    </div>
                    <div className="whitespace-pre-wrap">{m.text}</div>
                    {m.agentResponses && m.agentResponses.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-[#26406B]">
                        <div className="text-[11px] font-semibold text-[#F3D27A] mb-1.5">
                          Risposte di tutti i {m.agentResponses.length} agenti:
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                          {m.agentResponses.map((ar) => (
                            <div
                              key={ar.agentId}
                              className="px-2 py-1.5 rounded bg-[#0B1424]/80 border border-[#1E3356] text-[11px] leading-snug"
                            >
                              <div className="font-semibold text-[#E2E8F0] break-words">
                                {ar.agentName} <span className="text-[#94A3B8] font-normal">({ar.role})</span>
                              </div>
                              <div className="text-[#CBD5E1] mt-0.5">{ar.reply}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {m.sources && m.sources.length > 0 && (
                      <div className="mt-1.5 pt-1.5 border-t border-[#26406B] flex flex-wrap gap-3 text-[11px]">
                        {m.sources.map((s) => (
                          <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="text-[#FBBF24] underline">
                            {s.title}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )
            ) : recentDialogues.length === 0 ? (
              <p className="text-xs text-[#94A3B8] py-2">
                Nessuna collaborazione inter-agente salvata ancora.
              </p>
            ) : (
              recentDialogues.map((d) => (
                <div key={d.id} className="p-3 rounded-lg border bg-[#101D34] border-[#26406B] text-xs space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-[#F3D27A]">
                      {d.fromAgentName} ({d.fromRole}) → {d.toAgentName} ({d.toRole})
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-mono text-[#93C5FD]">
                      {d.symbol && <span>{d.symbol}</span>}
                      <span>{d.timestamp.slice(11, 19)} UTC</span>
                    </div>
                  </div>
                  <div className="text-[#94A3B8] text-[11px]">{d.topic}</div>
                  <div className="text-[#E2E8F0]"><span className="font-semibold text-[#60A5FA]">{d.fromAgentName}:</span> {d.message}</div>
                  <div className="text-[#CBD5E1]"><span className="font-semibold text-[#34D399]">{d.toAgentName}:</span> {d.reply}</div>
                  <div className="pt-1 border-t border-[#1E3356] text-[11px] font-mono text-[#FBBF24]">
                    Memoria salvata: {d.memorySaved}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Sleek single-row bottom command bar */}
      <form
        onSubmit={handleSubmit}
        className="max-w-[1440px] mx-auto grid grid-cols-[auto_minmax(0,1fr)_auto] gap-1.5 px-2 py-1.5 sm:flex sm:flex-nowrap sm:items-center sm:gap-2 sm:px-4 sm:py-2"
      >
        <button
          type="button"
          onClick={onToggleExpanded}
          aria-label={expanded ? 'Nascondi cronologia chat' : 'Mostra cronologia chat'}
          className="inline-flex h-8 items-center gap-1.5 px-2 rounded-md bg-[#14233C] border border-[#26406B] text-xs font-semibold text-[#E2E8F0] hover:bg-[#1C3154] whitespace-nowrap shrink-0 sm:h-auto sm:px-2.5 sm:py-2"
        >
          <MessageSquare className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>{messages.length}</span>
          {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>

        <label htmlFor="bottom-chat-target" className="sr-only">Destinatario comando</label>
        <select
          id="bottom-chat-target"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          className="col-span-2 h-8 min-w-0 px-2 text-xs bg-[#14233C] border border-[#26406B] rounded-md text-[#F8FAFC] sm:h-auto sm:max-w-[230px] sm:shrink-0 sm:px-2.5 sm:py-2 sm:text-sm"
        >
          <option value="ALL">Tutti i {agents.length} Agenti</option>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.codeNumber ? `${a.codeNumber} ` : ''}{a.name} ({a.role})
            </option>
          ))}
        </select>

        <label htmlFor="bottom-chat-input" className="sr-only">Scrivi comando agli agenti</label>
        <input
          id="bottom-chat-input"
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Scrivi comando agli agenti…"
          className="col-span-2 h-9 min-w-0 flex-1 px-2.5 text-sm bg-[#101C32] border border-[#26406B] rounded-md text-white placeholder-[#7C8DA6] focus:outline-none focus:ring-2 focus:ring-[#D4AF37] sm:h-auto sm:min-w-[160px] sm:px-3 sm:py-2"
        />

        <button
          type="submit"
          disabled={busy || !text.trim()}
          className="inline-flex h-9 items-center justify-center gap-1.5 px-3 text-xs font-semibold rounded-md bg-[#D4AF37] text-[#0B1424] hover:bg-[#E3C152] disabled:opacity-50 whitespace-nowrap shrink-0 sm:h-auto sm:px-4 sm:py-2 sm:text-sm"
        >
          <Send className="w-3.5 h-3.5" />
          {busy ? 'Invio...' : 'Invia'}
        </button>
      </form>
    </div>
  );
}
