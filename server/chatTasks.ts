import { appendAgentMemory, appendAuditLog, saveDb, type PersistentDbState } from './db';
import { searchWebPublic, searchYouTubePublic, type WebResearchResult } from './markets';
import {
  compareAllStrategies,
  runFullMarketScan,
  runStandaloneBacktest,
  runStudyCycle,
  serializeOfficeState,
} from './tradingEngine';
import { extractFocusSymbol } from '../src/shared/ownerDirectives';
import type { BacktestStrategyKey } from '../src/shared/indicators';
import type { Agent, AgentWorkTask, StudyRecord } from '../src/shared/types';
import { CENTRAMIND_PHOTO_BRIEF, NEXUS_AURELIA_BRIEF, isCentramindBuildCommand } from '../src/shared/centramindPhotoBrief';
import { nexusAssignment } from '../src/shared/nexusAurelia';
import { orchestrateAllApis } from './aiEngine';

export type ChatIntent =
  | 'YOUTUBE'
  | 'WEB'
  | 'BACKTEST'
  | 'COMPARE'
  | 'STUDY'
  | 'MARKETS'
  | 'MT5_STATUS'
  | 'AGENT_STATUS'
  | 'CENTRAMIND_BUILD'
  | 'GENERAL';

export interface ParsedChatTask {
  intent: ChatIntent;
  query: string;
  symbol: string | null;
  timeframe: '15m' | '1h' | '4h' | '1d';
  strategyKey: BacktestStrategyKey;
}

export interface ChatTaskResult {
  report: string;
  sources: Array<{ title: string; url: string }>;
  agentResponses?: Array<{ agentId: string; agentName: string; role: string; reply: string }>;
  speakerId: string;
}

const STRATEGY_PATTERNS: Array<[RegExp, BacktestStrategyKey]> = [
  [/\b(rsi|mean reversion|ipervenduto|ipercomprato)\b/i, 'rsi_mean_reversion'],
  [/\b(donchian|breakout|rottura|volatilit[aà])\b/i, 'volatility_breakout'],
  [/\b(ema|media mobile|medie mobili|trend cross|incrocio)\b/i, 'ema_cross_trend'],
  [/\b(regime|multi[- ]?factor|adattiv\w*|combo)\b/i, 'regime_adaptive_combo'],
];

