import { appendAgentMemory, appendAuditLog, saveDb, type PersistentDbState } from './db';
import { executeChatTask } from './chatTasks';
import type { Agent, AgentWorkKind, AgentWorkTask } from '../src/shared/types';

const EXTERNAL = /\b(invia email|manda email|pubblica|push github|deploy|compra|paga|ordina|mt5.*(apri|chiudi|ordine)|conto live|soldi reali)\b/i;
let processing = false; let rerunRequested = false;
const id = () => `work_${Date.now()}_${Math.random().toString(36).slice(2,8)}`;
const now = () => new Date().toISOString();
const taskLog=(task:AgentWorkTask,event:string,detail:string)=>{task.log=[...(task.log??[]),{timestamp:now(),event,detail}].slice(-80);};

// Task "aperti": non terminali. COMPLETATO/FALLITO possono essere ri-accodati (retry/nuovo giro).
const OPEN_STATUSES=new Set<AgentWorkTask['status']>(['IN_CODA','IN_CORSO','BLOCCATO_APPROVAZIONE']);
const normalizeInput=(input:string)=>input.trim().replace(/\s+/g,' ').toLowerCase();
export const openTaskKey=(t:Pick<AgentWorkTask,'agentId'|'kind'|'input'>)=>`${t.agentId}|${t.kind}|${normalizeInput(t.input??'')}`;
// Tra duplicati aperti vince chi è più avanti (IN_CORSO > IN_CODA > BLOCCATO), poi priorità, poi il più vecchio (originale).
const openRank=(t:AgentWorkTask)=>t.status==='IN_CORSO'?3:t.status==='IN_CODA'?2:1;
const betterOpen=(a:AgentWorkTask,b:AgentWorkTask)=>
  openRank(b)-openRank(a)||b.priority-a.priority||a.createdAt.localeCompare(b.createdAt);
/** Rimuove duplicati aperti stesso agente+kind+input già presenti in stato. Ritorna quanti rimossi. */
export function dedupeOpenWorkTasks(state:PersistentDbState):number{
  const keepers=new Map<string,AgentWorkTask>(); const removedPerKeeper=new Map<AgentWorkTask,number>();
  for(const t of state.workTasks){
    if(!OPEN_STATUSES.has(t.status)) continue;
    const key=openTaskKey(t); const existing=keepers.get(key);
    if(!existing){keepers.set(key,t);continue;}
    const winner=betterOpen(existing,t)<=0?existing:t; const loser=winner===existing?t:existing;
    keepers.set(key,winner); removedPerKeeper.set(winner,(removedPerKeeper.get(winner)??0)+(removedPerKeeper.get(loser)??0)+1);
    if(loser!==winner) removedPerKeeper.delete(loser);
  }
  const removed=[...removedPerKeeper.values()].reduce((n,x)=>n+x,0);
  if(!removed) return 0;
  const keep=new Set(keepers.values());
  state.workTasks=state.workTasks.filter(t=>!OPEN_STATUSES.has(t.status)||keep.has(t));
  for(const [keeper,count] of removedPerKeeper)
    taskLog(keeper,'DEDUPE',`Rimossi ${count} duplicati aperti stesso agente+kind+input`);
  return removed;
}

