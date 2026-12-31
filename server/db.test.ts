import assert from 'node:assert/strict';
import test from 'node:test';
import {
  chooseInitialState,
  chooseMostRecentState,
  mirrorStateToStores,
  createEmptyState,
  deserializeState,
  serializeState,
  trimState,
} from './db.js';

test('serializzazione JSONB round-trip conserva agenti e memorie', () => {
  const state = createEmptyState();
  state.structuredMemories.push({
    id: 'mem_test',
    agentId: 'memory_keeper',
    category: 'SEMANTIC',
    source: 'test',
    reliability: 'ALTA',
    context: 'SISTEMA',
    text: 'Ricordare sempre il proprietario e le sue regole.',
    timestamp: new Date().toISOString(),
  } as never);
  const restored = deserializeState(serializeState(state));
  assert.ok(restored);
  assert.equal(restored.agents.length, 30);
  assert.ok(restored.structuredMemories.some((m) => m.text === 'Ricordare sempre il proprietario e le sue regole.'));
  assert.equal(restored.config.realMoneyLocked, true);
});

test('migrazione: PostgreSQL vuoto usa file, PostgreSQL pieno vince', () => {
  const file = createEmptyState();
  file.createdAt = '2026-01-01T00:00:00.000Z';
  const migrated = chooseInitialState(null, file);
  assert.equal(migrated.source, 'file-migration');
  assert.equal(migrated.state.createdAt, file.createdAt);

  const postgres = createEmptyState();
  postgres.createdAt = '2026-02-01T00:00:00.000Z';
  const loaded = chooseInitialState(postgres, file);
  assert.equal(loaded.source, 'postgres');
  assert.equal(loaded.state.createdAt, postgres.createdAt);
});

test('normalize rifiuta stato corrotto e forza realMoneyLocked', () => {
  assert.equal(deserializeState('{non-json'), null);
  const state = createEmptyState();
  (state.config as { realMoneyLocked: boolean }).realMoneyLocked = false;
  const restored = deserializeState(serializeState(state));
  assert.equal(restored?.config.realMoneyLocked, true);
});

test('trimState applica cap alti ma finiti', () => {
  const state = createEmptyState();
  state.messages = Array.from({ length: 3005 }, (_, i) => ({
    id: `m${i}`,
    timestamp: new Date().toISOString(),
    senderType: 'SISTEMA',
    senderId: 'system',
    senderName: 'Sistema',
    targetAgentId: 'ALL',
    text: `messaggio ${i}`,
    groundedInDb: true,
  })) as never;
  trimState(state);
  assert.equal(state.messages.length, 3000);
  assert.equal(state.messages[0].id, 'm5');
});

test('backup permanente: stato più recente vince, primario vince pareggio', () => {
  const primary = createEmptyState(); primary.createdAt = '2026-01-01T00:00:00.000Z';
  const backup = createEmptyState(); backup.createdAt = '2026-02-01T00:00:00.000Z';
  const rescued = chooseMostRecentState(
    { state: primary, updatedAt: '2026-12-30T10:00:00.000Z', source: 'postgres' },
    { state: backup, updatedAt: '2026-12-30T11:00:00.000Z', source: 'backup' },
  );
  assert.equal(rescued.source, 'backup');
  assert.equal(rescued.state.createdAt, backup.createdAt);

  const tie = chooseMostRecentState(
    { state: primary, updatedAt: '2026-12-30T11:00:00.000Z', source: 'postgres' },
    { state: backup, updatedAt: '2026-12-30T11:00:00.000Z', source: 'backup' },
  );
  assert.equal(tie.source, 'postgres');

  const emptyPrimary = chooseMostRecentState(null, {
    state: backup, updatedAt: '2026-12-30T11:00:00.000Z', source: 'backup',
  });
  assert.equal(emptyPrimary.source, 'backup');
});

test('mirror mock: scrive primario e backup, un errore non blocca altro', async () => {
  const state = createEmptyState();
  const written: string[] = [];
  const results = await mirrorStateToStores(state, [
    async (snapshot) => { written.push(`primary:${snapshot.agents.length}`); },
    async () => { throw new Error('backup down'); },
    async (snapshot) => { written.push(`backup-retry:${snapshot.config.realMoneyLocked}`); },
  ]);
  assert.deepEqual(written, ['primary:30', 'backup-retry:true']);
  assert.deepEqual(results.map((r) => r.status), ['fulfilled', 'rejected', 'fulfilled']);
});
