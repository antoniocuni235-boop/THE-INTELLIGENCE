import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildExtractiveSummary,
  compressArchivePayload,
  decompressArchivePayload,
  memoryDedupeHash,
  scoreMemoryImportance,
  type ArchivedEventInput,
} from './memoryArchive.js';
import { collectArchivableEvents, createEmptyState } from './db.js';

const event = (id: string, text: string, agentId = 'risk_manager'): ArchivedEventInput => ({
  id, text, agentId, timestamp: '2026-12-30T10:00:00.000Z', eventType: 'MEMORY',
  category: 'ERROR', source: 'test', reliability: 'ALTA',
});

test('dedupe memoria ignora accenti, punteggiatura e spazi', () => {
  assert.equal(
    memoryDedupeHash('chief', 'MEMORY', 'Regola: mai senza Stop Loss!'),
    memoryDedupeHash('chief', 'MEMORY', ' regola mai senza stop loss '),
  );
  assert.notEqual(
    memoryDedupeHash('chief', 'MEMORY', 'Regola A'),
    memoryDedupeHash('risk_manager', 'MEMORY', 'Regola A'),
  );
});

test('payload archivio gzip round-trip', () => {
  const payload = { text: 'memoria '.repeat(100), n: 42 };
  const compressed = compressArchivePayload(payload);
  assert.ok(compressed.length < JSON.stringify(payload).length);
  assert.deepEqual(decompressArchivePayload(compressed), payload);
});

test('importanza: errori/regole proprietario sopra episodi generici', () => {
  const high = scoreMemoryImportance(event('a', 'Proprietario: regola mai senza stop loss, veto rischio capitale'));
  const low = scoreMemoryImportance({ ...event('b', 'Pausa caffè in lounge'), category: 'EPISODIC', reliability: 'MEDIA' });
  assert.ok(high > low);
  assert.ok(high <= 1);
});

test('riassunto estrattivo usa solo eventi sorgente e conteggi veri', () => {
  const summary = buildExtractiveSummary([
    event('a', 'Stop loss obbligatorio su ogni Demo'),
    event('b', 'Veto rischio per spread alto'),
  ], 'risk_manager');
  assert.ok(summary);
  assert.equal(summary.sourceCount, 2);
  assert.match(summary.text, /2 eventi/);
  assert.match(summary.text, /Stop loss obbligatorio/);
});

test('collectArchivableEvents migra memorie, chat proprietario, decisioni e audit', () => {
  const state = createEmptyState();
  const now = new Date().toISOString();
  state.structuredMemories.push({
    id: 'm1', timestamp: now, agentId: 'chief', category: 'PROCEDURAL', source: 'Chief',
    reliability: 'ALTA', context: 'SISTEMA', text: 'Ricorda regola proprietario',
  });
  state.messages.push({
    id: 'msg1', timestamp: now, senderType: 'PROPRIETARIO', senderId: 'owner',
    senderName: 'Proprietario', targetAgentId: 'ALL', text: 'Memoria sempre', groundedInDb: true,
  });
  state.decisions.push({
    id: 'd1', timestamp: now, symbol: 'XAUUSD', direction: 'NESSUNA',
    action: 'VETO_BLOCCATO', reason: 'spread alto', votes: [], proposedBy: 'risk_manager',
  });
  const events = collectArchivableEvents(state, null);
  assert.ok(events.some((e) => e.eventType === 'MEMORY'));
  assert.ok(events.some((e) => e.eventType === 'OWNER_MESSAGE'));
  assert.ok(events.some((e) => e.eventType === 'DECISION' && e.agentId === 'risk_manager'));
  assert.ok(events.some((e) => e.eventType === 'AUDIT'));
});

test('archiveEvents mock PostgreSQL: dedupe batch e payload gzip', async () => {
  const { archiveEvents, compressArchivePayload: compress } = await import('./memoryArchive');
  const inserts: unknown[][] = [];
  const mockPool = {
    query: async (sql: string, params?: unknown[]) => {
      if (sql.includes('INSERT INTO centramind_memory_archive') && params) inserts.push(params);
      return { rows: [] };
    },
  };
  const count = await archiveEvents(mockPool as never, [
    event('a', 'Regola proprietario stop loss'),
    event('b', 'regola proprietario stop loss!'),
    event('c', 'Altra memoria importante'),
  ]);
  assert.equal(count, 2);
  assert.equal(inserts.length, 2);
  assert.ok(Buffer.isBuffer(inserts[0][9]));
  assert.ok((inserts[0][9] as Buffer).length > 0);
  assert.ok(compress({ ok: true }).length > 0);
});