function kindFor(agent:Agent, round:number):AgentWorkKind {
  const r=`${agent.department} ${agent.role}`.toLowerCase();
  const seq:AgentWorkKind[] = /mql5|ingegneria|execution|software|database/.test(r)?['CODICE','BACKTEST','REPORT','COLLABORAZIONE','WEB']
    :/biblioteca|ricerca|research/.test(r)?['YOUTUBE','WEB','BACKTEST','MEMORIA','REPORT']
    :/quant|backtest|machine|deep|pattern|statist/.test(r)?['BACKTEST','CODICE','WEB','REPORT','COLLABORAZIONE']
    :/rischio|audit|governance|cyber/.test(r)?['REPORT','BACKTEST','MEMORIA','MERCATI','COLLABORAZIONE']
    :['MERCATI','BACKTEST','WEB','REPORT','COLLABORAZIONE'];
  return seq[round%seq.length];
}
// Missioni difficili, multi-fase, con artefatto verificabile obbligatorio.
function missionFor(agent:Agent,kind:AgentWorkKind,round:number){
  const spec=agent.specialties[round%Math.max(1,agent.specialties.length)]??agent.role;
  const hard:Record<AgentWorkKind,string> = {
    CODICE:`Codice difficile ${spec}: modulo guardie rischio/SL/TP + test casi limite`,
    REPORT:`Audit difficile ${spec}: prove, costi, errori, decisione motivata`,
    YOUTUBE:`Ricerca YouTube difficile ${spec}: fonte reale, ipotesi falsificabile, piano OOS`,
    WEB:`Ricerca web difficile ${spec}: fonti reali, confronto, ipotesi testabile`,
    BACKTEST:`Backtest difficile ${spec}: OOS, costi, PF/DD, verdict NON PROVATO se debole`,
    MERCATI:`Analisi mercati difficile ${spec}: prezzi reali, regime, rischio, nessun ordine inventato`,
    MEMORIA:`Memoria difficile ${spec}: lezioni, errori ripetuti, regole operative salvate`,
    COLLABORAZIONE:`Revisione incrociata difficile ${spec}: collega, veto/prova, decisione registrata`,
    MT5_DEMO:'Verifica MT5 DEMO: bridge/conto/ticket solo se reali',
    ESTERNO:'Azione esterna (approvazione proprietario)'};
  return hard[kind];
}
export function enqueueWorkTask(state:PersistentDbState, agent:Agent, kind:AgentWorkKind, input?:string, priority=5):AgentWorkTask {
  const round=state.workTasks.filter(t=>t.agentId===agent.id).length;
  const title=input?input.slice(0,180):missionFor(agent,kind,round);
  const text=(input||`${title}. Fasi: 1 dati reali 2 analisi 3 artefatto verificabile 4 memoria/audit. Vietato inventare risultati.`).slice(0,800);
  // Niente duplicati aperti stesso agente+kind+input: ritorna quello esistente (priorità alzata se richiesta più alta).
  dedupeOpenWorkTasks(state);
  const duplicate=state.workTasks.find(t=>OPEN_STATUSES.has(t.status)&&openTaskKey(t)===openTaskKey({agentId:agent.id,kind,input:text}));
  if(duplicate){
    if(priority>duplicate.priority){duplicate.priority=priority;taskLog(duplicate,'DEDUPE',`Richiesta duplicata: priorità alzata a ${priority}, nessun nuovo task`);}
    return duplicate;
  }
  const approvalRequired=kind==='ESTERNO'||EXTERNAL.test(text);
  const collaborators=state.agents.filter(a=>a.id!==agent.id&&!a.fired&&!a.poweredOff).slice(0,2).map(a=>a.id);
  const task:AgentWorkTask={id:id(),agentId:agent.id,agentName:agent.name,collaboratorIds:collaborators,kind,title,input:text,
    status:approvalRequired?'BLOCCATO_APPROVAZIONE':'IN_CODA',priority,createdAt:now(),startedAt:null,completedAt:null,
    output:approvalRequired?'Non eseguito: azione esterna/importante richiede approvazione proprietario Admin.':null,proof:[],sources:[],error:null,
    approvalRequired,approvalReason:approvalRequired?'Email/GitHub/pubblicazione/pagamento/ordine MT5/LIVE: solo proprietario.':null,
    progressPct:approvalRequired?0:5,phase:approvalRequired?'Bloccato: approvazione proprietario':'In coda persistente',updatedAt:now(),attempts:0,
    blockedReason:approvalRequired?'Azione esterna/importante: serve approvazione proprietario Admin.':null,artifact:null,dependencies:collaborators.map(id=>`collaboratore:${id}`),log:[{timestamp:now(),event:approvalRequired?'BLOCCATO':'CREATO',detail:approvalRequired?'Approvazione proprietario richiesta':'Task persistente in coda'}]};
  state.workTasks.unshift(task); state.workTasks=state.workTasks.slice(0,1000); return task;
}
export function seedWorkQueue(state:PersistentDbState){
  dedupeOpenWorkTasks(state);
  let added=0;
  const enqueueCounted=(agent:Agent,kind:AgentWorkKind,priority:number)=>{
    const before=state.workTasks.length; enqueueWorkTask(state,agent,kind,undefined,priority);
    if(state.workTasks.length>before) added++; // duplicato aperto: nessun nuovo task, non contato
  };
  for(const agent of state.agents.filter(a=>!a.fired&&!a.poweredOff)){
    const open=state.workTasks.filter(t=>t.agentId===agent.id&&(t.status==='IN_CODA'||t.status==='IN_CORSO')).length;
    if(open>=2) continue; // sempre lavoro pronto: corrente + prossimo
    const round=state.workTasks.filter(t=>t.agentId===agent.id&&t.status==='COMPLETATO').length+open;
    enqueueCounted(agent,kindFor(agent,round),6);
    if(open===0) enqueueCounted(agent,kindFor(agent,round+1),5);
  }
  return added;
}
function setProgress(state:PersistentDbState,task:AgentWorkTask,pct:number,phase:string){
  task.progressPct=Math.max(0,Math.min(100,Math.round(pct))); task.phase=phase; task.updatedAt=now(); taskLog(task,'PROGRESSO',`${task.progressPct}% · ${phase}`); saveDb(state);
}
function internalOutput(state:PersistentDbState,agent:Agent,task:AgentWorkTask){
  const studies=state.studies.filter(s=>s.agentId===agent.id);
  const memories=state.structuredMemories.filter(m=>m.agentId===agent.id||m.category==='SHARED').slice(0,8);
  const markets=state.markets.filter(m=>m.price!==null).slice(0,8);
  const decisions=state.decisions.slice(0,5);
  if(task.kind==='CODICE') return {
    output:`// Artefatto codice salvato nel task, NON deployato (deploy = approvazione)\n// ${agent.name} · ${agent.role} · ${task.title}\ninput double MaxRiskPct=1.0; // hard cap server 2%\nbool Guard(double sl,double tp,double equity,double lossAtSl,double spreadPts,double maxSpreadPts){\n  if(sl<=0||tp<=0) return false; // SL/TP obbligatori\n  if(equity<=0||lossAtSl>equity*MathMin(MaxRiskPct,2.0)/100) return false;\n  if(spreadPts>maxSpreadPts) return false;\n  return true; // solo DEMO verificato, mai LIVE automatico\n}\n// Casi limite da testare: SL=0, equity=0, loss>2%, spread alto, duplicato simbolo.\nProva base: studi ${studies.length}, ultimo ${studies[0]?.title??'nessuno'}, mercati reali ${markets.length}.`,
    proof:[`studi agente ${studies.length}`,`memorie pertinenti ${memories.length}`,'codice artefatto salvato, non deployato']};
  if(task.kind==='MEMORIA') return {output:memories.length?`Lezioni/memorie verificate (${memories.length}):\n${memories.map(m=>`- ${m.text}`).join('\n')}\nRegola: nessuna strategia promossa senza OOS+costi+PAPER.`:'Nessuna memoria pertinente salvata: NON PROVATO, da costruire con studio reale.',proof:[`memorie lette ${memories.length}`,'artefatto memoria salvato']};
  if(task.kind==='COLLABORAZIONE'){
    const peer=state.agents.find(a=>task.collaboratorIds.includes(a.id));
    const msg=`${agent.name} chiede revisione difficile a ${peer?.name??'collega'}: ${task.title}; studi ${studies.length}, decisioni recenti ${decisions.length}, PnL ${agent.measuredTrades?agent.measuredPnl+' €':'NON PROVATO'}. Richiesta: veto motivato o prova mancante.`;
    if(peer) state.agentDialogues.unshift({id:id(),timestamp:now(),fromAgentId:agent.id,fromAgentName:agent.name,fromRole:agent.role,toAgentId:peer.id,toAgentName:peer.name,toRole:peer.role,topic:task.title,symbol:null,message:msg,reply:'Ricevuto: controllo prove, costi, OOS e rischio prima di approvare. Senza prova resta NON PROVATO.',memorySaved:msg});
    return {output:msg,proof:[`collaboratore ${peer?.name??'n/d'}`,'dialogo salvato in memoria/audit']};
  }
  return {output:`Audit ${agent.name} (${agent.role})\nMissione: ${task.title}\nInput: ${task.input}\nStudi: ${studies.length}; ultimo: ${studies[0]?.title??'nessuno'}\nDecisioni/veti recenti: ${decisions.map(d=>`${d.symbol} ${d.action}`).join('; ')||'nessuna'}\nMercati reali: ${markets.map(m=>`${m.symbol} ${m.price} (${m.source} ${m.timestamp??''})`).join('; ')||'DATA UNAVAILABLE'}\nPnL paper: ${agent.measuredTrades?`${agent.measuredPnl} € / ${agent.measuredTrades} chiusi`:'NON PROVATO · 0 chiusi'}\nVerdict: ${studies.length&&markets.length?'dati presenti, strategia NON promossa senza OOS+costi+PAPER':'NON PROVATO: prove insufficienti'}. MT5 separato demo only, nessun ticket inventato.`,
    proof:[`studi ${studies.length}`,`mercati reali ${markets.length}`,`memorie ${memories.length}`,`decisioni ${decisions.length}`]};
}
const artifactKind=(k:AgentWorkKind):NonNullable<AgentWorkTask['artifact']>['kind']=>k==='CODICE'?'CODICE':k==='BACKTEST'?'BACKTEST':k==='YOUTUBE'||k==='WEB'?'RICERCA':k==='MEMORIA'?'MEMORIA':k==='COLLABORAZIONE'?'COLLABORAZIONE':k==='MERCATI'?'MERCATI':k==='MT5_DEMO'?'MT5':'REPORT';

