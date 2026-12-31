import React, { useEffect, useState } from 'react';
import { Activity, BookOpen, Camera, Power, Send, UserCheck, UserX, X } from 'lucide-react';
import type {
  Agent,
  AgentDialogue,
  AuditLog,
  DecisionRecord,
  LibraryBook,
  MemoryCategory,
  StructuredMemoryEntry,
  StudyRecord,
  AgentWorkTask,
} from '../shared/types';
import { describeAgentWorkstationTool } from '../shared/ragEngine';

interface NpcDossierModalProps {
  agent: Agent;
  logs: AuditLog[];
  studies: StudyRecord[];
  library: LibraryBook[];
  agentDialogues: AgentDialogue[];
  decisions?: DecisionRecord[];
  workTasks?: AgentWorkTask[];
  structuredMemories: StructuredMemoryEntry[];
  onClose: () => void;
  onFocusCamera?: (agentId: string) => void;
  onAgentAction: (agentId: string, action: 'fire' | 'rehire' | 'power_off' | 'power_on') => Promise<void>;
  onSendDirectCommand: (agentId: string, message: string) => Promise<void>;
  onStartStudy: (agentId: string) => Promise<void>;
  adminUnlocked?: boolean;
  busy: boolean;
}

const MEM_CATEGORIES: Array<'Tutte' | MemoryCategory> = [
  'Tutte',
  'EPISODIC',
  'SEMANTIC',
  'PROCEDURAL',
  'STRATEGY',
  'ERROR',
  'SHARED',
];

