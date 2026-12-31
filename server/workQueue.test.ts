import test from 'node:test'; import assert from 'node:assert/strict';
import { createEmptyState } from './db'; import { enqueueWorkTask, processWorkQueue, seedWorkQueue } from './workQueue';
test('coda autonoma 30 agenti, output/prova, esterno bloccato', async()=>{
 const s=createEmptyState(); assert.equal(seedWorkQueue(s),30); assert.equal(s.workTasks.length,30);
 const ext=enqueueWorkTask(s,s.agents[0],'ESTERNO','invia email e push github'); assert.equal(ext.status,'BLOCCATO_APPROVAZIONE');
 // force internal first tasks
 s.workTasks.forEach(t=>{if(t.status==='IN_CODA')t.kind='REPORT'});
 assert.equal(await processWorkQueue(s,2),2);
 const done=s.workTasks.filter(t=>t.status==='COMPLETATO'); assert.equal(done.length,2); assert.ok(done.every(t=>t.output&&t.proof.length));
});
