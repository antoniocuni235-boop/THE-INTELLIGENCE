import { appendAgentMemory, appendAuditLog, saveDb, type PersistentDbState } from './db.js';
import { executeChatTask } from './chatTasks.js';
import type { Agent, AgentWorkKind, AgentWorkTask } from '../src/shared/types.js';

const EXTERNAL = /\b(invia email|manda email|pubblica|push github|deploy|compra|paga|ordina|mt5.*(apri|chiudi|ordine)|conto live|soldi reali)\b/i;
let processing = false;
const id = () => `work_${Date.now()}_${Math.random().toString(36).slice(2,8)}`;
function kindFor(agent:Agent, round:number):AgentWorkKind {
  const r=`${agent.department} ${agent.role}`.toLowerCase();
  const seq:AgentWorkKind[] = /mql5|ingegneria|execution/.test(r)?['CODICE','BACKTEST','REPORT','COLLABORAZIONE']
    :/biblioteca|ricerca/.test(r)?['YOUTUBE','WEB','MEMORIA','REPORT']
    :/quant|backtest|machine|pattern/.test(r)?['BACKTEST','CODICE','REPORT','COLLABORAZIONE']
    :/rischio|audit|governance/.test(r)?['REPORT','MEMORIA','MERCATI','COLLABORAZIONE']
    :['MERCATI','REPORT','MEMORIA','COLLABORAZIONE'];
  return seq[round%seq.length];
}
function titleFor(agent:Agent,kind:AgentWorkKind){
  const spec=agent.specialties[0]??agent.role;
  return {CODICE:`Codice ${spec}: guardie SL/TP e rischio`,REPORT:`Report ${spec} con prove`,YOUTUBE:`Ricerca YouTube ${spec}`,WEB:`Ricerca web ${spec}`,BACKTEST:`Backtest OOS ${spec}`,MERCATI:`Analisi mercati ${spec}`,MEMORIA:`Memoria e lezioni ${spec}`,COLLABORAZIONE:`Collaborazione ${spec}`,MT5_DEMO:'Verifica MT5 DEMO',ESTERNO:'Azione esterna'}[kind];
}
export function enqueueWorkTask(state:PersistentDbState, agent:Agent, kind:AgentWorkKind, input?:string, priority=5):AgentWorkTask {
  const text=(input||titleFor(agent,kind)).slice(0,500);
  const approvalRequired=kind==='ESTERNO'||EXTERNAL.test(text);
  const collaborators=state.agents.filter(a=>a.id!==agent.id&&!a.fired&&!a.poweredOff).slice(0,2).map(a=>a.id);
  const task:AgentWorkTask={id:id(),agentId:agent.id,agentName:agent.name,collaboratorIds:collaborators,kind,title:titleFor(agent,kind),input:text,
    status:approvalRequired?'BLOCCATO_APPROVAZIONE':'IN_CODA',priority,createdAt:new Date().toISOString(),startedAt:null,completedAt:null,
    output:approvalRequired?'Non eseguito: azione esterna/importante richiede approvazione proprietario Admin.':null,proof:[],sources:[],error:null,
    approvalRequired,approvalReason:approvalRequired?'Email/GitHub/pubblicazione/pagamento/ordine MT5/LIVE: solo proprietario.':null};
  state.workTasks.unshift(task); state.workTasks=state.workTasks.slice(0,500); return task;
}
export function seedWorkQueue(state:PersistentDbState){
  let added=0;
  for(const agent of state.agents.filter(a=>!a.fired&&!a.poweredOff)){
    if(state.workTasks.some(t=>t.agentId===agent.id&&(t.status==='IN_CODA'||t.status==='IN_CORSO'))) continue;
    const round=state.workTasks.filter(t=>t.agentId===agent.id&&t.status==='COMPLETATO').length;
    enqueueWorkTask(state,agent,kindFor(agent,round)); added++;
  }
  return added;
}
function internalOutput(state:PersistentDbState,agent:Agent,task:AgentWorkTask){
  const studies=state.studies.filter(s=>s.agentId===agent.id);
  const memories=state.structuredMemories.filter(m=>m.agentId===agent.id||m.category==='SHARED').slice(0,5);
  const markets=state.markets.filter(m=>m.price!==null).slice(0,5);
  if(task.kind==='CODICE') return {
    output:`// Bozza codice reale salvata nel task, NON deployata\n// ${agent.name} · ${agent.role}\ninput double MaxRiskPct=1.0; // hard cap server 2%\nbool Guard(double sl,double tp,double equity,double lossAtSl){\n  if(sl<=0||tp<=0) return false; // SL/TP obbligatori\n  if(equity<=0||lossAtSl>equity*MathMin(MaxRiskPct,2.0)/100) return false;\n  return true; // solo DEMO verificato, mai LIVE automatico\n}\nProva base: studi ${studies.length}, ultimo ${studies[0]?.title??'nessuno'}.`,
    proof:[`studi agente ${studies.length}`,`memorie pertinenti ${memories.length}`,'codice non deployato']};
  if(task.kind==='MEMORIA') return {output:memories.length?memories.map(m=>`- ${m.text}`).join('\n'):'Nessuna memoria pertinente salvata.',proof:[`memorie lette ${memories.length}`]};
  if(task.kind==='COLLABORAZIONE'){
    const peer=state.agents.find(a=>task.collaboratorIds.includes(a.id));
    const msg=`${agent.name} chiede revisione a ${peer?.name??'collega'}: task ${task.title}; prove studi ${studies.length}, PnL ${agent.measuredTrades?agent.measuredPnl+' €':'NON PROVATO'}.`;
    if(peer) state.agentDialogues.unshift({id:id(),timestamp:new Date().toISOString(),fromAgentId:agent.id,fromAgentName:agent.name,fromRole:agent.role,toAgentId:peer.id,toAgentName:peer.name,toRole:peer.role,topic:task.title,symbol:null,message:msg,reply:'Ricevuto: controllo prove, costi e rischio prima di approvare.',memorySaved:msg});
    return {output:msg,proof:[`collaboratore ${peer?.name??'n/d'}`,'dialogo salvato']};
  }
  return {output:`Report ${agent.name} (${agent.role})\nTask: ${agent.currentTask}\nStudi: ${studies.length}; ultimo: ${studies[0]?.title??'nessuno'}\nMercati reali: ${markets.map(m=>`${m.symbol} ${m.price} (${m.source})`).join('; ')||'DATA UNAVAILABLE'}\nPnL paper: ${agent.measuredTrades?`${agent.measuredPnl} € / ${agent.measuredTrades} chiusi`:'NON PROVATO · 0 chiusi'}\nMT5: separato, demo only, nessun ticket inventato.`,
    proof:[`studi ${studies.length}`,`mercati ${markets.length}`,`memorie ${memories.length}`]};
}
export async function processWorkQueue(state:PersistentDbState, maxTasks=2){
  if(processing||state.config.autoScanPaused) return 0;
  processing=true; let done=0;
  try{
    seedWorkQueue(state);
    const queue=state.workTasks.filter(t=>t.status==='IN_CODA').sort((a,b)=>b.priority-a.priority||a.createdAt.localeCompare(b.createdAt)).slice(0,maxTasks);
    for(const task of queue){
      const agent=state.agents.find(a=>a.id===task.agentId); if(!agent||agent.fired||agent.poweredOff){task.status='FALLITO';task.error='Agente non attivo';continue;}
      task.status='IN_CORSO'; task.startedAt=new Date().toISOString();
      agent.currentTask=task.title; agent.status=task.kind==='YOUTUBE'||task.kind==='WEB'?'studia':task.kind==='COLLABORAZIONE'?'riunione':'analizza'; agent.updatedAt=task.startedAt;
      try{
        let output:string,proof:string[]=[],sources:AgentWorkTask['sources']=[];
        if(['YOUTUBE','WEB','BACKTEST','MERCATI','MT5_DEMO'].includes(task.kind)){
          const intent=task.kind==='MT5_DEMO'?'MT5_STATUS':task.kind==='MERCATI'?'MARKETS':task.kind as 'YOUTUBE'|'WEB'|'BACKTEST';
          const message=task.kind==='BACKTEST'?`backtest BTCUSD 1h ${agent.specialties[0]??''}`:task.kind==='YOUTUBE'?`cerca YouTube ${agent.specialties[0]??agent.role} trading`:task.kind==='WEB'?`cerca web ${agent.specialties[0]??agent.role} trading`:task.input;
          const result=await executeChatTask({state,message,targetAgent:agent,task:{intent,query:agent.specialties[0]??agent.role,symbol:'BTCUSD',timeframe:'1h',strategyKey:'regime_adaptive_combo'}});
          output=result.report; sources=result.sources; proof=[`intent ${intent}`,`fonti ${sources.length}`,`studi totali ${state.studies.length}`];
        } else { const r=internalOutput(state,agent,task); output=r.output; proof=r.proof; }
        task.output=output.slice(0,8000); task.proof=proof; task.sources=sources; task.status='COMPLETATO'; task.completedAt=new Date().toISOString();
        agent.currentTask=`Completato: ${task.title}`; agent.updatedAt=task.completedAt;
        appendAgentMemory(state,agent.id,`Task ${task.kind} completato: ${task.title}. Prova: ${proof.join('; ')}`);
        appendAuditLog(state,{category:'SISTEMA',agentId:agent.id,agentName:`${agent.name} (${agent.role})`,message:`PC lavoro ${task.kind} completato: ${task.title}`,details:proof.join('; ')});
        done++;
      }catch(err){task.status='FALLITO';task.error=err instanceof Error?err.message:String(err);task.completedAt=new Date().toISOString();task.output='Task fallito, nessun risultato inventato.';}
    }
    seedWorkQueue(state); saveDb(state); return done;
  }finally{processing=false;}
}