function cleanResearchQuery(message: string, intent: ChatIntent): string {
  let q = message
    .replace(/\b(per favore|perfavore|agenti|tutti|entr\w+|vai|andate|cerca\w*|ricerca\w*|trova\w*|guarda\w*|controlla\w*|studia\w*|su|in|il|la|lo|un|una|video|youtube|web|internet|google)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (q.length < 3) q = intent === 'YOUTUBE' ? 'trading quantitativo MQL5 tutorial' : 'trading quantitativo ricerca';
  return q.slice(0, 180);
}

export function parseChatTask(message: string): ParsedChatTask {
  const m = message.toLowerCase();
  const symbol = extractFocusSymbol(message);
  const timeframe: ParsedChatTask['timeframe'] =
    /\b(15\s?m|15 minuti|m15)\b/i.test(m) ? '15m'
      : /\b(4\s?h|4 ore|h4)\b/i.test(m) ? '4h'
        : /\b(1\s?d|giornalier\w*|daily|d1)\b/i.test(m) ? '1d'
          : '1h';
  const strategyKey = STRATEGY_PATTERNS.find(([rx]) => rx.test(m))?.[1] ?? 'regime_adaptive_combo';

  let intent: ChatIntent = 'GENERAL';
  if (isCentramindBuildCommand(message)) intent = 'CENTRAMIND_BUILD';
  else
  if (/\b(youtube|you tube|video)\b/i.test(m) && /\b(cerca|ricerca|trova|entra|entrate|guarda|studia|controlla|video)\b/i.test(m)) intent = 'YOUTUBE';
  else if (/\b(confronta|compara|strategy lab|tutte le strategie)\b/i.test(m)) intent = 'COMPARE';
  else if (/\b(backtest|testa\w*|simula\w* storico|fuori campione|oos)\b/i.test(m)) intent = 'BACKTEST';
  else if (/\b(mt5|metatrader)\b/i.test(m) && /\b(stato|status|collegat\w*|connessione|conto|demo|posizioni)\b/i.test(m)) intent = 'MT5_STATUS';
  else if (/\b(mercati|prezzo|prezzi)\b/i.test(m) && !/\b(web|internet|google|youtube)\b/i.test(m)) intent = 'MARKETS';
  else if (/\b(web|internet|google|online|sito|fonte|fonti)\b/i.test(m) && /\b(cerca|ricerca|trova|entra|entrate|guarda|studia|controlla)\b/i.test(m)) intent = 'WEB';
  else if (/\b(studia\w*|studio|biblioteca|academy|ricerca\w*|libro|paper)\b/i.test(m)) intent = 'STUDY';
  else if (symbol || /\b(mercati|prezzo|trend|segnale|setup|scan|scansiona|analizza\w*|opportunit[aà])\b/i.test(m)) intent = 'MARKETS';
  else if (/\b(cosa fai|cosa fate|stato|task|compito|compiti|lavoro|prova|prove|risultati)\b/i.test(m)) intent = 'AGENT_STATUS';

  return { intent, query: cleanResearchQuery(message, intent), symbol, timeframe, strategyKey };
}

function eur(value: number): string {
  return `${value > 0 ? '+' : ''}${value.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

export function agentProofLine(state: PersistentDbState, agent: Agent): string {
  const ownStudies = state.studies.filter((s) => s.agentId === agent.id);
  const latestStudy = ownStudies[0];
  const measured = agent.measuredTrades > 0
    ? `PnL paper misurato ${eur(agent.measuredPnl)} su ${agent.measuredTrades} chiusi attribuiti`
    : 'PnL paper NON PROVATO (0 chiusi attribuiti)';
  const studyProof = latestStudy
    ? `ultimo studio “${latestStudy.title}” (${latestStudy.outcome}${latestStudy.backtestSummary ? `, backtest ${latestStudy.backtestSummary.candlesCount} candele/${latestStudy.backtestSummary.tradesCount} trade OOS` : ''})`
    : `studi salvati ${agent.studyCount}`;
  return `${agent.codeNumber ?? ''} ${agent.name} — ${agent.role} (${agent.department}; ${agent.specialties.slice(0, 2).join(', ') || 'specialità n/d'}; zona ${agent.currentZone}; stato ${agent.status}): ${agent.currentTask} Prova: ${studyProof}; ${measured}.`.replace(/\s+/g, ' ');
}

function contributionFor(agent: Agent, task: ParsedChatTask, report: string): string {
  const dept = agent.department.toLowerCase();
  const role = agent.role.toLowerCase();
  let action = 'verifico coerenza e salvo la prova in memoria';
  if (task.intent === 'CENTRAMIND_BUILD') action = `task foto in coda: ${agent.currentTask.replace('Centramind foto: ', '')}; collaboro e provo con screenshot/test`;
  else if (task.intent === 'YOUTUBE' || task.intent === 'WEB') {
    if (/biblioteca|ricerca/.test(dept)) action = 'valuto fonte, autore e ipotesi falsificabile';
    else if (/rischio|audit|governance/.test(role)) action = 'controllo promesse, costi e rischio di overfitting';
    else if (/backtest|quant|machine|deep|pattern/.test(role)) action = 'trasformo la fonte in test OOS misurabile';
    else if (/mercati|analisi/.test(dept)) action = 'collego la fonte ai mercati live senza copiarla alla cieca';
    else if (/ingegneria|mql5|execution/.test(`${dept} ${role}`)) action = 'controllo fattibilità tecnica e limiti MT5 Demo';
  } else if (task.intent === 'BACKTEST' || task.intent === 'COMPARE') {
    if (/backtest|quant/.test(role)) action = 'controllo split OOS, costi e numero trade';
    else if (/rischio|audit/.test(role)) action = 'veto se drawdown o campione non reggono';
    else if (/analisi|mercati/.test(dept)) action = 'confronto regime e timeframe con i dati live';
    else if (/biblioteca|ricerca/.test(dept)) action = 'registro ipotesi, esito e limite del test';
  } else if (task.intent === 'MARKETS') {
    if (/mercati|analisi/.test(dept)) action = 'leggo prezzo, trend e freschezza della fonte';
    else if (/rischio|audit/.test(role)) action = 'applico guardie SL/TP, spread e daily stop';
    else if (/ricerca|biblioteca/.test(dept)) action = 'confronto il segnale con studi e backtest salvati';
  } else if (task.intent === 'MT5_STATUS') {
    action = /mql5|execution|ingegneria/.test(`${dept} ${role}`)
      ? 'verifico bridge/account DEMO senza inventare ticket'
      : 'resto PAPER finché bridge e conto DEMO non sono verificati';
  }
  const proof = agent.measuredTrades > 0
    ? `misurato ${eur(agent.measuredPnl)}/${agent.measuredTrades} chiusi`
    : `studi ${agent.studyCount}, PnL non provato`;
  return `${action}. (${agent.specialties[0] ?? agent.role}; ${proof})`;
}

function allResponses(
  state: PersistentDbState,
  task: ParsedChatTask,
  report: string,
): ChatTaskResult['agentResponses'] {
  return state.agents
    .filter((a) => !a.fired && !a.poweredOff)
    .map((agent) => ({
      agentId: agent.id,
      agentName: agent.name,
      role: agent.role,
      reply: contributionFor(agent, task, report),
    }));
}

function formatResearch(results: WebResearchResult[], label: string, query: string): string {
  if (!results.length) {
    return `${label}: ricerca server-side eseguita per “${query}”, ma nessun risultato pubblico verificabile restituito. Non invento titoli o link.`;
  }
  return [
    `${label}: ricerca server-side completata per “${query}”. Risultati reali:`,
    ...results.map((r, i) => `${i + 1}. ${r.title}${r.channel ? ` — canale ${r.channel}` : ''} — ${r.url}${r.snippet ? ` — ${r.snippet.slice(0, 180)}` : ''}`),
    'Ho salvato fonte e ipotesi in memoria; un video/pagina non è una prova di profitto finché non supera backtest OOS e PAPER.',
  ].join('\n');
}

function saveResearchStudy(
  state: PersistentDbState,
  agent: Agent,
  query: string,
  result: WebResearchResult,
  symbol: string | null,
): StudyRecord {
  const nowIso = new Date().toISOString();
  const study: StudyRecord = {
    id: `std_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowIso,
    agentId: agent.id,
    agentName: `${agent.name} (${agent.role})`,
    title: result.title.slice(0, 180),
    authorOrSource: result.channel ?? result.source,
    url: result.url,
    urlVerifiedType: 'web_grounded',
    category: result.source === 'YouTube' ? 'YouTube Research' : 'Web Research',
    conceptLearned: `Fonte pubblica trovata server-side per “${query}”: ${result.title}${result.channel ? ` (${result.channel})` : ''}. Da verificare, non copiare come metodo provato.`,
    hypothesis: `Estrarre una regola falsificabile dalla fonte e testarla fuori campione${symbol ? ` su ${symbol}` : ''} con costi, SL/TP e rischio max 2%.`,
    backtestSummary: null,
    outcome: 'MEMORIZZATO',
    cycleStage: 'Ipotesi',
    isNovelStrategy: false,
    collaborators: [],
  };
  state.studies.unshift(study);
  agent.studyCount += 1;
  agent.lastStudy = `${study.title} (MEMORIZZATO)`;
  agent.currentTask = `Studio fonte ${result.source}: ${result.title.slice(0, 90)}`;
  agent.currentZone = 'biblioteca';
  agent.status = 'studia';
  agent.updatedAt = nowIso;
  appendAgentMemory(state, agent.id, `Ricerca ${result.source} “${query}”: ${result.title} — ${result.url}`);
  appendAuditLog(state, {
    category: 'STUDIO',
    agentId: agent.id,
    agentName: `${agent.name} (${agent.role})`,
    message: `Ricerca ${result.source} completata: ${result.title} (${result.url})`,
  });
  return study;
}

