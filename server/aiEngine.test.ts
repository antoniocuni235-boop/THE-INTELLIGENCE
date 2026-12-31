import assert from 'node:assert/strict';
import test from 'node:test';
import {
  activeAiProvider,
  generateAiText,
  getNvidiaModels,
  isNvidiaConfigured,
  nvidiaStatus,
  aiProvidersStatus,
} from './aiEngine.js';

const ENV_KEYS = ['NVIDIA_API_KEY', 'NVIDIA_MODEL', 'NVIDIA_FALLBACK_MODELS', 'NVIDIA_BASE_URL', 'NVIDIA_MAX_RPM', 'GEMINI_API_KEY'] as const;
const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
const realFetch = globalThis.fetch;

function resetEnv() {
  for (const k of ENV_KEYS) delete process.env[k];
  process.env.NVIDIA_MAX_RPM = '40';
}

test.after(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  globalThis.fetch = realFetch;
});

test('default NVIDIA model chain: Kimi, MiniMax, GLM, Nemotron', () => {
  resetEnv();
  assert.deepEqual(getNvidiaModels(), [
    'moonshotai/kimi-k3.1-pro',
    'minimaxai/minimax-m3.1-flash',
    'z-ai/glm-5.3-flash',
    'nvidia/nemotron-3-ultra-550b-a55b',
  ]);
  assert.equal(isNvidiaConfigured(), false);
  assert.equal(activeAiProvider(), 'none');
  assert.equal(nvidiaStatus().configured, false);
});

test('env overrides model chain and provider priority', () => {
  resetEnv();
  process.env.NVIDIA_API_KEY = 'nvapi-test-only';
  process.env.NVIDIA_MODEL = 'custom/model-a';
  process.env.NVIDIA_FALLBACK_MODELS = 'custom/model-b, custom/model-a';
  process.env.GEMINI_API_KEY = 'gemini-test-only';
  assert.deepEqual(getNvidiaModels(), ['custom/model-a', 'custom/model-b']);
  assert.equal(activeAiProvider(), 'nvidia');
  assert.equal(JSON.stringify(nvidiaStatus()).includes('nvapi'), false);
});

test('generateAiText calls NVIDIA OpenAI-compatible endpoint server-side', async () => {
  resetEnv();
  process.env.NVIDIA_API_KEY = 'nvapi-test-only';
  let seenUrl = '';
  let seenAuth = '';
  let seenModel = '';
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    seenUrl = String(url);
    seenAuth = String((init.headers as Record<string, string>).Authorization);
    seenModel = JSON.parse(String(init.body)).model;
    return new Response(
      JSON.stringify({ choices: [{ message: { content: 'Risposta agenti OK' } }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;
  const result = await generateAiText('ciao', 'sistema', 10_000);
  assert.equal(result.text, 'Risposta agenti OK');
  assert.equal(result.provider, 'nvidia');
  assert.equal(result.model, 'moonshotai/kimi-k3.1-pro');
  assert.equal(seenUrl, 'https://integrate.api.nvidia.com/v1/chat/completions');
  assert.equal(seenAuth, 'Bearer nvapi-test-only');
  assert.equal(seenModel, 'moonshotai/kimi-k3.1-pro');
});

test('retired model (404) falls through to next free model', async () => {
  resetEnv();
  process.env.NVIDIA_API_KEY = 'nvapi-test-only';
  const tried: string[] = [];
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    const model = JSON.parse(String(init.body)).model as string;
    tried.push(model);
    if (model.includes('kimi')) return new Response('gone', { status: 404 });
    return new Response(
      JSON.stringify({ choices: [{ message: { content: 'Fallback OK' } }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;
  const result = await generateAiText('ciao', 'sistema', 15_000);
  assert.equal(result.model, 'minimaxai/minimax-m3.1-flash');
  assert.deepEqual(tried, ['moonshotai/kimi-k3.1-pro', 'minimaxai/minimax-m3.1-flash']);
});

test('429 gives honest rate-limit error without leaking the key', async () => {
  resetEnv();
  process.env.NVIDIA_API_KEY = 'nvapi-secret-test';
  globalThis.fetch = (async () =>
    new Response('slow down', { status: 429, headers: { 'Retry-After': '20' } })) as typeof fetch;
  await assert.rejects(
    () => generateAiText('ciao', 'sistema', 15_000),
    (err: Error) => err.message.includes('limite gratuito NVIDIA') && !err.message.includes('nvapi-secret-test'),
  );
});

test('no keys: honest setup error naming both env vars', async () => {
  resetEnv();
  await assert.rejects(
    () => generateAiText('ciao', 'sistema', 5_000),
    /NVIDIA_API_KEY/,
  );
});

test('health providers include Nemotron planning/fast-code role, no secret', () => {
  resetEnv();
  process.env.NVIDIA_API_KEY = 'nvapi-test-only';
  const providers = aiProvidersStatus();
  assert.deepEqual(providers.map((p) => p.id), ['kimi','minimax','glm','nemotron','gemini','github-models','azure-openai','openrouter','groq','cerebras','mistral','cohere','huggingface','together','deepseek','xai','openai','anthropic']);
  assert.equal(providers.filter((p) => p.configured).length, 4);
  const nemo = providers.find((p) => p.id === 'nemotron')!;
  assert.equal(nemo.model, 'nvidia/nemotron-3-ultra-550b-a55b');
  assert.match(nemo.role, /pianificazione e codice veloce/);
  assert.equal(nemo.configured, true);
  assert.equal(JSON.stringify(providers).includes('nvapi'), false);
});
