import React, { useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import type { Agent, ChatMessage } from '../shared/types';

interface OwnerChatDrawerProps {
  open: boolean;
  onClose: () => void;
  agents: Agent[];
  messages: ChatMessage[];
  onSend: (targetAgentId: string | 'ALL', message: string) => Promise<void>;
  busy: boolean;
}

const QUICK_COMMANDS = [
  'Stato dei mercati aperti, chiusi e DATA UNAVAILABLE.',
  'Riepilogo rischio attuale, daily stop e trade PAPER.',
  'Quali libri/fonti reali avete studiato e cosa serve testare?',
  'Qual è lo stato del bridge RoboForex MT5 Demo?',
];

export function OwnerChatDrawer({
  open,
  onClose,
  agents,
  messages,
  onSend,
  busy,
}: OwnerChatDrawerProps) {
  const [target, setTarget] = useState<string>('ALL');
  const [text, setText] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setText('');
    await onSend(target, trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/40 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Chat Grande Proprietario"
    >
      <div className="bg-white w-full max-w-2xl h-full flex flex-col border-l border-[#E2E8F0]">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <MessageSquare className="w-5 h-5 text-[#1E3A5F] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#0F172A] truncate">Chat Grande Proprietario</h2>
              <p className="text-xs text-[#64748B]">Risposte basate SOLO su dati, prezzi e log veri nel database</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi chat proprietario"
            className="p-2 rounded-md border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Target selector */}
        <div className="px-5 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center gap-2">
          <label htmlFor="chat-target-select" className="text-xs font-semibold text-[#475569]">
            Destinatario:
          </label>
          <select
            id="chat-target-select"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="px-3 py-1.5 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] max-w-full"
          >
            <option value="ALL">Tutti i {agents.length} NPC (risponde Chief)</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} — {a.role} {a.fired ? '(LICENZIATO)' : a.poweredOff ? '(SPENTO)' : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {messages.length === 0 ? (
            <div className="space-y-3 py-6">
              <p className="text-sm text-[#475569]">
                Nessun comando inviato finora. Scrivi una domanda o usa un comando rapido qui sotto:
              </p>
              <div className="flex flex-col gap-2">
                {QUICK_COMMANDS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setText(q)}
                    className="text-left px-3 py-2.5 text-sm rounded-md border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#1E3A5F]"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`p-3.5 rounded-lg border text-sm leading-relaxed ${
                  m.senderType === 'PROPRIETARIO'
                    ? 'bg-[#1E3A5F] text-white border-[#1E3A5F] ml-8'
                    : m.senderType === 'SISTEMA'
                      ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA] mr-4'
                      : 'bg-[#F8FAFC] text-[#0F172A] border-[#E2E8F0] mr-4'
                }`}
              >
                <div className={`text-xs mb-1 font-mono ${m.senderType === 'PROPRIETARIO' ? 'text-[#CBD5E1]' : 'text-[#64748B]'}`}>
                  {m.senderName} · {m.timestamp.slice(11, 19)} UTC
                  {m.targetAgentId !== 'ALL' && m.senderType === 'PROPRIETARIO' ? ` → ${m.targetAgentId}` : ''}
                </div>
                <div className="whitespace-pre-wrap">{m.text}</div>
                {m.agentResponses && m.agentResponses.length > 0 && (
                  <div className="mt-2.5 pt-2.5 border-t border-[#E2E8F0]">
                    <div className="text-xs font-semibold text-[#1E3A5F] mb-1.5">
                      Risposte di tutti i {m.agentResponses.length} NPC:
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {m.agentResponses.map((ar) => (
                        <div key={ar.agentId} className="p-2 rounded bg-white border border-[#E2E8F0] text-xs">
                          <div className="font-semibold text-[#0F172A]">{ar.agentName} ({ar.role})</div>
                          <div className="text-[#475569] mt-0.5">{ar.reply}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {m.sources && m.sources.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-[#E2E8F0] flex flex-wrap gap-3 text-xs">
                    {m.sources.map((s) => (
                      <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="text-[#1E3A5F] underline">
                        {s.title}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Input */}
        <form onSubmit={handleSubmit} className="px-5 py-3 border-t border-[#E2E8F0] bg-white flex gap-2">
          <label htmlFor="owner-chat-input" className="sr-only">
            Comando proprietario
          </label>
          <input
            id="owner-chat-input"
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Scrivi comando a tutti o singolo NPC..."
            className="flex-1 min-w-0 px-3 py-3 text-sm border border-[#CBD5E1] rounded-md text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
          />
          <button
            type="submit"
            disabled={busy || !text.trim()}
            className="inline-flex items-center gap-1.5 px-5 py-3 text-sm font-semibold rounded-md bg-[#1E3A5F] text-white hover:bg-[#162C49] disabled:opacity-50 whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            Invia
          </button>
        </form>
      </div>
    </div>
  );
}
