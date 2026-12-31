import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChatTask } from './chatTasks';
import { parseYouTubeSearchHtml } from './markets';
import { createInitialAgents } from '../src/shared/rosterAndLibrary';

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