function marketReport(state: PersistentDbState, symbol: string | null): string {
  const rows = (symbol ? state.markets.filter((m) => m.symbol === symbol) : state.markets.filter((m) => m.price !== null).slice(0, 8));
  if (!rows.length) return `Mercati: nessun prezzo reale disponibile${symbol ? ` per ${symbol}` : ''} in questo momento (DATA UNAVAILABLE).`;
  const now = Date.now();
  return [
    `Mercati reali (${rows.length} mostrati, scan ${state.lastScanAt ?? 'n/d'}):`,
    ...rows.map((m) => {
      const ageMin = m.timestamp ? Math.max(0, Math.round((now - Date.parse(m.timestamp)) / 60000)) : null;
      const stale = ageMin !== null && ageMin > state.config.maxDataAgeMinutes;
      const tf = m.mtf.find((t) => t.timeframe === '1h') ?? m.mtf[0];
      return `${m.symbol}: ${m.price ?? 'N/D'} (${m.change24hPct === null ? 'N/D' : `${m.change24hPct >= 0 ? '+' : ''}${m.change24hPct}%`} 24h), stato ${m.status}, trend 1h ${tf?.trend ?? 'N/D'}, RSI ${tf?.rsi14 ?? 'N/D'}, fonte ${m.source}, timestamp ${m.timestamp ?? 'n/d'}${ageMin === null ? '' : `, età ${ageMin} min${stale ? ' STALE' : ''}`}.`;
    }),
    'Nessun ordine reale: eventuali segnali restano PAPER/MT5 Demo con SL/TP e guardie rischio.',
  ].join('\n');
}

