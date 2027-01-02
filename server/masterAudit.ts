import type { PersistentDbState } from './db';
import { researchConnectorStatus } from './researchConnectors';
export interface AuditRow { component: string; status: string; test: string; result: string; problem: string; solution: string }
export function memoryLevels(state: PersistentDbState) {
  const by = (c: string) => state.structuredMemories.filter(m => m.category === c).length;
  return {
    shortTerm: { tasksRunning: state.workTasks.filter(t => t.status === 'IN_CORSO').length, queued: state.workTasks.filter(t => t.status === 'IN_CODA').length },
    episodic: by('EPISODIC') + state.agentDialogues.length + state.decisions.length,
    semantic: by('SEMANTIC') + state.studies.length,
    procedural: by('PROCEDURAL'), strategy: by('STRATEGY'), errors: by('ERROR'),
    shared: state.structuredMemories.filter(m => m.agentId === 'SHARED' || m.category === 'SHARED').length,
    individualAgentsWithMemory: new Set(state.structuredMemories.map(m => m.agentId).filter(id => id !== 'SHARED')).size,
    retrieval: 'BM25 attivo + archivio PostgreSQL full-text/summaries quando DATABASE_URL configurato; vettoriale esterno NON dichiarato senza provider embedding configurato',
  };
}
export function premiumRewards(state: PersistentDbState) {
  // Ricompense solo da lavoro verificato: artefatti completati, studi, dialoghi.
  // Mai da PnL non verificato; PnL conta solo chiuso misurato e non basta da solo.
  return state.agents.filter(a => !a.fired && !a.poweredOff).map(agent => {
    const artifacts = state.workTasks.filter(t => t.agentId === agent.id && t.status === 'COMPLETATO' && t.artifact).length;
    const dialogues = state.agentDialogues.filter(d => d.fromAgentId === agent.id || d.toAgentId === agent.id).length;
    const points = artifacts * 10 + agent.studyCount * 3 + Math.min(dialogues, 20);
    return { agentId: agent.id, agentName: agent.name, artifacts, studies: agent.studyCount, dialogues, points,
      loungeEligible: points >= 60, basis: 'artefatti completati + studi + collaborazioni registrate; PnL escluso dal punteggio' };
  }).sort((a,b) => b.points - a.points);
}
export function riskPolicy(state: PersistentDbState) {
  const requested = state.pendingRiskConfirmation?.requestedRiskPct ?? state.config.paperSimulationRiskPct ?? 1;
  return {
    requestedRiskPct: requested,
    paperAuthorizedRiskPct: state.config.paperSimulationRiskPct ?? 1,
    mt5DemoAuthorizedRiskPct: Math.min(2, state.config.maxRiskPerTradePct),
    hardCapMt5DemoPct: 2, liveAuthorized: false, realMoneyLocked: true,
    extremeWarning: requested > 2 ? 'Valore estremo: ammesso solo simulazione PAPER dopo conferma esplicita; MT5 DEMO resta max 2%, LIVE bloccato.' : null,
    guards: ['SL/TP obbligatori', 'spread/volume/margine/duplicati controllati bridge', 'kill switch', 'daily stop', 'solo ACCOUNT_TRADE_MODE_DEMO', 'nessuna garanzia profitto'],
  };
}
export function masterAuditRows(state: PersistentDbState, opts: { providersConfigured: number; providersTotal: number; providerTests: number; mt5Connected: boolean; persistenceMode: string }): AuditRow[] {
  const tasks = state.workTasks; const completed = tasks.filter(t => t.status === 'COMPLETATO');
  const completedWithArtifact = completed.filter(t => t.artifact && t.output);
  const research = researchConnectorStatus();
  const rewards = premiumRewards(state);
  const row = (component: string, status: string, test: string, result: string, problem: string, solution: string): AuditRow => ({ component, status, test, result, problem, solution });
  return [
    row('Mondo 3D Nexus Aurelia','PARZIALMENTE FUNZIONANTE','Scena Three.js solo piano terra: cupola/mare, niente scale/balconi/livelli sopra, cascate, laghetti, piscina, globo, pod, sale, biblioteca/academy, lounge/cinema/bar/server','Ambiente navigabile WASD/joystick con collisioni, quota sempre 0 piano terra; conteggi in scena balconi 0 scale 0','WebGL procedurale, non fotorealismo Unreal/MetaHuman né identico alla foto','Package Unreal5/Blender/MetaHuman/Substance/Houdini separato su PC GPU; web resta Three.js ottimizzato LOD'),
    row('30 agenti AI','FUNZIONANTE', 'Roster/stato/task/collaborazioni persistenti', `${state.agents.length} agenti, ${state.agentDialogues.length} dialoghi, task corrente da coda reale`, 'Movimento 3D principale seduto ai PC; non 30 corpi autonomi fotorealistici', 'Stato/monitor/task sincronizzati; animazioni lavoro/pausa da stato, Unreal per corpi avanzati'),
    row('Modelli AI NVIDIA/Gemini/team', opts.providersConfigured ? 'PARZIALMENTE FUNZIONANTE' : 'CONFIGURAZIONE NECESSARIA', 'Health provider + test chiamata Admin con latenza/errori', `${opts.providersConfigured}/${opts.providersTotal} configurati, ${opts.providerTests} test registrati in processo`, 'Provider senza chiave non lavorano; test non persistiti oltre restart', 'Chiavi solo env Render; POST /api/ai/providers/test Admin; modelli env override'),
    row('Memoria livelli + RAG','FUNZIONANTE','Conteggi episodic/semantic/procedural/shared/individual + BM25/archive', JSON.stringify(memoryLevels(state)), 'Ricerca vettoriale esterna non attiva senza embedding provider', 'BM25+PostgreSQL full-text ora; aggiungere embedding solo con chiave/provider reale'),
    row('Computer/monitor agenti','PARZIALMENTE FUNZIONANTE','Monitor centrale task/output/stato/modello/mercato reale; click agente dettaglio', '30 workstation multi-monitor con accessori e stato luce', 'Non desktop remoto reale per agente', 'Strumenti backend reali per task; cloud computer solo sessioni autorizzate/registrate'),
    row('Ricerca continua', research.youtube && research.web ? 'FUNZIONANTE' : 'PARZIALMENTE FUNZIONANTE', 'GitHub/arXiv/Wikipedia pubblici; YouTube/Web con chiave', JSON.stringify(research), 'YouTube/Web richiedono chiavi; trascrizioni/libri solo accessibili legalmente', 'Impostare YOUTUBE_API_KEY e BRAVE/TAVILY sul server'),
    row('Collaborazione','FUNZIONANTE','Dialoghi/task collaboratori/audit persistenti', `${state.agentDialogues.length} dialoghi, ${tasks.filter(t=>t.collaboratorIds.length).length} task con collaboratori`, 'Qualità dipende provider configurati', 'Orchestrazione parallela + revisione incrociata in coda'),
    row('MT5 bridge', opts.mt5Connected ? 'FUNZIONANTE DEMO' : 'NON COLLEGATO', 'Heartbeat bridge + ACCOUNT_TRADE_MODE_DEMO', opts.mt5Connected ? 'Bridge DEMO verificato' : 'Nessun heartbeat valido; PAPER interno separato', 'Serve Windows/VPS con MT5 DEMO aperto', 'Seguire mt5/README.md: bridge Python, token, tunnel HTTPS, test DEMO, mai LIVE automatico'),
    row('Rischio proprietario','FUNZIONANTE','Richiesto vs autorizzato PAPER/DEMO/LIVE', JSON.stringify(riskPolicy(state)), 'Valori >2% solo PAPER simulazione', 'Conferma esplicita Admin; hard cap DEMO 2%, LIVE bloccato'),
    row('Task/artefatti', completed.length === completedWithArtifact.length ? 'FUNZIONANTE' : 'PARZIALMENTE FUNZIONANTE', 'ID/agente/date/%/log/dipendenze/output/artefatto/bloccati', `${tasks.length} task, ${completed.length} completati, ${completedWithArtifact.length} con artefatto apribile, ${tasks.filter(t=>t.status==='BLOCCATO_APPROVAZIONE').length} bloccati`, completed.length-completedWithArtifact.length ? 'Completati storici senza artefatto da migrare/ri-eseguire' : 'Nessuno', 'Operazioni espande output/log/artefatto; nuovi completamenti richiedono artefatto'),
    row('5 pagine + chat','FUNZIONANTE','Ufficio/Mercati/Biblioteca/Operazioni/MT5 & Regole + Tabella extra + chat sotto','Pagine mantenute, chat crea task/comandi registrati','Qualità risposta dipende provider','Comandi naturali instradati a task/backtest/ricerca/stato MT5'),
    row('Premium rewards','FUNZIONANTE','Punti solo artefatti/studi/collaborazioni', `${rewards.filter(r=>r.loungeEligible).length}/30 lounge eligible, top ${rewards[0]?.points ?? 0} punti`, 'Ricompense virtuali', 'Mai PnL non verificato come base'),
    row('Deploy/DB/queue','PARZIALMENTE FUNZIONANTE','Health persistence/workQueue/backend', `persistence=${opts.persistenceMode}, queue=${tasks.length}`, 'Render Free può dormire; Vercel frontend usa backend Render permanente', 'Keepalive + Neon backup; monitorare storage/migrazione'),
    row('GitHub/README/test','FUNZIONANTE','Repo, CI lint/test/build, docs/PDF report','Codice organizzato, segreti fuori repo, report tabella componente','Push/deploy eseguiti dal parent/browser, non da questo modulo','Commit dopo test; URL live verificati separatamente'),
  ];
}
