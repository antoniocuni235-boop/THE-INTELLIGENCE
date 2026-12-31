import React, { useMemo, useState } from 'react';
import {
  Activity,
  Briefcase,
  Crosshair,
  MessageSquare,
  MessagesSquare,
  PanelLeft,
  PanelRight,
  Trophy,
  X,
} from 'lucide-react';
import {
  buildAgentOfficeModel,
  PROJECT_PAPER_TRADE_TARGET,
  type AgentTaskRow,
} from '../shared/agentOffice';
import type { AgentStatus, OfficeStateResponse } from '../shared/types';

interface AgentOfficePanelsProps {
  state: OfficeStateResponse;
  focusedAgentId: string | null;
  chatTargetId: string;
  /** Click agente: App imposta focus camera 3D + destinatario chat sotto. */
  onAgentClick: (agentId: string) => void;
}

type MobilePanel = 'left' | 'right' | null;

const STATUS_DOT: Record<AgentStatus, string> = {
  attivo: 'bg-emerald-400',
  analizza: 'bg-sky-400',
  studia: 'bg-violet-400',
  riunione: 'bg-[#D4AF37]',
  pausa: 'bg-zinc-500',
  spento: 'bg-zinc-700',
  licenziato: 'bg-red-500',
};

function formatEur(value: number): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