export function NpcDossierModal({
  agent,
  logs,
  studies,
  library,
  agentDialogues,
  decisions = [],
  workTasks = [],
  structuredMemories,
  onClose,
  onFocusCamera,
  onAgentAction,
  onSendDirectCommand,
  onStartStudy,
  adminUnlocked = false,
  busy,
}: NpcDossierModalProps) {
  const [cmdText, setCmdText] = useState('');
  const [memFilter, setMemFilter] = useState<'Tutte' | MemoryCategory>('Tutte');

  // Orologio live del pannello: timestamp UTC HH:MM:SS aggiornato ogni 1s.
  const [nowUtc, setNowUtc] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNowUtc(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const nowUtcHms = nowUtc.toISOString().slice(11, 19);

  const agentLogs = logs.filter((l) => l.agentId === agent.id).slice(0, 20);
  const agentWork = workTasks.filter((t)=>t.agentId===agent.id).slice(0,12);
  const agentStudies = studies.filter((s) => s.agentId === agent.id);
  const completedBooks = library.filter((b) => agent.booksCompletedIds.includes(b.id));
  const relatedDialogues = agentDialogues
    .filter((d) => d.fromAgentId === agent.id || d.toAgentId === agent.id)
    .slice(0, 8);
  const agentStructMem = structuredMemories
    .filter((m) => m.agentId === agent.id || m.category === 'SHARED')
    .filter((m) => memFilter === 'Tutte' || m.category === memFilter)
    .slice(0, 24);

  // --- Pannello live: schermo/ruolo, task, ragionamento, dialogo, decisione, memoria ---
  const zoneLabels: Record<string, string> = {
    scrivanie: 'Scrivanie',
    biblioteca: 'Biblioteca',
    riunioni: 'Riunioni',
    mercati: 'Mercati',
    profit_lounge: 'Profit Lounge',
  };

  const workstation = describeAgentWorkstationTool(agent);
  const latestDialogue = relatedDialogues[0] ?? null;
  const latestDecisionRecord =
    decisions.find(
      (d) => d.proposedBy === agent.id || d.votes.some((v) => v.agentId === agent.id),
    ) ?? null;
  const latestMemory =
    structuredMemories.find((m) => m.agentId === agent.id) ??
    structuredMemories.find((m) => m.category === 'SHARED') ??
    null;
  const agentExtra = agent as unknown as Record<string, unknown>;
  const motivationState = agent.motivation ?? null;
  const motivation = motivationState
    ? [
        motivationState.reason?.trim(),
        `energia ${Math.round(motivationState.energia)} · concentrazione ${Math.round(motivationState.concentrazione)} · stress ${Math.round(motivationState.stress)} · soddisfazione ${Math.round(motivationState.soddisfazione)}`,
        `punteggio reale ${Math.round(motivationState.punteggioReale)} · desiderio lounge ${Math.round(motivationState.desiderioLounge)} · attività scelta: ${motivationState.attivitaScelta} · prossima zona: ${zoneLabels[motivationState.nextZone] ?? motivationState.nextZone}`,
        motivationState.drivers.length > 0 ? `driver: ${motivationState.drivers.join(' · ')}` : '',
      ]
        .filter(Boolean)
        .join(' — ')
    : (['motivazione', 'currentMotivation']
        .map((key) => agentExtra[key])
        .find((v): v is string => typeof v === 'string' && v.trim().length > 0) ?? null);
  const reasoning =
    (['reasoning', 'ragionamento', 'currentReasoning']
      .map((key) => agentExtra[key])
      .find((v): v is string => typeof v === 'string' && v.trim().length > 0) ??
      agent.lastDecision ??
      latestDecisionRecord?.reason ??
      (latestDialogue
        ? latestDialogue.fromAgentId === agent.id
          ? latestDialogue.message
          : latestDialogue.reply
        : null) ??
      agent.lastStudy ??
      null);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cmdText.trim();
    if (!trimmed) return;
    setCmdText('');
    await onSendDirectCommand(agent.id, trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Scheda agente ${agent.name}`}
    >
      <div className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-mono text-[#64748B]">
              {agent.codeNumber ? `#${agent.codeNumber} · ` : ''}
              {agent.label} · {agent.department} · Origine: {agent.originGroup}
            </div>
            <h2 className="text-xl font-bold text-[#0F172A] mt-0.5 break-words">{agent.name}</h2>
            <div className="text-sm font-medium text-[#1E3A5F] mt-0.5">
              {agent.role} · Stato: {agent.status.toUpperCase()}
              {agent.evaluation ? ` · ${agent.evaluation.careerLevel}` : ''}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi scheda agente"
            className="p-2 rounded-md border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Owner-only Controls + Camera Follow */}
          <div className="flex flex-wrap items-center gap-2 pb-4 border-b border-[#E2E8F0]">
            {onFocusCamera && (
              <button
                type="button"
                onClick={() => {
                  onFocusCamera(agent.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-[#0F172A] text-white hover:bg-[#1E293B] whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                Camera Agente
              </button>
            )}
            {agent.fired ? (adminUnlocked ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onAgentAction(agent.id, 'rehire')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-[#15803D] text-white hover:bg-[#166534] disabled:opacity-50 whitespace-nowrap"
              >
                <UserCheck className="w-4 h-4" />
                Riassumi agente
              </button>
            ) : <span className="text-xs text-[#64748B]">Agente licenziato · riassunzione solo Admin</span>) : (
              <>
                {adminUnlocked && <><button
                  type="button"
                  disabled={busy}
                  onClick={() => onAgentAction(agent.id, agent.poweredOff ? 'power_on' : 'power_off')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-[#CBD5E1] text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-50 whitespace-nowrap"
                >
                  <Power className="w-4 h-4" />
                  {agent.poweredOff ? 'Riattiva' : 'Spegni'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onAgentAction(agent.id, 'fire')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-[#FECACA] text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] disabled:opacity-50 whitespace-nowrap"
                >
                  <UserX className="w-4 h-4" />
                  Licenzia agente
                </button></>}
                <button
                  type="button"
                  disabled={busy || agent.poweredOff}
                  onClick={() => onStartStudy(agent.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-[#1E3A5F] text-white hover:bg-[#162C49] disabled:opacity-50 whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4" />
                  Fai studiare ora
                </button>
              </>
            )}
          </div>

          {/* Pannello live agente: orologio UTC 1s, schermo/ruolo, task e ragionamento */}
          <section
            aria-label={`Pannello live di ${agent.name}`}
            className="p-3 bg-[#0B1424] border border-[#26406B] rounded-md text-xs text-[#E2E8F0] space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold tracking-wide text-white">
                <Activity className="w-4 h-4 text-[#4ADE80]" />
                LIVE · {agent.name}
              </div>
              <div className="font-mono text-[11px] text-[#CBD5E1]">
                <span className="text-white font-semibold">{nowUtcHms} UTC</span>
                {' · '}dati agente {agent.updatedAt.slice(11, 19)} UTC
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-x-4 gap-y-1.5">
              <div>
                <span className="text-[#94A3B8]">Schermo / postazione: </span>
                <span className="font-mono font-semibold text-[#7DD3FC]">{workstation.software}</span>
                <div className="text-[#CBD5E1]">{workstation.taskLabel}</div>
              </div>
              <div>
                <span className="text-[#94A3B8]">Ruolo / zona: </span>
                <span className="text-white font-semibold">
                  {agent.role} · {agent.department}
                </span>
                <div className="text-[#CBD5E1]">
                  {zoneLabels[agent.currentZone] ?? agent.currentZone} · stato {agent.status}
                  {agent.directive ? ` · direttiva: ${agent.directive.instruction}` : ''}
                </div>
              </div>
            </div>
            <div>
              <span className="text-[#94A3B8]">Task attuale: </span>
              <span className="text-white">{agent.currentTask}</span>
            </div>
            <div>
              <span className="text-[#94A3B8]">Ragionamento / ultima decisione: </span>
              <span className="text-[#E2E8F0]">
                {reasoning ?? 'Nessun ragionamento o decisione registrata finora.'}
              </span>
              {latestDecisionRecord && (
                <div className="font-mono text-[11px] text-[#7DD3FC] mt-0.5">
                  {latestDecisionRecord.action} · {latestDecisionRecord.symbol}{' '}
                  {latestDecisionRecord.direction} · {latestDecisionRecord.timestamp.slice(11, 19)} UTC
                  {latestDecisionRecord.paperTradeId ? ` · ${latestDecisionRecord.paperTradeId}` : ''}
                </div>
              )}
            </div>
            <div>
              <span className="text-[#94A3B8]">Motivazione: </span>
              <span className="text-[#FDE68A]">
                {motivation ??
                  (agent.personality
                    ? `Non registrata a parte — focus primario: ${agent.personality.focusBias}`
                    : 'Non registrata finora.')}
              </span>
            </div>
            <div>
              <span className="text-[#94A3B8]">Ultimo dialogo: </span>
              {latestDialogue ? (
                <span className="text-[#E2E8F0]">
                  {latestDialogue.fromAgentName} → {latestDialogue.toAgentName}
                  {latestDialogue.symbol ? ` (${latestDialogue.symbol})` : ''} ·{' '}
                  {latestDialogue.timestamp.slice(11, 19)} UTC — “{latestDialogue.message}” / “
                  {latestDialogue.reply}”
                </span>
              ) : (
                <span className="text-[#CBD5E1]">Nessun dialogo registrato finora.</span>
              )}
            </div>
            <div>
              <span className="text-[#94A3B8]">Ultima memoria: </span>
              {latestMemory ? (
                <span className="text-[#E2E8F0]">
                  [{latestMemory.category} · {latestMemory.timestamp.slice(11, 19)} UTC]{' '}
                  {latestMemory.text}
                </span>
              ) : agent.memoryNotes.length > 0 ? (
                <span className="text-[#E2E8F0]">{agent.memoryNotes[agent.memoryNotes.length - 1]}</span>
              ) : (
                <span className="text-[#CBD5E1]">Nessuna memoria salvata finora.</span>
              )}
            </div>
            <div className="text-[#94A3B8]">
              Ordine diretto: usa il campo in fondo alla scheda, arriva solo a {agent.name}.
            </div>
          </section>

          <section className="rounded-xl bg-[#07111f] p-4 text-slate-100">
            <h3 className="font-bold">PC vero · coda lavoro server ({agentWork.length})</h3>
            <p className="mt-1 text-xs text-slate-400">Output e prove salvati. Azioni esterne importanti bloccate finché proprietario Admin approva. MT5 solo DEMO.</p>
            <div className="mt-3 flex flex-wrap gap-2">{(['CODICE','REPORT','YOUTUBE','WEB','BACKTEST','MERCATI','MEMORIA','COLLABORAZIONE'] as const).map(k=><button key={k} disabled={busy} onClick={async()=>{await fetch('/api/work-tasks',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({agentId:agent.id,kind:k})});}} className="rounded bg-white/10 px-2.5 py-1.5 text-xs font-bold hover:bg-amber-400/30 disabled:opacity-50">{k}</button>)}</div>
            <div className="mt-3 space-y-3 max-h-80 overflow-y-auto">{agentWork.length?agentWork.map(t=><article key={t.id} className="rounded-lg border border-white/10 bg-black/30 p-3">
              <div className="flex flex-wrap justify-between gap-2 text-xs"><strong>{t.kind} · {t.title}</strong><span className={t.status==='COMPLETATO'?'text-emerald-300':t.status.includes('BLOCCATO')?'text-rose-300':'text-amber-300'}>{t.status}</span></div>
              <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-200">{t.output||t.input}</pre>
              {t.proof.length>0&&<div className="mt-2 text-xs text-amber-200">Prova: {t.proof.join(' · ')}</div>}
              {t.sources.map(src=><a key={src.url} href={src.url} target="_blank" rel="noreferrer" className="mt-1 block break-all text-xs text-sky-300 underline">{src.title} — {src.url}</a>)}
              {t.error&&<div className="mt-1 text-xs text-rose-300">Errore: {t.error}</div>}
            </article>):<p className="text-sm text-slate-400">Coda in preparazione server.</p>}</div>
          </section>

          {/* Personality Card */}
          {agent.personality && (
            <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md text-xs space-y-1">
              <div className="font-semibold text-[#0F172A]">
                Personalità Professionale: {agent.personality.archetype} · Tono: {agent.personality.tone}
              </div>
              <div className="text-[#475569]">{agent.personality.speakingStyle}</div>
              <div className="text-[#1E3A5F]">Focus primario: {agent.personality.focusBias}</div>
            </div>
          )}

          {/* Evaluation & Career Progression Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md">
              <div className="text-xs text-[#64748B]">Carriera / Punti</div>
              <div className="font-semibold text-[#0F172A] mt-0.5 text-xs tabular-nums">
                {agent.evaluation
                  ? `${agent.evaluation.careerLevel} (${agent.evaluation.careerPoints} pt)`
                  : `${agent.studyCount} studi`}
              </div>
            </div>
            <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md">
              <div className="text-xs text-[#64748B]">Qualità / Rischio</div>
              <div className="font-mono font-semibold text-[#0F172A] mt-0.5 text-xs tabular-nums">
                {agent.evaluation
                  ? `${agent.evaluation.analysisQualityPct}% · ${agent.evaluation.riskDisciplinePct}%`
                  : 'N/D'}
              </div>
            </div>
            <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md">
              <div className="text-xs text-[#64748B]">Fonti / Collaborazioni</div>
              <div className="font-mono font-semibold text-[#0F172A] mt-0.5 text-xs tabular-nums">
                {completedBooks.length}/{library.length} · {agent.evaluation?.collaborationCount ?? relatedDialogues.length}
              </div>
            </div>
            <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md">
              <div className="text-xs text-[#64748B]">Errori rilevati / PnL</div>
              <div className="font-mono font-semibold text-[#0F172A] mt-0.5 text-xs tabular-nums">
                {agent.evaluation?.errorsCaught ?? 0} ·{' '}
                {agent.measuredTrades === 0 || agent.score === null
                  ? 'NON PROVATO'
                  : `${agent.score.toFixed(2)} €`}
              </div>
            </div>
          </div>

          {/* Task, Last Study, Last Decision */}
          <div className="space-y-2 text-sm">
            <div><span className="font-semibold text-[#0F172A]">Compito attuale: </span><span className="text-[#475569]">{agent.currentTask}</span></div>
            <div><span className="font-semibold text-[#0F172A]">Ultimo studio: </span><span className="text-[#475569]">{agent.lastStudy ?? 'Nessuno studio salvato finora.'}</span></div>
            <div><span className="font-semibold text-[#0F172A]">Ultima decisione: </span><span className="text-[#475569]">{agent.lastDecision ?? 'Nessuna decisione registrata finora.'}</span></div>
            <div><span className="font-semibold text-[#0F172A]">Competenze: </span><span className="text-[#475569]">{agent.specialties.join(' · ')}</span></div>
          </div>

          {/* 6-Layer Structured Persistent Memory */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Memoria Strutturata a 6 Strati ({agentStructMem.length})
              </h3>
              <div className="flex flex-wrap gap-1">
                {MEM_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setMemFilter(cat)}
                    className={`px-2 py-0.5 text-[11px] font-mono rounded ${
                      memFilter === cat
                        ? 'bg-[#1E3A5F] text-white'
                        : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
            {agentStructMem.length === 0 ? (
              <p className="text-xs text-[#64748B] border border-[#E2E8F0] rounded-md p-3 bg-[#F8FAFC]">
                Nessuna memoria strutturata in questa categoria. Le nuove decisioni, errori e collaborazioni verranno classificate automaticamente.
              </p>
            ) : (
              <div className="divide-y divide-[#F1F5F9] border border-[#E2E8F0] rounded-md max-h-48 overflow-y-auto bg-[#F8FAFC]">
                {agentStructMem.map((m) => (
                  <div key={m.id} className="p-2.5 text-xs space-y-0.5">
                    <div className="font-mono text-[10px] text-[#1E3A5F]">
                      {m.category} · {m.context} · affidabilità {m.reliability} · {m.timestamp.slice(11, 19)} UTC
                    </div>
                    <div className="text-[#0F172A]">{m.text}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Books Studied */}
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A] mb-2">Libri e fonti studiate ({agentStudies.length})</h3>
            {agentStudies.length === 0 ? (
              <p className="text-xs text-[#64748B]">Nessuno studio completato ancora da questo agente.</p>
            ) : (
              <div className="divide-y divide-[#F1F5F9] border border-[#E2E8F0] rounded-md">
                {agentStudies.map((s) => (
                  <div key={s.id} className="p-3 text-xs space-y-1">
                    <div className="font-semibold text-[#0F172A] flex flex-wrap justify-between gap-2">
                      <span>{s.title}</span>
                      <span className="font-mono text-[#1E3A5F]">{s.outcome}</span>
                    </div>
                    <p className="text-[#475569]">{s.conceptLearned}</p>
                    {s.url && (
                      <a href={s.url} target="_blank" rel="noreferrer" className="text-[#1E3A5F] underline break-all">
                        Fonte verificabile
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Team Collaborations */}
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A] mb-2">
              Collaborazioni e aiuto reciproco ({relatedDialogues.length})
            </h3>
            {relatedDialogues.length === 0 ? (
              <p className="text-xs text-[#64748B]">Nessun confronto diretto registrato ancora.</p>
            ) : (
              <div className="divide-y divide-[#F1F5F9] border border-[#E2E8F0] rounded-md max-h-44 overflow-y-auto">
                {relatedDialogues.map((d) => (
                  <div key={d.id} className="p-3 text-xs space-y-1">
                    <div className="font-semibold text-[#0F172A] flex flex-wrap justify-between gap-2">
                      <span>{d.fromAgentName} → {d.toAgentName}{d.symbol ? ` · ${d.symbol}` : ''}</span>
                      <span className="font-mono text-[#64748B]">{d.timestamp.slice(11, 19)} UTC</span>
                    </div>
                    <div className="text-[#334155]"><strong>{d.fromAgentName}:</strong> {d.message}</div>
                    <div className="text-[#475569]"><strong>{d.toAgentName}:</strong> {d.reply}</div>
                    <div className="font-mono text-[11px] text-[#1E3A5F]">Memoria: {d.memorySaved}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* True Logs */}
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A] mb-2">Log reale dell’agente ({agentLogs.length})</h3>
            {agentLogs.length === 0 ? (
              <p className="text-xs text-[#64748B]">Nessun evento diretto registrato finora.</p>
            ) : (
              <div className="border border-[#E2E8F0] rounded-md divide-y divide-[#F1F5F9] max-h-40 overflow-y-auto">
                {agentLogs.map((l) => (
                  <div key={l.id} className="px-3 py-2 text-xs">
                    <span className="font-mono text-[#64748B]">{l.timestamp.slice(11, 19)} UTC · {l.category}</span>
                    <div className="text-[#0F172A] mt-0.5">{l.message}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Direct command footer */}
        <form onSubmit={handleSubmit} className="px-5 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC] flex gap-2">
          <label htmlFor={`cmd-${agent.id}`} className="sr-only">Comando singolo a {agent.name}</label>
          <input
            id={`cmd-${agent.id}`}
            type="text"
            value={cmdText}
            onChange={(e) => setCmdText(e.target.value)}
            placeholder={`Scrivi un comando diretto a ${agent.name}...`}
            className="flex-1 min-w-0 px-3 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
          />
          <button
            type="submit"
            disabled={busy || !cmdText.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-md bg-[#1E3A5F] text-white hover:bg-[#162C49] disabled:opacity-50 whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            Invia
          </button>
        </form>
      </div>
    </div>
  );
}
