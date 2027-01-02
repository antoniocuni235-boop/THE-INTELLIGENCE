import assert from 'node:assert/strict';
import test from 'node:test';
import { API_TEAM, apiTeamStatus, callApiProvider, configuredTeam } from './apiTeam';

const KEYS = API_TEAM.flatMap((p) => [...p.keyEnvs, p.modelEnv, ...(p.baseEnv ? [p.baseEnv] : []), 'AZURE_OPENAI_ENDPOINT']);
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
const realFetch = globalThis.fetch;
function reset() { for (const k of KEYS) delete process.env[k]; }
test.after(() => { for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } globalThis.fetch = realFetch; });

test('registry completo: Microsoft, free e opzionali, nessuna chiave = nessuno lavora', () => {
  reset();
  const ids = API_TEAM.map((p) => p.id);
  for (const id of ['github-models','azure-openai','openrouter','groq','cerebras','mistral','cohere','huggingface','together','deepseek','xai','openai','anthropic']) assert.ok(ids.includes(id), id);
  assert.deepEqual(configuredTeam().map(p=>p.id), ['pollinations','llm7']); // gratis senza chiave
  const st = apiTeamStatus();
  assert.equal(st.length, 22);
  assert.ok(st.filter(p=>!['pollinations','llm7'].includes(p.id)).every((p) => p.configured === false && p.keyEnv && p.role));
});

test('solo chiavi configurate lavorano, health senza segreti', async () => {
  reset();
  process.env.GROQ_API_KEY = 'test-groq-secret';
  process.env.ANTHROPIC_API_KEY = 'test-anthropic-secret';
  assert.deepEqual(configuredTeam().map((p) => p.id), ['groq', 'anthropic', 'pollinations', 'llm7']);
  assert.equal(JSON.stringify(apiTeamStatus()).includes('secret'), false);
  const seen: string[] = [];
  globalThis.fetch = (async (url: string) => {
    seen.push(String(url));
    return new Response(JSON.stringify(String(url).includes('anthropic')
      ? { content: [{ type: 'text', text: 'claude ok' }] }
      : { choices: [{ message: { content: 'groq ok' } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  const groq = API_TEAM.find((p) => p.id === 'groq')!;
  const claude = API_TEAM.find((p) => p.id === 'anthropic')!;
  assert.equal(await callApiProvider(groq, 'ciao', 'sys', Date.now() + 5000), 'groq ok');
  assert.equal(await callApiProvider(claude, 'ciao', 'sys', Date.now() + 5000), 'claude ok');
  assert.ok(seen[0].includes('api.groq.com'));
  assert.ok(seen[1].includes('api.anthropic.com'));
});

test('azure senza endpoint/deployment non configurato', () => {
  reset();
  process.env.AZURE_OPENAI_API_KEY = 'x';
  assert.equal(apiTeamStatus().find((p) => p.id === 'azure-openai')!.configured, false);
  process.env.AZURE_OPENAI_ENDPOINT = 'https://example.openai.azure.com';
  process.env.AZURE_OPENAI_DEPLOYMENT = 'gpt-dep';
  assert.equal(apiTeamStatus().find((p) => p.id === 'azure-openai')!.configured, true);
});

test('freellmapi fail-closed: serve base privata + chiave unificata + modello in env', async () => {
  reset();
  const free = API_TEAM.find((p) => p.id === 'freellmapi')!;
  assert.equal(apiTeamStatus().find((p) => p.id === 'freellmapi')!.configured, false);
  process.env.FREELLMAPI_API_KEY = 'test-unified-secret';
  assert.equal(apiTeamStatus().find((p) => p.id === 'freellmapi')!.configured, false);
  process.env.FREELLMAPI_BASE_URL = 'http://127.0.0.1:9/v1';
  assert.equal(apiTeamStatus().find((p) => p.id === 'freellmapi')!.configured, false);
  process.env.FREELLMAPI_MODEL = 'modello-scelto-da-dashboard';
  assert.equal(apiTeamStatus().find((p) => p.id === 'freellmapi')!.configured, true);
  assert.equal(JSON.stringify(apiTeamStatus()).includes('secret'), false);
  const seen: string[] = [];
  globalThis.fetch = (async (url: string) => {
    seen.push(String(url));
    return new Response(JSON.stringify({ choices: [{ message: { content: 'freellmapi ok' } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  assert.equal(await callApiProvider(free, 'ciao', 'sys', Date.now() + 5000), 'freellmapi ok');
  assert.equal(seen[0], 'http://127.0.0.1:9/v1/chat/completions');
});