function formatTime(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function pnlClass(value: number): string {
  return value > 0 ? 'text-emerald-400' : value < 0 ? 'text-red-400' : 'text-zinc-300';
}

function SectionTitle({ icon, children, aside }: { icon: React.ReactNode; children: React.ReactNode; aside?: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#D4AF37]">
        {icon}
        {children}
      </h3>
      {aside && <span className="font-mono text-[11px] leading-relaxed text-zinc-400">{aside}</span>}
    </div>
  );
}

function ProgressBar({ pct, label }: { pct: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800"
    >
      <div
        className="h-full rounded-full bg-[#D4AF37]"
        style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
      />
    </div>
  );
}

function AgentBadges({ isFocused, isChatTarget }: { isFocused: boolean; isChatTarget: boolean }) {
  if (!isFocused && !isChatTarget) return null;
  return (
    <span className="flex shrink-0 items-center gap-1">
      {isFocused && (
        <span className="inline-flex items-center gap-0.5 rounded border border-[#D4AF37]/60 px-1 py-px text-[9px] font-bold text-[#D4AF37]">
          <Crosshair className="h-2.5 w-2.5" /> FOCUS
        </span>
      )}
      {isChatTarget && (
        <span className="inline-flex items-center gap-0.5 rounded border border-emerald-400/50 px-1 py-px text-[9px] font-bold text-emerald-300">
          <MessageSquare className="h-2.5 w-2.5" /> CHAT
        </span>
      )}
    </span>
  );
}

export function AgentOfficePanels({ state, focusedAgentId, chatTargetId, onAgentClick }: AgentOfficePanelsProps) {
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>(null);
  // Limiti righe renderizzate: DOM leggero sopra la scena 3D, scroll interno.
  const model = useMemo(
    () => buildAgentOfficeModel(state, { agentTasks: 8, communications: 5, operations: 6, leaderboard: 6 }),
    [state],
  );
  const { evidence, projects, agentTasks, communications, operations, leaderboard, pnl } = model;

  const agentRowClass = (agentId: string) =>
    `w-full rounded-lg border px-2.5 py-2 text-left hover:border-[#D4AF37]/70 hover:bg-white/[0.06] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
      focusedAgentId === agentId || chatTargetId === agentId
        ? 'border-[#D4AF37]/80 bg-[#D4AF37]/10'
        : 'border-white/10 bg-white/[0.03]'
    }`;

  const panelClass = (side: 'left' | 'right') =>
    // Mobile: pannello tra toggle e dock camera (bottom-16), mai sopra chat/camera.
    `pointer-events-auto absolute top-11 bottom-28 z-20 w-[min(92vw,360px)] flex-col overflow-hidden rounded-xl border border-[#D4AF37]/30 bg-[#050505]/95 text-zinc-100 shadow-md lg:top-12 lg:bottom-24 lg:flex lg:w-[320px] xl:w-[356px] ${
      side === 'left' ? 'left-2 sm:left-3' : 'right-2 sm:right-3'
    } ${mobilePanel === side ? 'flex' : 'hidden'}`;

  const panelHeader = (side: 'left' | 'right', title: string, subtitle: string) => (
    <div className="flex items-start justify-between gap-2 border-b border-[#D4AF37]/25 bg-[#D4AF37]/10 px-3 py-2.5">
      <div className="min-w-0">
        <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-[#F3D27A]">{title}</h2>
        <p className="break-words text-[11px] leading-relaxed text-zinc-400">{subtitle}</p>
      </div>
      <button
        type="button"
        onClick={() => setMobilePanel(null)}
        aria-label={`Chiudi pannello ${title}`}
        className="rounded-md border border-white/15 p-1 text-zinc-300 hover:border-[#D4AF37]/60 hover:text-white lg:hidden"
      >
        <X className="h-3.5 w-3.5" />
      </button>
      <span className="sr-only">{side === 'left' ? 'Pannello sinistro' : 'Pannello destro'}</span>
    </div>
  );

  const renderTask = (task: AgentTaskRow) => (
    <li key={task.agentId}>
      <button
        type="button"
        onClick={() => onAgentClick(task.agentId)}
        aria-label={`Focus e chat con ${task.name}, ${task.role}`}
        className={agentRowClass(task.agentId)}
      >
        <span className="flex items-center gap-1.5">
          <span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[task.status]}`} aria-hidden="true" />
          <span className="min-w-0 flex-1 break-words text-xs font-semibold text-white">
            {task.codeNumber ? `${task.codeNumber} ` : ''}
            {task.name}
          </span>
          <AgentBadges isFocused={focusedAgentId === task.agentId} isChatTarget={chatTargetId === task.agentId} />
        </span>
        <span className="mt-0.5 block break-words text-[11px] leading-relaxed text-zinc-400">
          {task.role} · {task.department} · {task.status} · {task.currentZone}
        </span>
        <span className="mt-1 block text-xs leading-relaxed text-zinc-200">{task.currentTask}</span>
        <span className="mt-1 block font-mono text-[10px] text-zinc-500">
          studi {task.studyCount} · agg. {formatTime(task.updatedAt)}
        </span>
      </button>
    </li>
  );

  return (
    <div className="pointer-events-none absolute inset-0 z-20" aria-label="Pannelli ufficio agenti">
      {/* Toggle mobile: su desktop i pannelli sono sempre visibili */}
      <div className="absolute top-2 left-2 z-30 flex gap-2 lg:hidden">
        <button
          type="button"
          aria-expanded={mobilePanel === 'left'}
          aria-controls="agent-office-panel-left"
          onClick={() => setMobilePanel((current) => (current === 'left' ? null : 'left'))}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/50 bg-[#050505]/95 px-2.5 py-1 text-[11px] font-bold text-[#F3D27A] shadow-md"
        >
          <PanelLeft className="h-3.5 w-3.5" /> Progetti
        </button>
      </div>
      <div className="absolute top-2 right-2 z-30 lg:hidden">
        <button
          type="button"
          aria-expanded={mobilePanel === 'right'}
          aria-controls="agent-office-panel-right"
          onClick={() => setMobilePanel((current) => (current === 'right' ? null : 'right'))}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/50 bg-[#050505]/95 px-2.5 py-1 text-[11px] font-bold text-[#F3D27A] shadow-md"
        >
          <PanelRight className="h-3.5 w-3.5" /> Operazioni
        </button>
      </div>

      {/* SINISTRO: progetti / progresso prove / task agenti */}
      <aside id="agent-office-panel-left" className={panelClass('left')} aria-label="Progetti, progresso prove e task agenti">
        {panelHeader('left', 'Progetti & Prove', `${model.activeAgents}/${model.totalAgents} agenti attivi · dati reali`)}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3.5 py-3.5 [scrollbar-width:thin]">
          <section aria-label="Progresso prove" className="space-y-2">
            <SectionTitle icon={<Activity className="h-3.5 w-3.5" />} aside={`${evidence.pct.toFixed(1)}%`}>
              Progresso prove
            </SectionTitle>
            <ProgressBar pct={evidence.pct} label={`Progresso prove ${evidence.pct.toFixed(1)} percento`} />
            <div className="grid grid-cols-2 gap-1.5">
              {evidence.components.map((component) => (
                <div key={component.key} className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5">
                  <div className="break-words text-[11px] leading-relaxed text-zinc-400">{component.label}</div>
                  <div className="font-mono text-xs font-semibold text-white">
                    {component.count}
                    <span className="text-zinc-500">/{component.target}</span>
                    <span className="ml-1 text-[10px] font-normal text-[#D4AF37]">+{component.points.toFixed(1)} pt</span>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[11px] leading-relaxed text-zinc-500">{evidence.formulaLabel}</p>
          </section>

          <section aria-label="Progetti strategia" className="space-y-2">
            <SectionTitle icon={<Briefcase className="h-3.5 w-3.5" />} aside={`${projects.length} strategie`}>
              Progetti
            </SectionTitle>
            {projects.length === 0 ? (
              <p className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-[11px] text-zinc-400">
                Nessun progetto strategia nello stato attuale.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {projects.map((project) => (
                  <li key={project.key} className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
                    <div className="flex items-center gap-1.5">
                      <span className="min-w-0 flex-1 break-words text-xs font-semibold text-white">{project.label}</span>
                      {project.isActiveStrategy && (
                        <span className="shrink-0 rounded bg-[#D4AF37] px-1 py-px text-[9px] font-bold text-black">ATTIVA</span>
                      )}
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-[#F3D27A]">
                        {project.progressPct.toFixed(0)}%
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <ProgressBar pct={project.progressPct} label={`Progresso prove ${project.label}`} />
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-0.5 font-mono text-[11px] leading-relaxed text-zinc-400">
                      <span>{project.status}</span>
                      <span>
                        chiusi {project.closedTrades} ({project.wins}V/{project.losses}P)
                      </span>
                      <span>{project.winRatePct === null ? 'win rate NON PROVATO' : `win ${project.winRatePct.toFixed(0)}%`}</span>
                      <span className={pnlClass(project.netPnlEur)}>PnL {formatEur(project.netPnlEur)}</span>
                      <span>{project.lastBacktestPf === null ? 'backtest: nessuno' : `PF backtest ${project.lastBacktestPf.toFixed(2)}`}</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
                      Prove: {project.backtestPoints}/40 backtest + {project.paperPoints.toFixed(0)}/60 campione PAPER (
                      {project.closedTrades}/{PROJECT_PAPER_TRADE_TARGET} chiusi) · verdetto {project.lastBacktestVerdict}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Task agenti" className="space-y-2">
            <SectionTitle icon={<Crosshair className="h-3.5 w-3.5" />} aside={`${agentTasks.length} di ${model.totalAgents} · click = focus + chat`}>
              Task agenti
            </SectionTitle>
            <ul className="space-y-1.5">{agentTasks.map(renderTask)}</ul>
          </section>
        </div>
      </aside>

      {/* DESTRO: comunicazioni / operazioni / PnL leaderboard */}
      <aside id="agent-office-panel-right" className={panelClass('right')} aria-label="Comunicazioni, operazioni e classifica PnL">
        {panelHeader('right', 'Operazioni & PnL', `verdetto metodo: ${pnl.verdict} · PAPER`)}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3.5 py-3.5 [scrollbar-width:thin]">
          <section aria-label="Comunicazioni" className="space-y-2">
            <SectionTitle icon={<MessagesSquare className="h-3.5 w-3.5" />} aside={`${communications.length} di ${state.messages.length + state.agentDialogues.length}`}>
              Comunicazioni
            </SectionTitle>
            {communications.length === 0 ? (
              <p className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-[11px] text-zinc-400">
                Nessuna comunicazione registrata.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {communications.map((row) => {
                  const content = (
                    <>
                      <span className="flex items-center gap-1.5">
                        <span
                          className={`shrink-0 rounded px-1 py-px text-[9px] font-bold ${
                            row.kind === 'DIALOGO' ? 'bg-[#D4AF37]/20 text-[#F3D27A]' : 'bg-white/10 text-zinc-200'
                          }`}
                        >
                          {row.kind}
                        </span>
                        <span className="min-w-0 flex-1 break-words text-[11px] font-semibold text-white">{row.headline}</span>
                        <span className="shrink-0 font-mono text-[10px] text-zinc-500">{formatTime(row.timestamp)}</span>
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-zinc-200">{row.text}</span>
                      {row.reply && (
                        <span className="mt-1 block border-l-2 border-[#D4AF37]/50 pl-2 text-[11px] leading-snug text-zinc-400">
                          {row.reply}
                        </span>
                      )}
                    </>
                  );
                  return (
                    <li key={row.id}>
                      {row.agentId ? (
                        <button
                          type="button"
                          onClick={() => onAgentClick(row.agentId as string)}
                          aria-label={`Focus e chat con l'agente di: ${row.headline}`}
                          className={agentRowClass(row.agentId)}
                        >
                          {content}
                        </button>
                      ) : (
                        <div className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">{content}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-label="Operazioni" className="space-y-2">
            <SectionTitle
              icon={<Activity className="h-3.5 w-3.5" />}
              aside={`${pnl.openPaperTrades} aperti · ${pnl.closedPaperTrades} chiusi`}
            >
              Operazioni
            </SectionTitle>
            {operations.length === 0 ? (
              <p className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-[11px] text-zinc-400">
                Nessuna operazione o decisione registrata.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {operations.map((operation) => (
                  <li key={operation.id} className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`shrink-0 rounded px-1 py-px text-[9px] font-bold ${
                          operation.tone === 'veto'
                            ? 'bg-red-500/20 text-red-300'
                            : operation.kind === 'TRADE_PAPER'
                              ? 'bg-[#D4AF37]/20 text-[#F3D27A]'
                              : 'bg-white/10 text-zinc-200'
                        }`}
                      >
                        {operation.kind === 'TRADE_PAPER' ? 'PAPER' : 'DECISIONE'}
                      </span>
                      <span className="min-w-0 flex-1 break-words text-[11px] font-semibold text-white">{operation.headline}</span>
                      {operation.pnlEur !== null && (
                        <span className={`shrink-0 font-mono text-[11px] font-semibold ${pnlClass(operation.pnlEur)}`}>
                          {formatEur(operation.pnlEur)}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-400">{operation.detail}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-zinc-600">{formatTime(operation.timestamp)}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Classifica PnL agenti" className="space-y-2">
            <SectionTitle icon={<Trophy className="h-3.5 w-3.5" />} aside="measuredPnl / measuredTrades">
              PnL Leaderboard
            </SectionTitle>
            {leaderboard.length === 0 ? (
              <div className="rounded-lg border border-[#D4AF37]/30 bg-[#D4AF37]/[0.07] px-3 py-2.5">
                <div className="font-mono text-lg font-bold text-white">
                  0 <span className="text-xs font-semibold text-zinc-300">trade attribuiti agli agenti</span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-zinc-300">
                  Nessun PnL agente misurato: classifica vuota, nessun numero inventato.
                </p>
                <p className="mt-1.5 font-mono text-[11px] text-zinc-400">
                  PnL PAPER totale <span className={pnlClass(pnl.totalPaperPnlEur)}>{formatEur(pnl.totalPaperPnlEur)}</span>{' '}
                  · non attribuito, non ripartito
                </p>
              </div>
            ) : (
              <>
                <ul className="space-y-1.5">
                  {leaderboard.map((row) => (
                    <li key={row.agentId}>
                      <button
                        type="button"
                        onClick={() => onAgentClick(row.agentId)}
                        aria-label={`Focus e chat con ${row.name}, posizione ${row.rank} classifica PnL`}
                        className={agentRowClass(row.agentId)}
                      >
                        <span className="flex items-center gap-2">
                          <span className="w-6 shrink-0 text-center font-mono text-sm font-bold text-[#D4AF37]">#{row.rank}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block break-words text-xs font-semibold text-white">
                              {row.codeNumber ? `${row.codeNumber} ` : ''}
                              {row.name}
                            </span>
                            <span className="block break-words text-[11px] leading-relaxed text-zinc-400">
                              {row.role} · {row.measuredTrades} trade attribuiti
                            </span>
                          </span>
                          <AgentBadges isFocused={focusedAgentId === row.agentId} isChatTarget={chatTargetId === row.agentId} />
                          <span className="shrink-0 text-right">
                            <span className={`block font-mono text-xs font-bold ${pnlClass(row.measuredPnl)}`}>
                              {formatEur(row.measuredPnl)}
                            </span>
                            <span className="block font-mono text-[10px] text-zinc-500">{formatEur(row.pnlPerTrade)}/trade</span>
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="font-mono text-[11px] leading-relaxed text-zinc-500">
                  Attribuito: {formatEur(pnl.attributedPnlEur)} su {pnl.attributedTrades} trade / {pnl.attributedAgents} agenti ·
                  Totale PAPER {formatEur(pnl.totalPaperPnlEur)} (resto non attribuito)
                </p>
              </>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
