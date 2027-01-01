import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Search } from 'lucide-react';
import type { OfficeStateResponse } from '../shared/types';
import { buildGrandAgentRows, buildGrandHallTotals, formatRecordedSpan, type GrandAgentRow } from '../shared/grandHall';

type SortKey = 'activityCount'|'studies'|'backtests'|'decisions'|'measuredPnlEur'|'name';
const eur = (v:number) => `${v>=0?'+':''}${v.toFixed(2)} €`;
export function GrandAgentTable({state,onAgentClick}:{state:OfficeStateResponse;onAgentClick:(id:string)=>void}) {
  const rows = useMemo(()=>buildGrandAgentRows(state),[state]);
  const totals = useMemo(()=>buildGrandHallTotals(state,rows),[state,rows]);
  const [query,setQuery]=useState(''); const [dept,setDept]=useState('ALL'); const [sort,setSort]=useState<SortKey>('activityCount'); const [asc,setAsc]=useState(false);
  const departments = [...new Set(rows.map(r=>r.department))].sort();
  const visible = rows.filter(r=>(dept==='ALL'||r.department===dept)&&`${r.name} ${r.role} ${r.currentTask}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a,b)=>{const av=a[sort]??-Infinity,bv=b[sort]??-Infinity;const c=typeof av==='string'?av.localeCompare(String(bv)):Number(av)-Number(bv);return asc?c:-c;});
  const head=(label:string,key?:SortKey)=><th className="px-3 py-3 text-left font-semibold whitespace-nowrap">{key?<button className="inline-flex items-center gap-1 hover:text-amber-300" onClick={()=>{if(sort===key)setAsc(!asc);else{setSort(key);setAsc(false)}}}>{label}{sort===key?(asc?<ArrowUp size={13}/>:<ArrowDown size={13}/>):null}</button>:label}</th>;
  const cards:[string,string][]=[
    ['Agenti attivi',`${totals.activeAgents}/${totals.agents}`],['Attività registrate',String(totals.activityEvents)],
    ['Studi / Backtest',`${totals.studies} / ${totals.backtests}`],['Decisioni / Veti',`${totals.decisions} / ${totals.vetoes}`],
    ['Paper aperti / chiusi',`${totals.paperOpen} / ${totals.paperClosed}`],['PnL paper realizzato netto',eur(totals.realizedNetPnlEur)],
    ['PnL paper non realizzato netto',eur(totals.unrealizedNetPnlEur)],['PnL paper totale netto',eur(totals.totalNetPnlEur)],
    ['Costi paper',eur(-totals.costsEur)],['MT5 reale',totals.mt5Connected?`${totals.mt5RealTrades} posizioni`:'0 · NON COLLEGATO'],
  ];
  return <section className="overflow-hidden rounded-2xl border border-amber-500/30 bg-[#07111f] text-slate-100 shadow-2xl">
    <div className="bg-gradient-to-r from-[#07111f] via-[#102a4a] to-[#3a2a08] px-4 py-5 sm:px-6">
      <div className="text-[11px] font-bold tracking-[.25em] text-amber-300">NEXUS AURELIA · GRAND HALL</div>
      <h2 className="mt-1 text-2xl font-black sm:text-4xl">Tabella grande agenti</h2>
      <p className="mt-2 max-w-4xl text-sm text-slate-300">Lavoro registrato vero: studi, backtest, decisioni, dialoghi, risposte chat e audit. “Span registrato” è distanza tra prima e ultima attività salvata, non ore inventate. PnL agente solo se trade paper chiuso attribuito; altrimenti NON PROVATO.</p>
      <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-5">{cards.map(([k,v])=><div key={k} className="rounded-xl border border-white/10 bg-black/30 p-3"><div className="text-[11px] uppercase tracking-wide text-slate-400">{k}</div><div className={`mt-1 text-lg font-extrabold tabular-nums ${k.includes('MT5')?'text-amber-300':''}`}>{v}</div></div>)}</div>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <label className="flex flex-1 items-center gap-2 rounded-lg border border-white/15 bg-black/30 px-3 py-2"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cerca agente, ruolo, task…" className="w-full bg-transparent outline-none placeholder:text-slate-500"/></label>
        <select value={dept} onChange={e=>setDept(e.target.value)} className="rounded-lg border border-white/15 bg-[#0b1c31] px-3 py-2"><option value="ALL">Tutti reparti</option>{departments.map(d=><option key={d}>{d}</option>)}</select>
      </div>
    </div>
    <div className="max-h-[72dvh] overflow-auto">
      <table className="min-w-[1180px] w-full border-collapse text-sm">
        <thead className="sticky top-0 z-10 bg-[#0b1c31] text-slate-300 shadow"><tr>{head('Agente','name')}{head('Stato / Zona')}{head('Task attuale')}{head('Attività','activityCount')}{head('Span registrato')}{head('Studi','studies')}{head('Backtest','backtests')}{head('Decisioni / Veti','decisions')}{head('Dialoghi / Chat / Audit')}{head('Lavoro % / artefatti')}{head('Paper attribuiti')}{head('Profitto / Perdita paper','measuredPnlEur')}</tr></thead>
        <tbody>{visible.map((r:GrandAgentRow)=><tr key={r.agentId} onClick={()=>onAgentClick(r.agentId)} className="cursor-pointer border-t border-white/5 odd:bg-white/[.025] hover:bg-amber-400/10">
          <td className="px-3 py-3"><div className="font-bold text-white">{r.codeNumber} · {r.name}</div><div className="text-xs text-slate-400">{r.role} · {r.department}</div></td>
          <td className="px-3 py-3 whitespace-nowrap">{r.status}<div className="text-xs text-slate-400">{r.currentZone}</div></td>
          <td className="max-w-[300px] px-3 py-3 text-slate-200">{r.currentTask}</td>
          <td className="px-3 py-3 text-lg font-extrabold tabular-nums">{r.activityCount}</td>
          <td className="px-3 py-3 whitespace-nowrap tabular-nums">{formatRecordedSpan(r.recordedSpanMinutes)}<div className="text-xs text-slate-500">{r.lastActivityAt?new Date(r.lastActivityAt).toLocaleString('it-IT'):'nessuna attività'}</div></td>
          <td className="px-3 py-3 tabular-nums">{r.studies}</td><td className="px-3 py-3 tabular-nums">{r.backtests}</td>
          <td className="px-3 py-3 tabular-nums">{r.decisions} / {r.vetoes}</td>
          <td className="px-3 py-3 tabular-nums">{r.dialogues} / {r.chatReplies} / {r.auditEvents}</td>
          <td className="px-3 py-3 tabular-nums">{(()=>{const w=(state.workTasks??[]).filter(t=>t.agentId===r.agentId);const cur=w.find(t=>t.status==='IN_CORSO')??w[0];const pct=cur?.progressPct??(cur?.status==='COMPLETATO'?100:0);return <div><div>{r.workCompleted} fatti · {r.workQueued} coda · {w.filter(t=>t.artifact).length} artefatti</div><div className="mt-1 h-2 w-36 rounded bg-white/10"><div className="h-full rounded bg-amber-400" style={{width:`${pct}%`}}/></div><div className="text-xs text-amber-300">{cur?`${cur.status} ${pct}% · ${cur.phase??''}`:'—'}</div><div className="max-w-[280px] text-xs text-slate-400">{cur?.title??r.latestWork}</div>{cur?.blockedReason&&<div className="max-w-[280px] text-xs text-red-300">Bloccato: {cur.blockedReason}</div>}{cur?.artifact&&<details><summary className="cursor-pointer text-xs text-sky-300">Output {cur.artifact.kind}</summary><pre className="max-h-40 max-w-[360px] overflow-auto whitespace-pre-wrap text-xs">{cur.artifact.content}</pre></details>}{cur?.sources?.map(src=><div key={src.url}><a className="text-xs text-sky-300 underline" href={src.url} target="_blank" rel="noreferrer" onClick={e=>e.stopPropagation()}>{src.title}</a></div>)}</div>})()}</td><td className="px-3 py-3 tabular-nums">{r.paperTradesAttributed} chiusi</td>
          <td className={`px-3 py-3 font-bold whitespace-nowrap ${r.measuredPnlEur===null?'text-amber-300':r.measuredPnlEur>=0?'text-emerald-300':'text-red-300'}`}>{r.pnlLabel}</td>
        </tr>)}</tbody>
      </table>
      {visible.length===0&&<div className="p-8 text-center text-slate-400">Nessun agente con questi filtri.</div>}
    </div>
    <div className="border-t border-white/10 px-4 py-3 text-xs text-slate-400">Click agente: torna in Ufficio, camera focus e chat destinatario selezionato. MT5 reale separato: {totals.mt5Status}, operazioni reali {totals.mt5Connected?totals.mt5RealTrades:0}.</div>
  </section>;
}
