import test from 'node:test';
import assert from 'node:assert/strict';
import { executeChatTask, parseChatTask } from './chatTasks.js';
import { createEmptyState } from './db.js';
import { parseYouTubeSearchHtml } from './markets.js';
import { createInitialAgents } from '../src/shared/rosterAndLibrary.js';

test('chat task routing: YouTube/backtest/MT5 status/markets distinct intents', () => {
  assert.equal(parseChatTask('Cerca su YouTube MQL5 Expert Advisor tutorial').intent, 'YOUTUBE');
  const bt = parseChatTask('Fai backtest BTCUSD 1h RSI');
  assert.deepEqual([bt.intent, bt.symbol, bt.timeframe, bt.strategyKey], ['BACKTEST', 'BTCUSD', '1h', 'rsi_mean_reversion']);
  assert.equal(parseChatTask('Qual è lo stato MT5 demo?').intent, 'MT5_STATUS');
  assert.equal(parseChatTask('Mostrami i mercati adesso').intent, 'MARKETS');
  assert.equal(parseChatTask('Controlla ora i mercati e dimmi prezzi fonte e stato').intent, 'MARKETS');
});

test('YouTube parser returns exact title/channel/URL from public payload', () => {
  const html = JSON.stringify({ contents: [{ videoRenderer: {
    videoId: 'abc123XYZ_0',
    title: { runs: [{ text: 'MQL5 Tutorial ' }, { text: 'Completo' }] },
    ownerText: { runs: [{ text: 'Canale Trading' }] },
  } }] });
  const results = parseYouTubeSearchHtml(html);
  assert.deepEqual(results[0], {
    title: 'MQL5 Tutorial Completo',
    channel: 'Canale Trading',
    url: 'https://www.youtube.com/watch?v=abc123XYZ_0',
    source: 'YouTube',
  });
});

test('roster presentation matches names and female agents have no tie', () => {
  const agents = createInitialAgents();
  assert.equal(agents.length, 30);
  assert.equal(agents.filter((a) => a.visual.presentation === 'female').length, 13);
  assert.ok(agents.filter((a) => a.visual.presentation === 'female').every((a) => !a.visual.tie));
  assert.ok(agents.every((a) => a.visual.presentation === 'female' || a.visual.presentation === 'male'));
});

test('photo command creates 30 visible tasks, collaborations, 30 responses', async () => {
  assert.equal(parseChatTask('Mandalo a loro, devono sistemare tutto e farlo tutto uguale alla foto').intent, 'CENTRAMIND_BUILD');
  assert.equal(parseChatTask('Tutte le API insieme devono creare questa foto').intent, 'CENTRAMIND_BUILD');
  const state = createEmptyState();
  const before = state.agentDialogues.length;
  const res = await executeChatTask({ state, message: 'Costruite Centramind uguale alla foto, tutte le API insieme', targetAgent: null });
  assert.equal(state.agents.length, 30);
  assert.equal(state.workTasks.filter((t) => t.input.includes('CENTRAMIND FOTO')).length, 30);
  assert.equal(state.agentDialogues.length - before, 15);
  assert.equal(res.agentResponses?.length, 30);
  assert.match(res.report, /COMANDO FOTO ESEGUITO/);
  assert.match(res.report, /Collaborazioni visibili salvate: 15/);
  assert.doesNotMatch(res.report, /BTCUSD|segnale|setup trading/i);
});
