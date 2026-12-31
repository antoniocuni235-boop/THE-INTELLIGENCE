import test from 'node:test'; import assert from 'node:assert/strict';
import { createEmptyState } from './db.js'; import { enqueueWorkTask, processWorkQueue, seedWorkQueue, workQueueSummary } from './workQueue.js';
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
