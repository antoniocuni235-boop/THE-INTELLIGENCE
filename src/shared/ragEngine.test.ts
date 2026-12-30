import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRagCorpus, describeAgentWorkstationTool, retrieveRelevantKnowledge } from './ragEngine';
import { createInitialAgents } from './rosterAndLibrary';

test('retrieveRelevantKnowledge ranks exact specialist knowledge first', () => {
  const corpus = buildRagCorpus({
    structuredMemories: [
      {
        id: 'm1',
        agentId: 'mql5_ea_dev',
        category: 'PROCEDURAL',
        source: 'MQL5 Docs',
        reliability: 'ALTA',
        context: 'MT5_DEMO',
        text: 'Expert Advisor MQL5 deve verificare ACCOUNT_TRADE_MODE_DEMO e Stop Loss obbligatorio prima di order_send.',
        timestamp: '2026-12-30T00:00:00Z',
      },
      {
        id: 'm2',
        agentId: 'gold_specialist',
        category: 'STRATEGY',
        source: 'Macro Desk',
        reliability: 'ALTA',
        context: 'RICERCA',
        text: 'XAUUSD risponde ai rendimenti reali USA e alla liquidita nelle sessioni Londra e New York.',
        timestamp: '2026-12-30T00:00:00Z',
      },
    ],
    studies: [],
    dialogues: [],
    library: [
      {
        id: 'b1',
        title: 'Documentazione ufficiale MQL5',
        author: 'MetaQuotes',
        category: 'Quant & Backtest',
        url: 'https://www.mql5.com/en/docs',
        keyConcept: 'Trading automatizzato, OnTick, OrderSend e gestione margini MT5.',
        sourceType: 'Paper / Fonte pubblica verificabile',
        verificationNote: 'Fonte pubblica ufficiale verificata',
        difficulty: 'Avanzato',
      },
    ],
  });

  const mqlHits = retrieveRelevantKnowledge(corpus, 'Come verifico Stop Loss in MQL5 DEMO?', {
    agentId: 'mql5_ea_dev',
    specialties: ['MQL5', 'Expert Advisors'],
    topK: 3,
  });
  assert.ok(mqlHits.length >= 2);
  assert.equal(mqlHits[0].id, 'm1');
  assert.ok(mqlHits[0].matchedTerms.includes('mql5'));

  const goldHits = retrieveRelevantKnowledge(corpus, 'Analisi XAUUSD sessione Londra', {
    agentId: 'gold_specialist',
    topK: 2,
  });
  assert.equal(goldHits[0].id, 'm2');
});

test('describeAgentWorkstationTool assigns real software labels to all 30 specialists', () => {
  const agents = createInitialAgents();
  assert.equal(agents.length, 30);
  for (const ag of agents) {
    const info = describeAgentWorkstationTool(ag);
    assert.ok(info.software.length > 5);
    assert.ok(info.taskLabel.length > 10);
  }
});