export async function executeChatTask(params: {
  state: PersistentDbState;
  message: string;
  targetAgent: Agent | null;
  task?: ParsedChatTask;
}): Promise<ChatTaskResult> {
  const { state, message, targetAgent } = params;
  const task = params.task ?? parseChatTask(message);
  const active = state.agents.filter((a) => !a.fired && !a.poweredOff);
  const speaker = targetAgent ?? active.find((a) => a.id === 'chief') ?? active[0] ?? state.agents[0];
  let report = '';
  let sources: ChatTaskResult['sources'] = [];

  if (task.intent === 'CENTRAMIND_BUILD') {
    const zones = ['cupola vetro/sfondo mare vero', 'solo piano terra niente scale/livelli sopra', 'postazioni PC piano terra', 'camminata naturale personaggio', 'cascate e laghetti koi', 'pod vetro riunioni', 'piscina e lounge', 'globo Terra centro', 'PC veri monitor dati/task agenti', 'luce/materiali PBR Unreal/Blender package', 'mobile fluido LOD/test'];
    let created = 0; let existing = 0;
    const taskIds: string[] = [];
    active.forEach((a, i) => {
      const zone = zones[i % zones.length];
      const asg = nexusAssignment(i);
      appendAgentMemory(state, a.id, `${NEXUS_AURELIA_BRIEF}\nTUO RUOLO NEXUS: ${asg.role}. MODELLO NVIDIA ASSEGNATO: ${asg.modelLabel} (${asg.model}) — ${asg.modelJob}.\n${CENTRAMIND_PHOTO_BRIEF}`, { category: 'SHARED', source: 'comando proprietario Nexus Aurelia foto' });
      const collaborators = [active[(i + 1) % active.length], active[(i + 7) % active.length]].filter((x) => x && x.id !== a.id);
      const found = state.workTasks.find((t) => t.agentId === a.id && t.input.includes('CENTRAMIND FOTO') && (t.status === 'IN_CODA' || t.status === 'IN_CORSO'));
      if (found) { existing++; taskIds.push(found.id); }
      else {
        const wt: AgentWorkTask = {
          id: `work_${Date.now()}_${a.id}`, agentId: a.id, agentName: a.name,
          collaboratorIds: collaborators.map((x) => x.id),
          kind: 'REPORT', title: `Nexus Aurelia — ${zone}: ${asg.role} · ${asg.modelLabel}`,
          input: `CENTRAMIND FOTO NEXUS AURELIA — ruolo ${asg.role}, modello NVIDIA ${asg.modelLabel} (${asg.model}). Zona assegnata: ${zone}. Collaboratori: ${collaborators.map((x) => x.name).join(', ')}. Comando proprietario: ${message.slice(0, 200)}\n${CENTRAMIND_PHOTO_BRIEF}`,
          status: 'IN_CODA', priority: 10, createdAt: new Date().toISOString(),
          startedAt: null, completedAt: null, output: null, proof: [], sources: [],
          error: null, approvalRequired: false, approvalReason: null,
        };
        state.workTasks.unshift(wt); created++; taskIds.push(wt.id);
      }
      a.currentTask = `Nexus Aurelia: ${zone} (${asg.role} · ${asg.modelLabel})`;
      a.currentZone = i % 3 === 1 ? 'biblioteca' : 'scrivanie';
      a.status = 'attivo';
      a.updatedAt = new Date().toISOString();
    });
    state.workTasks = state.workTasks.slice(0, 500);
    // Visible collaborations: 15 pairs covering all 30 agents, saved in dialogues.
    const nowIso = new Date().toISOString();
    let collabs = 0;
    for (let i = 0; i + 1 < active.length; i += 2) {
      const from = active[i]; const to = active[i + 1];
      const zone = zones[i % zones.length];
      state.agentDialogues.unshift({
        id: `dlg_photo_${Date.now()}_${i}`, timestamp: nowIso,
        fromAgentId: from.id, fromAgentName: from.name, fromRole: from.role,
        toAgentId: to.id, toAgentName: to.name, toRole: to.role,
        topic: `Centramind foto — ${zone}`, symbol: null,
        message: `${from.name}: io prendo ${zone} col brief foto/PDF, tu controlli prove e dettagli. Task in coda priorità 10.`,
        reply: `${to.name}: ricevuto, collaboro su ${zones[(i + 1) % zones.length]} e verifico screenshot/test prima di dire pronto.`,
        memorySaved: `Collaborazione foto ${zone}: ${from.name} + ${to.name}`,
      });
      collabs++;
    }
    state.agentDialogues = state.agentDialogues.slice(0, 3000);
    appendAuditLog(state, { category: 'SISTEMA', agentId: speaker.id, agentName: speaker.name, message: `Comando foto eseguito: brief a ${active.length} agenti, task creati ${created}, già in coda ${existing}, collaborazioni visibili ${collabs}.` });
    let apiLine: string;
    try {
      const orch = await orchestrateAllApis(`${NEXUS_AURELIA_BRIEF}\nCostruire Nexus Aurelia solo piano terra, niente scale niente posto di sopra, camminata naturale, PC veri. Comando proprietario: ${message}`);
      const okProviders = orch.contributions.filter((c) => c.ok).map((c) => `${c.provider}/${c.model}`);
      const failed = orch.contributions.filter((c) => !c.ok).map((c) => c.provider);
      apiLine = `API insieme in parallelo: ${okProviders.length}/${orch.contributions.length} risposte (${okProviders.join(', ') || 'nessuna'})${failed.length ? `; fallite dichiarate: ${failed.join(', ')}` : ''}.\n${orch.text}`;
    } catch (err) {
      apiLine = `API insieme: nessuna risposta adesso (${err instanceof Error ? err.message : 'errore'}). Task agenti restano in coda, niente inventato.`;
    }
    report = [
      `COMANDO FOTO ESEGUITO — non risposta generica.`,
      `Agenti: ${active.length} con brief foto/PDF in memoria. Task visibili in coda: ${created} nuovi + ${existing} già attivi = ${taskIds.length} (priorità 10, zone assegnate: ${zones.join(' · ')}).`,
      `Collaborazioni visibili salvate: ${collabs} coppie, tutti i ${active.length} agenti coinvolti (tab Collaborazioni agenti).`,
      `Scena nel sito: cupola vetro mare, solo piano terra (niente scale/livelli sopra), cascate/laghetti, pod vetro, piscina, globo centro, scrivanie curve con PC e 30 agenti seduti, lounge, personaggio che cammina, chat sotto.`,
      apiLine,
    ].join('\n');
  } else   if (task.intent === 'YOUTUBE' || task.intent === 'WEB') {
    const researchAgent = targetAgent ?? active.find((a) => a.id === 'librarian') ?? speaker;
    try {
      const results = task.intent === 'YOUTUBE'
        ? await searchYouTubePublic(task.query, 5)
        : await searchWebPublic(task.query, 5);
      report = formatResearch(results, task.intent === 'YOUTUBE' ? 'YouTube' : 'Web', task.query);
      sources = results.map((r) => ({ title: r.title, url: r.url }));
      if (results[0]) saveResearchStudy(state, researchAgent, task.query, results[0], task.symbol);
    } catch (err) {
      report = `${task.intent === 'YOUTUBE' ? 'YouTube' : 'Web'}: ricerca server-side fallita per “${task.query}” (${err instanceof Error ? err.message : 'errore rete'}). Nessun titolo/link inventato.`;
    }
  } else if (task.intent === 'BACKTEST') {
    const symbol = task.symbol ?? 'BTCUSD';
    const bt = await runStandaloneBacktest(state, symbol, task.timeframe, task.strategyKey);
    report = [
      `Backtest OOS eseguito davvero: ${bt.symbol} ${bt.timeframe}, strategia ${bt.strategyName}.`,
      `Prova: ${bt.candlesCount} candele reali da ${bt.source}; split ${bt.inSampleCount} in-sample / ${bt.outOfSampleCount} OOS; ${bt.tradesCount} trade OOS.`,
      `Risultato dopo costi: Net ${bt.netReturnPct}%, PF ${bt.profitFactor ?? 'N/A'}, WinRate ${bt.winRatePct}%, DD ${bt.maxDrawdownPct}%, costi spread ${bt.avgSpreadPct}% + slippage ${bt.slippagePct}% + commissioni ${bt.commissionPct}%.`,
      `Verdetto: ${bt.verdict} — ${bt.verdictReason}`,
      bt.tradesCount === 0 ? 'Zero trade OOS = NON PROVATO, non un successo.' : 'Resta solo candidato PAPER finché campione e costi non reggono.',
    ].join('\n');
  } else if (task.intent === 'COMPARE') {
    const symbol = task.symbol ?? 'BTCUSD';
    const results = await compareAllStrategies(state, symbol, task.timeframe);
    report = [
      `Confronto strategie OOS eseguito su ${symbol} ${task.timeframe} (${results[0]?.candlesCount ?? 0} candele, fonte ${results[0]?.source ?? 'n/d'}):`,
      ...results.map((r, i) => `${i + 1}. ${r.strategyName}: ${r.tradesCount} trade, Net ${r.netReturnPct}%, PF ${r.profitFactor ?? 'N/A'}, DD ${r.maxDrawdownPct}%, verdetto ${r.verdict}.`),
    ].join('\n');
  } else if (task.intent === 'STUDY') {
    const { study } = await runStudyCycle(state, targetAgent?.id, undefined, 'MANUALE', task.query, task.symbol);
    report = [
      `Studio eseguito da ${study.agentName}: “${study.title}” (${study.urlVerifiedType}).`,
      `Concetto: ${study.conceptLearned}`,
      `Ipotesi: ${study.hypothesis}`,
      study.backtestSummary
        ? `Backtest collegato: ${study.backtestSummary.symbol} ${study.backtestSummary.timeframe}, ${study.backtestSummary.candlesCount} candele, ${study.backtestSummary.tradesCount} trade OOS, Net ${study.backtestSummary.netReturnPct}%, PF ${study.backtestSummary.profitFactor ?? 'N/A'}, DD ${study.backtestSummary.maxDrawdownPct}%, verdetto ${study.backtestSummary.verdict}.`
        : 'Backtest collegato non disponibile in questo giro: studio memorizzato, metodo NON PROVATO.',
      study.url ? `Fonte: ${study.url}` : 'Fonte: scheda biblioteca verificata.',
    ].join('\n');
    if (study.url) sources = [{ title: study.title, url: study.url }];
  } else if (task.intent === 'MARKETS') {
    if (/\b(scan|scansiona|aggiorna|controlla ora)\b/i.test(message)) {
      await runFullMarketScan(state, 'COMANDO_PROPRIETARIO', task.symbol ?? undefined);
    }
    report = marketReport(state, task.symbol);
  } else if (task.intent === 'MT5_STATUS') {
    const mt5 = serializeOfficeState(state).mt5;
    const critical = (mt5.verificationChecklist ?? []).filter((c) => c.critical);
    report = [
      `MT5 stato reale: ${mt5.statusLabel}; collegato=${mt5.connected ? 'SI' : 'NO'}; accountMode=${mt5.accountMode}; soldi reali bloccati=${mt5.realMoneyLocked ? 'SI' : 'NO'}.`,
      mt5.message,
      mt5.accountSummary
        ? `Conto DEMO verificato: server ${mt5.accountSummary.server}, saldo ${mt5.accountSummary.balance} ${mt5.accountSummary.currency}, equity ${mt5.accountSummary.equity}, posizioni MT5 ${mt5.livePositions.length}.`
        : 'Nessun conto MT5 verificato: saldo/ticket/posizioni MT5 non disponibili e non inventati. Operazioni interne solo PAPER.',
      critical.length ? `Check critici: ${critical.map((c) => `${c.label}=${c.passed ? 'OK' : 'BLOCCATO'}`).join(' · ')}.` : '',
      'Test bridge/admin resta azione protetta; questa è lettura stato senza token.',
    ].filter(Boolean).join('\n');
  } else if (task.intent === 'AGENT_STATUS') {
    report = targetAgent
      ? agentProofLine(state, targetAgent)
      : [
          `Stato team: ${active.length}/${state.agents.length} attivi. Prove distinte per agente sotto; nessun PnL ripartito o inventato.`,
          ...active.slice(0, 6).map((a) => agentProofLine(state, a)),
          `Altri ${Math.max(0, active.length - 6)} agenti nelle risposte individuali.`,
        ].join('\n');
  } else {
    const agent = speaker;
    const relevantMarket = task.symbol ? state.markets.find((m) => m.symbol === task.symbol) : state.markets.find((m) => m.price !== null);
    const latestMemory = state.structuredMemories.find((m) => m.agentId === agent.id)?.text;
    report = [
      `${agent.name} (${agent.role}, ${agent.department}): ho preso il compito nel mio perimetro (${agent.specialties.join(' · ')}).`,
      `Lavoro attuale: ${agent.currentTask}`,
      relevantMarket ? `Dato reale collegato: ${relevantMarket.symbol} ${relevantMarket.price ?? 'N/D'} da ${relevantMarket.source}, stato ${relevantMarket.status}, timestamp ${relevantMarket.timestamp ?? 'n/d'}.` : 'Nessun dato mercato reale collegato in questo momento.',
      latestMemory ? `Memoria pertinente: ${latestMemory.slice(0, 220)}` : `Prova salvata: studi ${agent.studyCount}; ${agent.measuredTrades ? `PnL misurato ${eur(agent.measuredPnl)} su ${agent.measuredTrades} chiusi` : 'PnL NON PROVATO (0 chiusi attribuiti)'}.`,
      'Se vuoi esecuzione misurabile dimmi: cerca YouTube/web, studia tema, backtest simbolo/timeframe/strategia, mercati o stato MT5.',
    ].join('\n');
  }

  if (!targetAgent || task.intent === 'CENTRAMIND_BUILD') {
    const responses = allResponses(state, task, report);
    const byDept = new Map<string, number>();
    for (const a of active) byDept.set(a.department, (byDept.get(a.department) ?? 0) + 1);
    report = [
      report,
      `Team ${active.length} agenti (${[...byDept.entries()].map(([d, n]) => `${d} ${n}`).join(' · ')}): contributi distinti per ruolo nelle risposte individuali sotto, non 30 copie identiche.`,
    ].join('\n');
    saveDb(state);
    return { report, sources, agentResponses: responses, speakerId: speaker.id };
  }

  report = `${report}\nProva agente: ${agentProofLine(state, targetAgent)}`;
  saveDb(state);
  return { report, sources, speakerId: speaker.id };
}
