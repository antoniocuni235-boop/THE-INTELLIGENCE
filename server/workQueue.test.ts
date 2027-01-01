import test from 'node:test'; import assert from 'node:assert/strict';
import { createEmptyState } from './db'; import { dedupeOpenWorkTasks, enqueueWorkTask, processWorkQueue, seedWorkQueue, workQueueSummary } from './workQueue';
test('coda persistente difficile: 30 agenti, % artefatti, esterno bloccato motivo', async()=>{
 const s=createEmptyState(); assert.equal(seedWorkQueue(s),60); assert.equal(s.workTasks.length,60);
 assert.ok(s.workTasks.every(t=>t.progressPct!==undefined&&t.phase&&/difficile|Verifica/.test(t.title)));
 const ext=enqueueWorkTask(s,s.agents[0],'ESTERNO','invia email e push github');
 assert.equal(ext.status,'BLOCCATO_APPROVAZIONE'); assert.ok(ext.blockedReason);
 s.workTasks.forEach(t=>{if(t.status==='IN_CODA')t.kind='REPORT'});
 assert.equal(await processWorkQueue(s,6),6);
 const done=s.workTasks.filter(t=>t.status==='COMPLETATO');
 assert.equal(done.length,6); assert.ok(done.every(t=>t.output&&t.proof.length&&t.progressPct===100&&t.artifact?.content));
 const sum=workQueueSummary(s); assert.equal(sum.completed,6); assert.ok(sum.artifacts>=6); assert.ok(sum.queued>0);
});
test('task IN_CORSO vecchio ripreso dopo restart', async()=>{
 const s=createEmptyState(); seedWorkQueue(s);
 const t=s.workTasks.find(x=>x.status==='IN_CODA')!; t.kind='REPORT'; t.status='IN_CORSO'; t.updatedAt=new Date(Date.now()-600000).toISOString(); t.priority=99;
 s.workTasks.forEach(x=>{if(x!==t&&x.status==='IN_CODA')x.kind='REPORT'});
 assert.ok(await processWorkQueue(s,1)>=1); assert.equal(t.status,'COMPLETATO'); assert.equal(t.progressPct,100);
});
test('dedupe aperti agente+kind+input: stesso task, priorità alzata, terminale ri-accodabile',()=>{
 const s=createEmptyState(); const [a,b]=s.agents;
 const first=enqueueWorkTask(s,a,'REPORT','Analisi  BTC costi',5);
 const dup=enqueueWorkTask(s,a,'REPORT',' analisi btc costi ',9);
 assert.equal(dup.id,first.id); assert.equal(dup.priority,9); assert.equal(s.workTasks.length,1);
 assert.notEqual(enqueueWorkTask(s,a,'WEB','Analisi BTC costi').id,first.id); // kind diverso
 assert.notEqual(enqueueWorkTask(s,b,'REPORT','Analisi BTC costi').id,first.id); // agente diverso
 const blocked=enqueueWorkTask(s,a,'ESTERNO','invia email al cliente');
 assert.equal(blocked.status,'BLOCCATO_APPROVAZIONE');
 assert.equal(enqueueWorkTask(s,a,'ESTERNO','Invia email al cliente').id,blocked.id); // bloccato = aperto
 first.status='COMPLETATO';
 assert.notEqual(enqueueWorkTask(s,a,'REPORT','Analisi BTC costi').id,first.id); // completato: nuovo giro ok
});
test('dedupeOpenWorkTasks pulisce duplicati preesistenti tenendo IN_CORSO',()=>{
 const s=createEmptyState(); const a=s.agents[0];
 const queued=enqueueWorkTask(s,a,'REPORT','missione doppia',5);
 const running:typeof queued={...queued,id:'work_running',status:'IN_CORSO',priority:1,log:[]};
 const done:typeof queued={...queued,id:'work_done',status:'COMPLETATO',log:[]};
 s.workTasks.push(running,done);
 assert.equal(dedupeOpenWorkTasks(s),1);
 assert.deepEqual(s.workTasks.map(t=>t.id).sort(),['work_done','work_running']);
 assert.ok(running.log?.some(l=>l.event==='DEDUPE'));
});