async function runOne(state:PersistentDbState,task:AgentWorkTask):Promise<boolean>{
  const agent=state.agents.find(a=>a.id===task.agentId);
  if(!agent||agent.fired||agent.poweredOff){task.status='FALLITO';task.error='Agente non attivo';task.blockedReason='Agente licenziato/spento: task non eseguibile.';task.progressPct=0;task.phase='Bloccato';task.completedAt=now();task.updatedAt=now();return false;}
  task.status='IN_CORSO'; task.startedAt=task.startedAt??now(); task.attempts=(task.attempts??0)+1;
  agent.currentTask=task.title; agent.status=task.kind==='YOUTUBE'||task.kind==='WEB'?'studia':task.kind==='COLLABORAZIONE'?'riunione':'analizza'; agent.updatedAt=now();
  setProgress(state,task,20,'Fase 1/4 dati reali e memoria');
  try{
    let output:string,proof:string[]=[],sources:AgentWorkTask['sources']=[];
    setProgress(state,task,45,'Fase 2/4 esecuzione difficile');
    if(['YOUTUBE','WEB','BACKTEST','MERCATI','MT5_DEMO'].includes(task.kind)){
      const intent=task.kind==='MT5_DEMO'?'MT5_STATUS':task.kind==='MERCATI'?'MARKETS':task.kind as 'YOUTUBE'|'WEB'|'BACKTEST';
      const message=task.kind==='BACKTEST'?`backtest BTCUSD 1h ${agent.specialties[0]??''} OOS costi`:task.kind==='YOUTUBE'?`cerca YouTube ${agent.specialties[0]??agent.role} trading`:task.kind==='WEB'?`cerca web ${agent.specialties[0]??agent.role} trading`:task.input;
      const result=await executeChatTask({state,message,targetAgent:agent,task:{intent,query:agent.specialties[0]??agent.role,symbol:'BTCUSD',timeframe:'1h',strategyKey:'regime_adaptive_combo'}});
      output=result.report; sources=result.sources; proof=[`intent ${intent}`,`fonti reali ${sources.length}`,`studi totali ${state.studies.length}`];
      if((task.kind==='YOUTUBE'||task.kind==='WEB')&&sources.length===0) proof.push('nessuna fonte verificabile: dichiarato, non inventato');
    } else { const r=internalOutput(state,agent,task); output=r.output; proof=r.proof; }
    setProgress(state,task,80,'Fase 3/4 artefatto e prove');
    task.output=output.slice(0,12000); task.proof=proof; task.sources=sources;
    task.artifact={kind:artifactKind(task.kind),title:task.title,content:task.output,url:sources[0]?.url??null};
    task.status='COMPLETATO'; task.completedAt=now(); task.blockedReason=null; task.error=null;
    setProgress(state,task,100,'Fase 4/4 completato: artefatto salvato');
    agent.currentTask=`Completato: ${task.title}`; agent.updatedAt=task.completedAt;
    taskLog(task,'COMPLETATO',`Artefatto ${task.artifact.kind} apribile in Operazioni`);
    appendAgentMemory(state,agent.id,`Task ${task.kind} completato: ${task.title}. Artefatto ${task.artifact.kind}. Prova: ${proof.join('; ')}`);
    appendAuditLog(state,{category:'SISTEMA',agentId:agent.id,agentName:`${agent.name} (${agent.role})`,message:`Lavoro ${task.kind} completato 100%: ${task.title}`,details:proof.join('; ')});
    return true;
  }catch(err){
    task.status='FALLITO';task.error=err instanceof Error?err.message:String(err);task.completedAt=now();task.updatedAt=now();
    task.blockedReason=`Errore reale: ${task.error}`;task.phase='Fallito: motivo salvato';task.progressPct=Math.min(task.progressPct??0,80);
    task.output='Task fallito, nessun risultato inventato. Motivo in blockedReason/error.'; taskLog(task,'FALLITO',task.error);
    appendAuditLog(state,{category:'SISTEMA',agentId:agent.id,agentName:`${agent.name} (${agent.role})`,message:`Lavoro ${task.kind} fallito: ${task.title}`,details:task.error});
    return false;
  }
}
export async function processWorkQueue(state:PersistentDbState, maxTasks=6){
  if(state.config.autoScanPaused) return 0;
  if(processing){ rerunRequested=true; return 0; }
  processing=true;
  try{
    // Riprendi task rimasti IN_CORSO dopo restart: tornano in coda, non persi.
    for(const t of state.workTasks) if(t.status==='IN_CORSO'&&(Date.now()-Date.parse(t.updatedAt??t.startedAt??t.createdAt)>180_000)){t.status='IN_CODA';t.phase='Ripreso dopo restart/interruzione';t.progressPct=10;t.updatedAt=now();}
    seedWorkQueue(state);
    const queue=state.workTasks.filter(t=>t.status==='IN_CODA').sort((a,b)=>b.priority-a.priority||a.createdAt.localeCompare(b.createdAt)).slice(0,Math.max(1,maxTasks));
    const results=await Promise.all(queue.map(t=>runOne(state,t)));
    seedWorkQueue(state); saveDb(state); return results.filter(Boolean).length;
  }finally{processing=false; if(rerunRequested){rerunRequested=false; void processWorkQueue(state,maxTasks);}}
}
export function workQueueSummary(state:PersistentDbState){
  const c=(s:AgentWorkTask['status'])=>state.workTasks.filter(t=>t.status===s).length;
  return {total:state.workTasks.length,queued:c('IN_CODA'),running:c('IN_CORSO'),completed:c('COMPLETATO'),failed:c('FALLITO'),blocked:c('BLOCCATO_APPROVAZIONE'),
    artifacts:state.workTasks.filter(t=>t.artifact).length,
    avgProgressPct:state.workTasks.length?Math.round(state.workTasks.reduce((n,t)=>n+(t.progressPct??(t.status==='COMPLETATO'?100:0)),0)/state.workTasks.length):0};
}
