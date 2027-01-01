import test from 'node:test'; import assert from 'node:assert/strict';
import { groupWorkTasks } from './OperationsView';
import type { AgentWorkTask } from '../shared/types';

const task = (id: string, over: Partial<AgentWorkTask> = {}): AgentWorkTask => ({
  id, agentId: 'a1', agentName: 'A', collaboratorIds: [], kind: 'REPORT', title: 'Analisi BTC',
  input: 'Analisi BTC', status: 'COMPLETATO', priority: 5, createdAt: '2027-01-01T00:00:00.000Z',
  startedAt: null, completedAt: null, output: null, proof: [], sources: [], error: null,
  approvalRequired: false, approvalReason: null, ...over,
});

test('UI operazioni: duplicati raggruppati ×N, stato/agente diversi separati', () => {
  const grouped = groupWorkTasks([
    task('t1'), task('t2', { input: ' analisi  btc ' }), task('t3'),
    task('t4', { status: 'IN_CODA' }), task('t5', { agentId: 'a2' }), task('t6', { kind: 'WEB' }),
  ]);
  assert.equal(grouped.length, 4);
  assert.equal(grouped[0].task.id, 't1');
  assert.equal(grouped[0].count, 3);
  assert.deepEqual(grouped[0].duplicates.map((t) => t.id), ['t2', 't3']);
  assert.ok(grouped.slice(1).every((g) => g.count === 1));
});
