// Squadra di tutte le API configurabili. Nessuna chiave inventata: un
// provider lavora SOLO se la sua chiave e' presente nelle env del server.
// Chiavi mai nel browser, mai nei log/health (solo configured true/false).
export interface ApiProviderDef {
  id: string; label: string; role: string; freeNote: string;
  keyEnvs: string[]; modelEnv: string; defaultModel: string;
  baseUrl: string; baseEnv?: string; keyless?: boolean; kind: 'openai' | 'anthropic' | 'azure';
}
export const API_TEAM: ApiProviderDef[] = [
  { id: 'github-models', label: 'Microsoft GitHub Models', role: 'codice e revisione Microsoft/GitHub', freeNote: 'free tier con account GitHub, limiti giornalieri', keyEnvs: ['GITHUB_MODELS_API_KEY'], modelEnv: 'GITHUB_MODELS_MODEL', defaultModel: 'openai/gpt-4.1-mini', baseUrl: 'https://models.github.ai/inference', kind: 'openai' },
  { id: 'azure-openai', label: 'Microsoft Azure OpenAI', role: 'enterprise Microsoft: codice, ragionamento, sicurezza', freeNote: 'serve risorsa Azure del proprietario, puo costare', keyEnvs: ['AZURE_OPENAI_API_KEY'], modelEnv: 'AZURE_OPENAI_DEPLOYMENT', defaultModel: '', baseUrl: '', baseEnv: 'AZURE_OPENAI_ENDPOINT', kind: 'azure' },
  { id: 'openrouter', label: 'OpenRouter (free)', role: 'router multi-modello gratuito, riserva generale', freeNote: 'modelli :free con limiti giornalieri', keyEnvs: ['OPENROUTER_API_KEY'], modelEnv: 'OPENROUTER_MODEL', defaultModel: 'meta-llama/llama-3.3-70b-instruct:free', baseUrl: 'https://openrouter.ai/api/v1', kind: 'openai' },
  { id: 'groq', label: 'Groq', role: 'velocita estrema: bozze, risposte rapide, triage', freeNote: 'free tier con limiti/minuto', keyEnvs: ['GROQ_API_KEY'], modelEnv: 'GROQ_MODEL', defaultModel: 'llama-3.3-70b-versatile', baseUrl: 'https://api.groq.com/openai/v1', kind: 'openai' },
  { id: 'cerebras', label: 'Cerebras', role: 'inferenza velocissima: iterazioni codice', freeNote: 'free tier con limiti', keyEnvs: ['CEREBRAS_API_KEY'], modelEnv: 'CEREBRAS_MODEL', defaultModel: 'llama-3.3-70b', baseUrl: 'https://api.cerebras.ai/v1', kind: 'openai' },
  { id: 'mistral', label: 'Mistral AI', role: 'codice europeo, multilingue IT/EN/SQ/EL', freeNote: 'tier gratuito limitato (Experiment)', keyEnvs: ['MISTRAL_API_KEY'], modelEnv: 'MISTRAL_MODEL', defaultModel: 'mistral-small-latest', baseUrl: 'https://api.mistral.ai/v1', kind: 'openai' },
  { id: 'cohere', label: 'Cohere', role: 'RAG, ricerca documenti, sintesi memoria', freeNote: 'trial key con limiti mensili', keyEnvs: ['COHERE_API_KEY'], modelEnv: 'COHERE_MODEL', defaultModel: 'command-a-03-2025', baseUrl: 'https://api.cohere.com/compatibility/v1', kind: 'openai' },
  { id: 'huggingface', label: 'Hugging Face', role: 'modelli open, esperimenti, embedding/visione', freeNote: 'crediti gratuiti mensili limitati', keyEnvs: ['HUGGINGFACE_API_KEY', 'HF_TOKEN'], modelEnv: 'HUGGINGFACE_MODEL', defaultModel: 'meta-llama/Llama-3.3-70B-Instruct', baseUrl: 'https://router.huggingface.co/v1', kind: 'openai' },
  { id: 'together', label: 'Together AI', role: 'modelli open grandi, codice e ragionamento', freeNote: 'crediti iniziali, poi a consumo', keyEnvs: ['TOGETHER_API_KEY'], modelEnv: 'TOGETHER_MODEL', defaultModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo', baseUrl: 'https://api.together.xyz/v1', kind: 'openai' },
  { id: 'deepseek', label: 'DeepSeek', role: 'ragionamento e codice economico', freeNote: 'crediti iniziali, poi a consumo basso costo', keyEnvs: ['DEEPSEEK_API_KEY'], modelEnv: 'DEEPSEEK_MODEL', defaultModel: 'deepseek-chat', baseUrl: 'https://api.deepseek.com/v1', kind: 'openai' },
  { id: 'xai', label: 'xAI Grok', role: 'ragionamento, notizie, seconda opinione', freeNote: 'crediti/uso a consumo, chiave proprietario', keyEnvs: ['XAI_API_KEY'], modelEnv: 'XAI_MODEL', defaultModel: 'grok-3-mini', baseUrl: 'https://api.x.ai/v1', kind: 'openai' },
  { id: 'openai', label: 'OpenAI', role: 'Codex/GPT: codice agente, revisione, tool', freeNote: 'a consumo, chiave proprietario', keyEnvs: ['OPENAI_API_KEY'], modelEnv: 'OPENAI_MODEL', defaultModel: 'gpt-4.1-mini', baseUrl: 'https://api.openai.com/v1', kind: 'openai' },
  { id: 'anthropic', label: 'Anthropic Claude', role: 'Claude: architettura, codice lungo, revisione profonda', freeNote: 'a consumo, chiave proprietario', keyEnvs: ['ANTHROPIC_API_KEY'], modelEnv: 'ANTHROPIC_MODEL', defaultModel: 'claude-sonnet-4-5', baseUrl: 'https://api.anthropic.com/v1', kind: 'anthropic' },
  { id: 'pollinations', label: 'Pollinations AI (gratis senza chiave)', role: 'testo/immagini gratis, riserva sempre attiva', freeNote: 'gratis senza account, limiti anonimi verificati 2027-01-01 OK', keyEnvs: ['POLLINATIONS_API_KEY'], modelEnv: 'POLLINATIONS_MODEL', defaultModel: 'openai', baseUrl: 'https://text.pollinations.ai/openai', keyless: true, kind: 'openai' },
  { id: 'llm7', label: 'LLM7.io (gratis senza chiave)', role: 'modelli gratis, riserva sempre attiva', freeNote: 'quota gratis senza chiave verificata 2027-01-01 OK, token gratis alza limiti', keyEnvs: ['LLM7_API_KEY'], modelEnv: 'LLM7_MODEL', defaultModel: 'default', baseUrl: 'https://api.llm7.io/v1', keyless: true, kind: 'openai' },
  { id: 'sambanova', label: 'SambaNova Cloud', role: 'inferenza veloce modelli open', freeNote: 'free tier senza carta, chiave account', keyEnvs: ['SAMBANOVA_API_KEY'], modelEnv: 'SAMBANOVA_MODEL', defaultModel: 'Meta-Llama-3.3-70B-Instruct', baseUrl: 'https://api.sambanova.ai/v1', kind: 'openai' },
  { id: 'zai', label: 'Z.AI GLM Flash (gratis)', role: 'GLM Flash a 0, codice', freeNote: 'modelli Flash gratuiti, chiave account', keyEnvs: ['ZAI_API_KEY'], modelEnv: 'ZAI_MODEL', defaultModel: 'glm-4.5-flash', baseUrl: 'https://api.z.ai/api/paas/v4', kind: 'openai' },
  { id: 'siliconflow', label: 'SiliconFlow', role: 'modelli open gratis selezionati', freeNote: 'modelli free selezionati, chiave account', keyEnvs: ['SILICONFLOW_API_KEY'], modelEnv: 'SILICONFLOW_MODEL', defaultModel: 'Qwen/Qwen2.5-7B-Instruct', baseUrl: 'https://api.siliconflow.com/v1', kind: 'openai' },
  { id: 'novita', label: 'Novita AI', role: 'modelli open, immagini', freeNote: 'modelli zero-price selezionati', keyEnvs: ['NOVITA_API_KEY'], modelEnv: 'NOVITA_MODEL', defaultModel: 'meta-llama/llama-3.3-70b-instruct', baseUrl: 'https://api.novita.ai/openai', kind: 'openai' },
  { id: 'cloudflare', label: 'Cloudflare Workers AI', role: 'allocazione gratis giornaliera', freeNote: 'free daily, serve account+token env', keyEnvs: ['CLOUDFLARE_API_KEY'], modelEnv: 'CLOUDFLARE_MODEL', defaultModel: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', baseUrl: '', baseEnv: 'CLOUDFLARE_AI_BASE_URL', kind: 'openai' },
  { id: 'arena', label: 'Arena AI API', role: 'router Codex compatibile', freeNote: 'NON gratis: saldo 0 verificato, serve fondi', keyEnvs: ['ARENA_API_KEY'], modelEnv: 'ARENA_MODEL', defaultModel: 'default', baseUrl: 'https://api.arena.ai/v1', kind: 'openai' },
  // FreeLLMAPI (reel 2027-01-02): router self-hosted che aggrega free tier
  // con le chiavi del proprietario. NON e' un servizio pubblico: Nexus lo
  // chiama solo se base URL privata + chiave unificata + modello sono in env
  // server. Senza env resta CONFIGURAZIONE NECESSARIA e non lavora.
  // Attenzione privacy: alcuni provider a valle possono addestrare sui
  // prompt, quindi niente dati personali/MT5/chiavi nei prompt verso di lui.
  { id: 'freellmapi', label: 'FreeLLMAPI (router gratis self-hosted)', role: 'fallback gratis multi-provider, compiti semplici', freeNote: 'gratis con chiavi free tier del proprietario; quote reali molto sotto i miliardi promessi nel reel; alcuni provider a valle possono addestrare sui prompt', keyEnvs: ['FREELLMAPI_API_KEY'], modelEnv: 'FREELLMAPI_MODEL', defaultModel: '', baseUrl: '', baseEnv: 'FREELLMAPI_BASE_URL', kind: 'openai' },
];

const keyOf = (p: ApiProviderDef) => p.keyEnvs.map((e) => process.env[e]?.trim()).find(Boolean);
export const modelOf = (p: ApiProviderDef) => process.env[p.modelEnv]?.trim() || p.defaultModel;
export function isProviderConfigured(p: ApiProviderDef): boolean {
  if ((!keyOf(p) && !p.keyless) || !modelOf(p)) return false;
  if (p.kind === 'azure' && !process.env.AZURE_OPENAI_ENDPOINT?.trim()) return false;
  // Provider con endpoint solo da env (FreeLLMAPI privato, Cloudflare):
  // senza base URL in env server non sono configurati, mai indovinare URL.
  if (!p.baseUrl && p.baseEnv && !process.env[p.baseEnv]?.trim()) return false;
  return true;
}
export function apiTeamStatus() {
  return API_TEAM.map((p) => ({
    id: p.id, label: p.label, role: p.role, model: modelOf(p) || '(deployment da impostare)',
    configured: isProviderConfigured(p), keyEnv: p.keyEnvs[0], freeNote: p.freeNote,
  }));
}
export const configuredTeam = () => API_TEAM.filter(isProviderConfigured);

// Una chiamata alla volta per provider: rispetta i free tier.
const inFlight = new Map<string, Promise<unknown>>();
async function serialized<T>(id: string, fn: () => Promise<T>): Promise<T> {
  const prev = inFlight.get(id) ?? Promise.resolve();
  const run = prev.catch(() => undefined).then(fn);
  inFlight.set(id, run);
  try { return await run; } finally { if (inFlight.get(id) === run) inFlight.delete(id); }
}

export async function callApiProvider(p: ApiProviderDef, prompt: string, system: string, deadline: number): Promise<string> {
  const key = keyOf(p);
  if ((!key && !p.keyless) || !isProviderConfigured(p)) throw new Error(`${p.label}: chiave ${p.keyEnvs[0]} non configurata sul server.`);
  return serialized(p.id, async () => {
    const remaining = deadline - Date.now();
    if (remaining <= 500) throw new Error(`${p.label}: timeout prima della chiamata.`);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), remaining);
    try {
      let url: string; let headers: Record<string, string>; let body: unknown;
      if (p.kind === 'anthropic') {
        url = `${p.baseUrl}/messages`;
        headers = { 'Content-Type': 'application/json', 'x-api-key': key!, 'anthropic-version': '2023-06-01' };
        body = { model: modelOf(p), max_tokens: 900, system, messages: [{ role: 'user', content: prompt }] };
      } else if (p.kind === 'azure') {
        const ep = process.env.AZURE_OPENAI_ENDPOINT!.trim().replace(/\/+$/, '');
        const ver = process.env.AZURE_OPENAI_API_VERSION?.trim() || '2024-10-21';
        url = `${ep}/openai/deployments/${encodeURIComponent(modelOf(p))}/chat/completions?api-version=${ver}`;
        headers = { 'Content-Type': 'application/json', 'api-key': key! };
        body = { messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }], temperature: 0.4, max_tokens: 900 };
      } else {
        const base = (p.baseEnv ? process.env[p.baseEnv]?.trim() : '') || p.baseUrl;
        url = `${base.replace(/\/+$/, '')}/chat/completions`;
        headers = { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) };
        body = { model: modelOf(p), messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }], temperature: 0.4, max_tokens: 900, stream: false };
      }
      const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: ctrl.signal });
      if (!res.ok) {
        const detail = res.status === 429 ? `limite gratuito raggiunto (429)`
          : res.status === 401 || res.status === 403 ? `chiave rifiutata (${res.status}): controlla ${p.keyEnvs[0]}`
          : res.status === 404 || res.status === 410 ? `modello ${modelOf(p)} non disponibile (${res.status})`
          : `errore ${res.status} su ${modelOf(p)}`;
        const err = new Error(`${p.label}: ${detail}`) as Error & { status?: number };
        err.status = res.status; throw err;
      }
      const data = await res.json() as { choices?: Array<{ message?: { content?: string } }>; content?: Array<{ type?: string; text?: string }> };
      const text = (p.kind === 'anthropic'
        ? (data.content ?? []).map((c) => c.text ?? '').join('')
        : data.choices?.[0]?.message?.content ?? '').trim();
      if (!text) throw new Error(`${p.label}: risposta vuota.`);
      return text;
    } finally { clearTimeout(timer); }
  });
}
