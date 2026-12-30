import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_KNOWLEDGE_BASE } from './initialKnowledge';
import { buildRagCorpus, describeAgentWorkstationTool, retrieveRelevantKnowledge } from './ragEngine';
import { REAL_LIBRARY_CATALOG, createInitialAgents } from './rosterAndLibrary';
import { createStructuredMemoryEntry } from './intelligenceCity';

test('all 30 agents have unique IDs, codes 01-30, desks 0-29, personalities and active workstation tools', () => {
  const agents = createInitialAgents();
  assert.equal(agents.length, 30, 'Expected exactly 30 agents');

  const ids = new Set<string>();
  const codes = new Set<string>();
  const desks = new Set<number>();

  for (const ag of agents) {
    assert.ok(ag.id.trim().length > 0, `Agent missing id`);
    assert.ok(!ids.has(ag.id), `Duplicate agent id: ${ag.id}`);
    ids.add(ag.id);

    assert.ok(/^(0[1-9]|[12][0-9]|30)$/.test(ag.codeNumber ?? ''), `Invalid codeNumber for ${ag.id}: ${ag.codeNumber}`);
    assert.ok(!codes.has(ag.codeNumber ?? ''), `Duplicate codeNumber: ${ag.codeNumber}`);
    codes.add(ag.codeNumber ?? '');

    assert.ok(ag.name.trim().length >= 3, `Invalid name for ${ag.id}`);
    assert.ok(ag.role.trim().length >= 3, `Invalid role for ${ag.id}`);
    assert.ok(ag.specialties.length >= 2, `Agent ${ag.id} needs >= 2 specialties`);

    assert.ok(ag.personality, `Agent ${ag.id} missing personality`);
    assert.ok(ag.personality.archetype.length > 3, `Agent ${ag.id} missing archetype`);
    assert.ok(ag.personality.tone.length > 3, `Agent ${ag.id} missing tone`);
    assert.ok(ag.personality.speakingStyle.length > 10, `Agent ${ag.id} missing speakingStyle`);
    assert.ok(ag.personality.focusBias.length > 10, `Agent ${ag.id} missing focusBias`);

    assert.ok(
      Number.isInteger(ag.visual.deskIndex) && ag.visual.deskIndex >= 0 && ag.visual.deskIndex < 30,
      `Agent ${ag.id} invalid deskIndex: ${ag.visual.deskIndex}`,
    );
    assert.ok(!desks.has(ag.visual.deskIndex), `Duplicate deskIndex: ${ag.visual.deskIndex}`);
    desks.add(ag.visual.deskIndex);

    const tool = describeAgentWorkstationTool(ag);
    assert.ok(tool.software.length > 5, `Agent ${ag.id} missing workstation software`);
    assert.ok(tool.taskLabel.length > 8, `Agent ${ag.id} missing workstation taskLabel`);
  }

  assert.equal(desks.size, 30);
  assert.equal(codes.size, 30);
});

test('initial knowledge base and BM25 RAG serve every single one of the 30 agents', () => {
  const agents = createInitialAgents();
  const memories = INITIAL_KNOWLEDGE_BASE.map((item) =>
    createStructuredMemoryEntry({
      agentId: item.agentId,
      category: item.category,
      source: item.source,
      reliability: 'ALTA',
      context: item.context,
      text: item.text,
    }),
  );

  const corpus = buildRagCorpus({
    structuredMemories: memories,
    studies: [],
    dialogues: [],
    library: REAL_LIBRARY_CATALOG,
  });
  assert.ok(corpus.length >= 60, `Expected rich RAG corpus, got ${corpus.length}`);

  for (const ag of agents) {
    const query = `${ag.role} ${ag.specialties[0]}`;
    const hits = retrieveRelevantKnowledge(corpus, query, {
      agentId: ag.id,
      specialties: ag.specialties,
      topK: 3,
    });
    assert.ok(hits.length > 0, `Agent ${ag.codeNumber} ${ag.id} received 0 RAG hits for "${query}"`);
  }
});
