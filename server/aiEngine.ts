const GEMINI_MODEL: string = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const GEMINI_KEY = (): string => process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
import { GoogleGenAI } from '@google/genai';
import { searchArchivedMemory, type PersistentDbState } from './db.js';
import { fetchRealPublicStudyContext } from './markets.js';
import type { Agent, LibraryBook, MarketSnapshot } from '../src/shared/types.js';
import { REAL_LIBRARY_CATALOG } from '../src/shared/rosterAndLibrary.js';
import { CENTRAMIND_PHOTO_BRIEF, PROVIDER_ROLES } from '../src/shared/centramindPhotoBrief.js';
import { API_TEAM, apiTeamStatus, callApiProvider, configuredTeam, isProviderConfigured, modelOf } from './apiTeam.js';
import { nexusAssignments } from '../src/shared/nexusAurelia.js';
import { buildRagCorpus, describeAgentWorkstationTool, retrieveRelevantKnowledge } from '../src/shared/ragEngine.js';

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = GEMINI_KEY()?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function isGeminiConfigured(): boolean {
  return Boolean(GEMINI_KEY()?.trim());
}

// --- NVIDIA Build (free endpoints, OpenAI-compatible) ---------------------
// Server-side only: NVIDIA_API_KEY never reaches the browser. Default model
// Kimi K3.1 Pro (coding/agents), fallbacks MiniMax M3.1 Flash and GLM 5.3
// Flash, Nemotron 3 Ultra 550B (1M context, planning/fast code); all configurable via env because NVIDIA rotates free endpoints.
// Gemini stays as final fallback when its key is present.
export const NVIDIA_DEFAULT_MODEL = 'moonshotai/kimi-k3.1-pro';
export const NVIDIA_DEFAULT_FALLBACKS = ['minimaxai/minimax-m3.1-flash', 'z-ai/glm-5.3-flash', 'nvidia/nemotron-3-ultra-550b-a55b'];

export function getNvidiaModels(): string[] {
  const primary = process.env.NVIDIA_MODEL?.trim() || NVIDIA_DEFAULT_MODEL;
  const fallbacks = (process.env.NVIDIA_FALLBACK_MODELS?.trim()
    ? process.env.NVIDIA_FALLBACK_MODELS.split(',').map((m) => m.trim()).filter(Boolean)
    : NVIDIA_DEFAULT_FALLBACKS);
  return [...new Set([primary, ...fallbacks])];
}

export function isNvidiaConfigured(): boolean {
  return Boolean(process.env.NVIDIA_API_KEY?.trim());
}

export function nvidiaStatus(): { configured: boolean; model: string; fallbackModels: string[] } {
  const models = getNvidiaModels();
  return { configured: isNvidiaConfigured(), model: models[0], fallbackModels: models.slice(1) };
}

export function activeAiProvider(): 'nvidia' | 'gemini' | 'team' | 'none' {
  if (isNvidiaConfigured()) return 'nvidia';
  if (configuredTeam().length) return 'team';
  if (isGeminiConfigured()) return 'gemini';
  return 'none';
}

export function aiProvidersStatus() {
  const models = getNvidiaModels();
  return [
    ...PROVIDER_ROLES.map((r, i) => ({
      id: r.id as string, label: r.label, role: r.role,
      model: r.id === 'gemini' ? GEMINI_MODEL : (models[i] ?? models[0]),
      configured: r.id === 'gemini' ? isGeminiConfigured() : isNvidiaConfigured(),
      keyEnv: r.id === 'gemini' ? 'GEMINI_API_KEY' : 'NVIDIA_API_KEY',
      freeNote: r.id === 'gemini' ? 'free tier Google AI Studio' : 'endpoint gratuiti NVIDIA Build',
    })),
    ...apiTeamStatus(),
  ];
}

export interface ProviderDiagnostic { id:string; label:string; provider:string; model:string; endpoint:string; configured:boolean; status:'OK'|'ERRORE'|'CONFIGURAZIONE NECESSARIA'|'NON TESTATO'; latencyMs:number|null; testedAt:string|null; error:string|null; limits:string; assignedAgents:string[] }
const providerDiagnostics = new Map<string, ProviderDiagnostic>();
function assignedAgentsFor(id:string){ return nexusAssignments(30).filter(a=>a.modelId===id).map(a=>`${String(a.index+1).padStart(2,'0')} ${a.role}`); }
export function aiProviderDiagnostics(): ProviderDiagnostic[] {
  const models=getNvidiaModels(); const base=(process.env.NVIDIA_BASE_URL?.trim()||'https://integrate.api.nvidia.com/v1').replace(/\/+$/,'');
  const rows:ProviderDiagnostic[] = PROVIDER_ROLES.map((r,i)=>{
    const configured=r.id==='gemini'?isGeminiConfigured():isNvidiaConfigured();
    const fallback:ProviderDiagnostic={id:r.id,label:r.label,provider:r.id==='gemini'?'Google':'NVIDIA Build',model:r.id==='gemini'?GEMINI_MODEL:(models[i]??models[0]),endpoint:r.id==='gemini'?'Google GenAI interactions (server SDK)':`${base}/chat/completions`,configured,status:configured?'NON TESTATO':'CONFIGURAZIONE NECESSARIA',latencyMs:null,testedAt:null,error:configured?null:`Impostare ${r.id==='gemini'?'GEMINI_API_KEY':'NVIDIA_API_KEY'} solo env server`,limits:r.id==='gemini'?'free tier Google AI Studio':'NVIDIA free endpoint, limiti/rotazione modelli, locale max 30 rpm default',assignedAgents:r.id==='gemini'?['verifica web/fonti squadra']:assignedAgentsFor(r.id)};
    return providerDiagnostics.get(r.id) ?? fallback;
  });
  for(const p of API_TEAM){
    const configured=isProviderConfigured(p);
    rows.push(providerDiagnostics.get(p.id) ?? {id:p.id,label:p.label,provider:p.label,model:modelOf(p)||'(deployment da impostare)',endpoint:p.kind==='azure'?'Azure OpenAI deployment chat/completions':`${p.baseUrl}/chat/completions`,configured,status:configured?'NON TESTATO':'CONFIGURAZIONE NECESSARIA',latencyMs:null,testedAt:null,error:configured?null:`Impostare ${p.keyEnvs.join(' o ')} solo env server`,limits:p.freeNote,assignedAgents:['squadra opzionale / fallback orchestrazione']});
  }
  return rows;
}
export async function testAiProviders(timeoutMs=75_000): Promise<ProviderDiagnostic[]> {
  const deadline=Date.now()+timeoutMs; const models=getNvidiaModels();
  const run=async(row:ProviderDiagnostic,fn:()=>Promise<string>)=>{
    if(!row.configured){providerDiagnostics.set(row.id,row);return row;}
    const start=Date.now();
    try{ const text=await fn(); const done={...row,status:'OK' as const,latencyMs:Date.now()-start,testedAt:new Date().toISOString(),error:text?null:'risposta vuota'}; providerDiagnostics.set(row.id,done); return done; }
    catch(e){ const done={...row,status:'ERRORE' as const,latencyMs:Date.now()-start,testedAt:new Date().toISOString(),error:e instanceof Error?e.message:String(e)}; providerDiagnostics.set(row.id,done); return done; }
  };
  const rows=aiProviderDiagnostics(); const jobs:Promise<ProviderDiagnostic>[]=[];
  PROVIDER_ROLES.filter(r=>r.id!=='gemini').forEach((r,i)=>{ const row=rows.find(x=>x.id===r.id)!; jobs.push(run(row,()=>callNvidiaModel(models[i]??models[0],'Rispondi solo: OK','Test connessione Nexus Aurelia.',deadline))); });
  const geminiRow=rows.find(x=>x.id==='gemini')!;
  jobs.push(run(geminiRow,async()=>{ const ai=createGeminiClient(); if(!ai) throw new Error('GEMINI_API_KEY non configurata'); const interaction=await Promise.race([ai.interactions.create({model:GEMINI_MODEL,input:'Rispondi solo: OK',store:false}),new Promise<never>((_,rej)=>setTimeout(()=>rej(new Error('Gemini timeout')),Math.max(1000,deadline-Date.now())))]); return (interaction.output_text??'').trim(); }));
  for(const p of API_TEAM){ const row=rows.find(x=>x.id===p.id)!; jobs.push(run(row,()=>callApiProvider(p,'Rispondi solo: OK','Test connessione Nexus Aurelia.',deadline))); }
  await Promise.all(jobs); return aiProviderDiagnostics();
}

export interface OrchestratedResult {
  text: string;
  contributions: Array<{ provider: string; model: string; role: string; ok: boolean; text: string }>;
}

// All APIs together in parallel, each with its role; deterministic synthesis,
// per-provider fallback errors reported honestly, rate limits via NVIDIA slot.
export async function orchestrateAllApis(task: string, timeoutMs = 45_000): Promise<OrchestratedResult> {
  const deadline = Date.now() + timeoutMs;
  const models = getNvidiaModels();
  const jobs: Array<Promise<OrchestratedResult['contributions'][number]>> = [];
  if (isNvidiaConfigured()) {
    PROVIDER_ROLES.filter((r) => r.id !== 'gemini').forEach((r, i) => {
      const model = models[i] ?? models[0];
      jobs.push(callNvidiaModel(model,
        `${CENTRAMIND_PHOTO_BRIEF}\n\nCOMPITO: ${task}\nIl tuo ruolo: ${r.role}. Rispondi concreto, massimo 8 punti, niente invenzioni.`,
        'Sei un agente Centramind. Italiano semplice, prove reali, MT5 solo DEMO, soldi reali bloccati.', deadline)
        .then((text) => ({ provider: r.id, model, role: r.role, ok: true, text }))
        .catch((e) => ({ provider: r.id, model, role: r.role, ok: false, text: e instanceof Error ? e.message : String(e) })));
    });
  }
  for (const p of configuredTeam()) {
    jobs.push(callApiProvider(p,
      `${CENTRAMIND_PHOTO_BRIEF}\n\nCOMPITO: ${task}\nIl tuo ruolo: ${p.role}. Rispondi concreto, massimo 8 punti, niente invenzioni.`,
      'Sei un agente Centramind. Italiano semplice, prove reali, MT5 solo DEMO, soldi reali bloccati.', deadline)
      .then((text) => ({ provider: p.id, model: modelOf(p), role: p.role, ok: true, text }))
      .catch((e) => ({ provider: p.id, model: modelOf(p), role: p.role, ok: false, text: e instanceof Error ? e.message : String(e) })));
  }
  if (isGeminiConfigured()) {
    jobs.push(generateAiText(`${CENTRAMIND_PHOTO_BRIEF}\n\nCOMPITO: ${task}\nIl tuo ruolo: verifica web/fonti, limiti reali. Massimo 8 punti.`,
      'Sei un agente Centramind. Italiano semplice, fonti reali.', Math.max(5_000, deadline - Date.now()), { geminiWebSearch: true })
      .then((r) => ({ provider: 'gemini', model: r.model, role: PROVIDER_ROLES.find((r) => r.id === 'gemini')!.role, ok: r.provider === 'gemini', text: r.text }))
      .catch((e) => ({ provider: 'gemini', model: GEMINI_MODEL, role: PROVIDER_ROLES.find((r) => r.id === 'gemini')!.role, ok: false, text: e instanceof Error ? e.message : String(e) })));
  }
  if (!jobs.length) throw new Error('Nessuna API configurata: imposta NVIDIA_API_KEY, GEMINI_API_KEY o una chiave della squadra API sul server.');
  const contributions = await Promise.all(jobs);
  const ok = contributions.filter((c) => c.ok);
  if (!ok.length) throw new Error(`Tutte le API fallite: ${contributions.map((c) => `${c.provider}: ${c.text}`).join(' | ')}`);
  const text = [
    `Tutte le API insieme: ${ok.length}/${contributions.length} provider hanno risposto in parallelo.`,
    ...contributions.map((c) => `\n[${c.provider} · ${c.model} · ${c.role}] ${c.ok ? '' : 'FALLITO: '}${c.text}`),
    '\nSintesi: tutta la squadra configurata lavora in parallelo coi suoi ruoli (NVIDIA, Microsoft, OpenRouter, Groq, Cerebras, Mistral, Cohere, Hugging Face, Together, DeepSeek, xAI, OpenAI, Claude, Gemini); chi non ha chiave non lavora e viene dichiarato, se un provider cade gli altri continuano.',
  ].join('\n');
  return { text, contributions };
}

// Free tier is rate limited (published ceiling about 40 req/min/account):
// space request starts and cap concurrency inside this process. On Vercel
// each warm instance has its own counter, so keep the default conservative.
let nvidiaLastStartAt = 0;
let nvidiaInFlight = 0;
const nvidiaWaiters: Array<() => void> = [];

async function acquireNvidiaSlot(deadline: number): Promise<void> {
  const maxRpm = Math.max(1, Math.min(40, Number(process.env.NVIDIA_MAX_RPM) || 30));
  const minGapMs = Math.ceil(60_000 / maxRpm);
  while (nvidiaInFlight >= 2) {
    if (Date.now() > deadline) throw new Error('NVIDIA: coda locale piena, riprova tra qualche secondo.');
    await new Promise<void>((resolve) => { nvidiaWaiters.push(resolve); setTimeout(resolve, 250); });
  }
  const waitMs = nvidiaLastStartAt + minGapMs - Date.now();
  if (waitMs > 0) {
    if (Date.now() + waitMs > deadline) throw new Error('NVIDIA: limite locale richieste/minuto, riprova tra qualche secondo.');
    await new Promise((r) => setTimeout(r, waitMs));
  }
  nvidiaLastStartAt = Date.now();
  nvidiaInFlight += 1;
}

function releaseNvidiaSlot(): void {
  nvidiaInFlight = Math.max(0, nvidiaInFlight - 1);
  nvidiaWaiters.shift()?.();
}

export interface AiTextResult {
  text: string;
  provider: string;
  model: string;
  sources: GroundedSource[];
}

async function callNvidiaModel(
  model: string,
  prompt: string,
  systemInstruction: string,
  deadline: number,
): Promise<string> {
  const apiKey = process.env.NVIDIA_API_KEY?.trim();
  if (!apiKey) throw new Error('NVIDIA_API_KEY non configurata sul server.');
  const baseUrl = (process.env.NVIDIA_BASE_URL?.trim() || 'https://integrate.api.nvidia.com/v1').replace(/\/+$/, '');
  await acquireNvidiaSlot(deadline);
  try {
    const remaining = deadline - Date.now();
    if (remaining <= 500) throw new Error('NVIDIA: timeout prima della chiamata.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), remaining);
    let res: Response;
    try {
      res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: prompt },
          ],
          temperature: 0.4,
          max_tokens: 256,
          stream: false,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      const retryAfter = res.headers.get('retry-after');
      const detail = res.status === 429
        ? `limite gratuito NVIDIA raggiunto (429${retryAfter ? `, riprova tra ${retryAfter}s` : ''})`
        : res.status === 401 || res.status === 403
          ? `chiave NVIDIA rifiutata (${res.status}): controlla NVIDIA_API_KEY sul server`
          : res.status === 404 || res.status === 410
            ? `modello ${model} non più disponibile gratis (${res.status})`
            : `errore NVIDIA ${res.status} su ${model}`;
      const err = new Error(detail) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    const data = (await parseRes(res)) as {
      choices?: Array<{ message?: { content?: string | Array<{ type?: string; text?: string }> } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    const text = (typeof content === 'string'
      ? content
      : Array.isArray(content)
        ? content.map((part) => part.text ?? '').join('')
        : '').trim();
    if (!text) throw new Error(`NVIDIA ${model}: risposta vuota.`);
    return text;
  } finally {
    releaseNvidiaSlot();
  }
}

// One entry point for every agent LLM call: NVIDIA chain first when its key
// is present, Gemini as fallback. Honest combined error, never any secret.
export async function generateAiText(
  prompt: string,
  systemInstruction: string,
  timeoutMs = 20_000,
  opts: { geminiWebSearch?: boolean } = {},
): Promise<AiTextResult> {
  const deadline = Date.now() + timeoutMs;
  const errors: string[] = [];

  if (isNvidiaConfigured()) {
    for (const model of getNvidiaModels()) {
      if (Date.now() > deadline - 500) break;
      try {
        const text = await callNvidiaModel(model, prompt, systemInstruction, deadline);
        return { text, provider: 'nvidia', model, sources: [] };
      } catch (err) {
        const status = (err as { status?: number }).status;
        errors.push(err instanceof Error ? err.message : String(err));
        // 429/401/403 are account-wide: other models will fail the same way.
        if (status === 429 || status === 401 || status === 403) break;
      }
    }
  }

  for (const p of configuredTeam()) {
    if (Date.now() > deadline - 500) break;
    try {
      const text = await callApiProvider(p, prompt, systemInstruction, deadline);
      return { text, provider: p.id, model: modelOf(p), sources: [] };
    } catch (err) { errors.push(err instanceof Error ? err.message : String(err)); }
  }

  const ai = createGeminiClient();
  if (ai) {
    const remaining = Math.max(1_000, deadline - Date.now());
    const interaction = await Promise.race([
      ai.interactions.create({
        model: GEMINI_MODEL,
        input: prompt,
        system_instruction: systemInstruction,
        ...(opts.geminiWebSearch ? { tools: [{ type: 'google_search' as const }] } : {}),
        store: false,
      }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Gemini timeout')), remaining)),
    ]);
    const text = (interaction.output_text ?? '').trim();
    if (!text) throw new Error('Risposta AI vuota dal server.');
    return { text, provider: 'gemini', model: GEMINI_MODEL, sources: extractUrlCitations(interaction.steps) };
  }

  if (!isNvidiaConfigured() && !configuredTeam().length) {
    throw new Error('Nessun motore AI configurato sul server: imposta NVIDIA_API_KEY (gratis), GEMINI_API_KEY o una chiave squadra API nelle variabili del server.');
  }
  throw new Error(`Motore AI non disponibile adesso: ${errors.join(' | ') || 'timeout'}. Riprova tra qualche secondo.`);
}

export interface GroundedSource {
  title: string;
  url: string;
}

function extractUrlCitations(steps: unknown): GroundedSource[] {
  const results: GroundedSource[] = [];
  const seen = new Set<string>();
  if (!Array.isArray(steps)) return results;

  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as { type?: string; content?: Array<{ type?: string; annotations?: Array<{ type?: string; url?: string; title?: string }> }> };
    if (s.type !== 'model_output' || !Array.isArray(s.content)) continue;
    for (const block of s.content) {
      if (block.type !== 'text' || !Array.isArray(block.annotations)) continue;
      for (const ann of block.annotations) {
        if (ann.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
          try {
            const parsed = new URL(ann.url);
            if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
              seen.add(ann.url);
              results.push({ title: ann.title || parsed.hostname, url: ann.url });
            }
          } catch {
            // Skip invalid URL
          }
        }
      }
    }
  }
  return results;
}

export interface AiStudyResult {
  conceptLearned: string;
  hypothesis: string;
  strategyName: string;
  strategyKey: 'ema_cross_trend' | 'rsi_mean_reversion' | 'volatility_breakout' | 'regime_adaptive_combo';
  isNovelStrategy: boolean;
  authorOrSource: string;
  verifiedUrl: string | null;
  urlVerifiedType: 'web_grounded' | 'curated_library';
  collaborators: string[];
  sources: GroundedSource[];
}

function chooseStrategyKeyForBook(book: LibraryBook): AiStudyResult['strategyKey'] {
  if (book.category === 'Statistica' || book.category === 'Psicologia') return 'rsi_mean_reversion';
  if (book.category === 'Crypto' || book.category === 'Market Microstructure') return 'volatility_breakout';
  if (book.category === 'Quant & Backtest' || book.category === 'Rischio' || book.category === 'Macro') {
    return 'regime_adaptive_combo';
  }
  return 'ema_cross_trend';
}

export async function runAiStudyWithSearch(
  agent: Agent,
  book: LibraryBook,
  collaborators: Agent[],
  sampleMarket: MarketSnapshot | null,
  customQuery?: string | null,
): Promise<AiStudyResult> {
  const publicCtx = await fetchRealPublicStudyContext(book, customQuery);

  const marketCtx = sampleMarket?.price
    ? `Contesto reale attuale: ${sampleMarket.symbol} = ${sampleMarket.price} (${sampleMarket.source}, stato ${sampleMarket.status}).`
    : 'Nessun prezzo live selezionato al momento.';
  const publicLine = publicCtx
    ? `Fonte pubblica recuperata adesso (${publicCtx.sourceLabel}): "${publicCtx.title}" (${publicCtx.url}) — Sintesi reale: ${publicCtx.summary}`
    : '';

  if (activeAiProvider() !== 'none') {
    try {
      const prompt = [
        `Sei ${agent.name} (${agent.role}, reparto ${agent.department}), un AI Trading Agent di un ufficio trading quantitativo serio.`,
        `Stai studiando la fonte pubblica reale: "${book.title}" di ${book.author} (${book.url}).`,
        `Concetto di partenza verificato: ${book.keyConcept}.`,
        publicLine,
        `Collaboratori del ciclo di studio: ${collaborators.map((c) => `${c.name} (${c.role})`).join(', ')}.`,
        `La tua memoria recente: ${agent.memoryNotes.slice(0, 4).join(' | ')}`,
        marketCtx,
        `Cerca sul web fonti pubbliche verificabili aggiornate sul tema (microstruttura, rischio, statistica, strategie sistematiche o bias di backtest).`,
        `REGOLE FERREE:`,
        `- Scrivi in italiano semplice, chiaro, concreto.`,
        `- Non inventare numeri di pagina, citazioni testuali false, né dichiarare di aver letto un libro protetto da copyright per intero.`,
        `- Non promettere mai guadagni, non dire mai "metodo sicuro" o "senza rischio".`,
        `- Rispondi SOLO in questo formato strutturato con le 5 righe esatte:`,
        `CONCETTO: <max 2 frasi chiare su ciò che hai imparato>`,
        `IPOTESI: <1 ipotesi testabile e falsificabile sui mercati reali>`,
        `STRATEGIA: <nome conciso della strategia da testare fuori campione>`,
        `CHIAVE: <uno tra: ema_cross_trend | rsi_mean_reversion | volatility_breakout | regime_adaptive_combo>`,
        `INNOVATIVA: <SI oppure NO>`,
      ]
        .filter(Boolean)
        .join('\n');

      const aiResult = await generateAiText(
        prompt,
        'Sei un ricercatore quantitativo AI rigoroso e trasparente. Rispondi solo con fatti verificabili e fonti reali.',
        25_000,
        { geminiWebSearch: true },
      );

      const text = aiResult.text;
      if (text) {
        const sources = aiResult.sources;
        const pick = (label: string): string => {
          const regex = new RegExp(`^${label}:\\s*(.+)$`, 'im');
          return (text.match(regex)?.[1] ?? '').trim();
        };

        const conceptLearned = pick('CONCETTO') || text.slice(0, 260);
        const hypothesis =
          pick('IPOTESI') ||
          'Verificare fuori campione se il filtro riduce il drawdown rispetto al buy-and-hold dopo spread e slippage.';
        const strategyName = pick('STRATEGIA') || `${book.category} — Test OOS`;
        const rawKey = pick('CHIAVE').toLowerCase();
        const strategyKey: AiStudyResult['strategyKey'] =
          rawKey.includes('rsi')
            ? 'rsi_mean_reversion'
            : rawKey.includes('breakout')
              ? 'volatility_breakout'
              : rawKey.includes('combo') || rawKey.includes('regime')
                ? 'regime_adaptive_combo'
                : 'ema_cross_trend';
        const isNovelStrategy = pick('INNOVATIVA').toUpperCase().startsWith('S');

        const extraSources = publicCtx ? [{ title: publicCtx.title, url: publicCtx.url }, ...sources] : sources;
        const verifiedUrl = sources[0]?.url ?? publicCtx?.url ?? book.url;
        const urlVerifiedType: AiStudyResult['urlVerifiedType'] =
          sources[0]?.url || publicCtx?.url ? 'web_grounded' : 'curated_library';
        const authorOrSource = sources[0]?.title
          ? `${book.author} + ${sources[0].title}`
          : publicCtx
            ? `${book.author} + ${publicCtx.title}`
            : book.author;

        return {
          conceptLearned,
          hypothesis,
          strategyName,
          strategyKey,
          isNovelStrategy,
          authorOrSource,
          verifiedUrl,
          urlVerifiedType,
          collaborators: collaborators.map((c) => `${c.name} (${c.role})`),
          sources: extraSources,
        };
      }
    } catch (err) {
      console.warn('[AI Study] Fallback su fonte pubblica arXiv/Wikipedia:', err instanceof Error ? err.message : err);
    }
  }

  // Real public literature fallback (arXiv q-fin / Wikipedia REST API + verified catalog card + real candle backtest)
  const fallbackKey = chooseStrategyKeyForBook(book);
  const marketTarget = sampleMarket?.symbol ?? 'BTCUSD';
  const summarySnippet = publicCtx
    ? `Studio integrato con fonte pubblica reale (${publicCtx.sourceLabel}: "${publicCtx.title}"). ${book.keyConcept}`
    : `Scheda verificata "${book.title}" (${book.author}): ${book.keyConcept}`;

  return {
    conceptLearned: summarySnippet,
    hypothesis: `Verificare fuori campione su ${marketTarget} (split 60/40 con spread e slippage reali) se l'approccio di ${book.category} riduce il drawdown mantenendo PF > 1.0.`,
    strategyName: `${book.category} — Verifica OOS su ${marketTarget}`,
    strategyKey: fallbackKey,
    isNovelStrategy: fallbackKey === 'regime_adaptive_combo',
    authorOrSource: publicCtx ? `${book.author} + ${publicCtx.title}` : book.author,
    verifiedUrl: publicCtx?.url ?? book.url,
    urlVerifiedType: publicCtx ? 'web_grounded' : 'curated_library',
    collaborators: collaborators.map((c) => `${c.name} (${c.role})`),
    sources: publicCtx ? [{ title: publicCtx.title, url: publicCtx.url }] : [{ title: book.title, url: book.url }],
  };
}

export async function runAgentCollaborationTurnAi(params: {
  state: PersistentDbState;
  fromAgent: Agent;
  toAgent: Agent;
  topic: string;
  focusSnap: MarketSnapshot | null;
}): Promise<{ message: string; reply: string; memorySaved: string }> {
  const { state, fromAgent, toAgent, topic, focusSnap } = params;
  const openTrades = state.paperTrades.filter((t) => t.status === 'APERTO');
  const latestStudy = state.studies[0] ?? null;
  const highNews = state.news.filter((n) => n.riskImpact === 'ALTO').slice(0, 2);

  const fromPersona = fromAgent.personality
    ? `Archetipo: ${fromAgent.personality.archetype}; Tono: ${fromAgent.personality.tone}; Stile: ${fromAgent.personality.speakingStyle}; Focus: ${fromAgent.personality.focusBias}`
    : fromAgent.role;
  const toPersona = toAgent.personality
    ? `Archetipo: ${toAgent.personality.archetype}; Tono: ${toAgent.personality.tone}; Stile: ${toAgent.personality.speakingStyle}; Focus: ${toAgent.personality.focusBias}`
    : toAgent.role;
  const fromMemStruct = state.structuredMemories
    .filter((m) => m.agentId === fromAgent.id || m.category === 'SHARED')
    .slice(0, 3)
    .map((m) => `[${m.category}] ${m.text}`)
    .join(' | ');
  const toMemStruct = state.structuredMemories
    .filter((m) => m.agentId === toAgent.id || m.category === 'ERROR')
    .slice(0, 3)
    .map((m) => `[${m.category}] ${m.text}`)
    .join(' | ');

  const snapLine = focusSnap?.price
    ? `${focusSnap.symbol}: prezzo ${focusSnap.price} (${focusSnap.status}, 24h ${focusSnap.change24hPct ?? 'N/D'}%, trend 1h ${focusSnap.mtf[0]?.trend ?? 'N/D'}, RSI ${focusSnap.mtf[0]?.rsi14 ?? 'N/D'}, ATR ${focusSnap.mtf[0]?.atr14 ?? 'N/D'})`
    : 'Nessun feed mercato specifico selezionato.';

  if (activeAiProvider() !== 'none') {
    try {
      const prompt = [
        `Simula uno scambio operativo BREVE, reale e professionale tra due AI Trading Agents della Intelligence City (possono fare domande, contestare prove, ammettere limiti o errori passati):`,
        `- MITTENTE: ${fromAgent.codeNumber ?? ''} ${fromAgent.name} (${fromAgent.role}) — ${fromPersona} — Memoria: ${fromMemStruct || fromAgent.memoryNotes.slice(0, 4).join(' | ')}`,
        `- DESTINATARIO: ${toAgent.codeNumber ?? ''} ${toAgent.name} (${toAgent.role}) — ${toPersona} — Memoria: ${toMemStruct || toAgent.memoryNotes.slice(0, 4).join(' | ')}`,
        `ARGOMENTO: ${topic}`,
        `DATI REALI DEL DATABASE:`,
        `- Asset focus: ${snapLine}`,
        `- Trade PAPER aperti (${openTrades.length}): ${openTrades.slice(0, 3).map((t) => `${t.ticketId} ${t.symbol} ${t.direction} PnL ${t.pnlEur}€`).join('; ') || 'nessuno'}`,
        `- Ultimo studio salvato: ${latestStudy ? `"${latestStudy.title}" -> ${latestStudy.outcome}` : 'nessuno'}`,
        `- News alto rischio: ${highNews.map((n) => n.title).join('; ') || 'nessuna'}`,
        `- Stato sicurezza: KillSwitch=${state.killSwitchActive ? 'ON' : 'OFF'}, Hold=${state.tradingHoldActive ? 'ON' : 'OFF'}, ModalitàRicerca=${state.researchModeActive ? 'ON' : 'OFF'}, PAPER sim risk=${state.config.paperSimulationRiskPct ?? 1}%, MT5 Demo cap=${state.config.maxRiskPerTradePct}%, soldi reali bloccati.`,
        `Rispondi SOLO con 3 righe esatte in italiano professionale naturale:`,
        `MESSAGGIO: <cosa chiede, segnala o contesta ${fromAgent.name} (1-2 frasi concrete con numeri veri o ricordi)>`,
        `RISPOSTA: <come risponde, verifica o frena ${toAgent.name} secondo la propria personalità (1-2 frasi concrete)>`,
        `MEMORIA: <1 frase sintetica di conclusione verificabile da salvare nella memoria condivisa>`,
      ].join('\n');

      const aiResult = await generateAiText(
        prompt,
        'Sei un coordinatore di team quantitativo serio. Solo fatti veri dal DB, zero invenzioni, italiano chiaro.',
        20_000,
      );

      const text = aiResult.text;
      const pick = (lbl: string) => (text.match(new RegExp(`^${lbl}:\\s*(.+)$`, 'im'))?.[1] ?? '').trim();
      const message = pick('MESSAGGIO');
      const reply = pick('RISPOSTA');
      const memorySaved = pick('MEMORIA');
      if (message && reply) {
        return {
          message,
          reply,
          memorySaved: memorySaved || `${fromAgent.name} ↔ ${toAgent.name} su ${focusSnap?.symbol ?? topic}: ${reply.slice(0, 120)}`,
        };
      }
    } catch {
      // Deterministic real-data collaboration fallback below
    }
  }

  // Deterministic grounded peer consultation using real DB metrics, roles, and stored memoryNotes
  const priorMem = fromAgent.memoryNotes[1] ? ` (memoria: "${fromAgent.memoryNotes[1].slice(0, 68)}")` : '';
  const tf1h = focusSnap?.mtf[0];
  const msg = focusSnap?.price
    ? `${toAgent.name.split(' ')[0]}, su ${focusSnap.symbol} quota ${focusSnap.price} (${focusSnap.change24hPct != null ? `${focusSnap.change24hPct >= 0 ? '+' : ''}${focusSnap.change24hPct}%` : 'N/D'} 24h, trend ${tf1h?.trend ?? 'N/D'}, RSI ${tf1h?.rsi14 ?? 'N/D'}, ATR ${tf1h?.atr14 != null ? tf1h.atr14.toPrecision(4) : 'N/D'}). Chiedo conferma prima di procedere.${priorMem}`
    : `${toAgent.name.split(' ')[0]}, verifichiamo "${topic}": ${openTrades.length} posizioni PAPER aperte e ${state.studies.length} studi in archivio.`;

  const rep =
    toAgent.id === 'risk_manager'
      ? `Attenzione ${fromAgent.name.split(' ')[0]}: MT5 Demo resta bloccato a ${state.config.maxRiskPerTradePct}% per trade (${openTrades.length}/${state.config.maxOpenPositions} posizioni). Non approvo ingressi senza SL/TP e controllo correlazione.`
      : toAgent.id === 'auditor'
        ? `Non approvo finché non verifichiamo i risultati OOS: ultimo studio "${latestStudy?.title ?? 'in corso'}" (${latestStudy?.outcome ?? 'ATTESA'}). Registro la riserva nei log.`
        : toAgent.id === 'watchdog'
          ? `Controllato feed e spread (${focusSnap ? `${focusSnap.symbol} ${focusSnap.spreadPctDeclared}%` : 'watchlist'}): ${highNews.length > 0 ? `rilevata news macro ad alto impatto ("${highNews[0].title.slice(0, 48)}"), applico veto cautelativo.` : 'nessuna anomalia critica rilevata nei feed live.'}`
          : toAgent.id === 'backtest_eng'
            ? `Prima di promuovere l’ipotesi servono test OOS 60/40 e Monte Carlo con costi reali. Ultimo studio: "${latestStudy?.title ?? 'in corso'}" (${latestStudy?.outcome ?? 'ATTESA'}).`
            : `Ricevuto ${fromAgent.name.split(' ')[0]}: ho incrociato i dati live e salvo questa conclusione nella memoria condivisa (${focusSnap?.symbol ?? 'portafoglio'}).`;

  return {
    message: msg,
    reply: rep,
    memorySaved: `Confronto ${fromAgent.codeNumber ?? ''} ${fromAgent.name.split(' ')[0]} ↔ ${toAgent.codeNumber ?? ''} ${toAgent.name.split(' ')[0]} (${focusSnap?.symbol ?? topic}): ${rep.slice(0, 120)}`,
  };
}

export async function runOwnerChatReply(
  state: PersistentDbState,
  targetAgent: Agent | null,
  ownerMessage: string,
  directiveSummary?: string,
  executionReport?: string,
): Promise<{ text: string; speakerName: string; speakerId: string; sources: GroundedSource[] }> {

  const openMarkets = state.markets.filter((m) => m.status === 'APERTO' && m.price !== null);
  const closedMarkets = state.markets.filter((m) => m.status === 'CHIUSO');
  const unavailMarkets = state.markets.filter((m) => m.status === 'DATA UNAVAILABLE');
  const openTrades = state.paperTrades.filter((t) => t.status === 'APERTO');
  const closedTrades = state.paperTrades.filter((t) => t.status === 'CHIUSO');
  const recentLogs = state.auditLogs.slice(0, 8).map((l) => `- [${l.category}] ${l.agentName}: ${l.message}`).join('\n');
  const recentStudies = state.studies.slice(0, 5).map((s) => `- ${s.agentName}: "${s.title}" -> ${s.outcome}`).join('\n');
  const recentDialogues = state.agentDialogues
    .slice(0, 5)
    .map((d) => `- ${d.fromAgentName} -> ${d.toAgentName} (${d.symbol ?? d.topic}): "${d.message.slice(0, 80)}" | Risposta: "${d.reply.slice(0, 80)}"`)
    .join('\n');
  const marketLines = state.markets
    .slice(0, 14)
    .map((m) => `${m.symbol}: ${m.price ?? 'DATA UNAVAILABLE'} (${m.change24hPct ?? 'N/D'}%, ${m.mtf[0]?.trend ?? 'N/D'}, RSI ${m.mtf[0]?.rsi14 ?? 'N/D'}, ${m.status})`)
    .join('; ');
  const openTradeLines = openTrades
    .slice(0, 6)
    .map((t) => `${t.ticketId} ${t.symbol} ${t.direction} @ ${t.entryPrice} -> ora ${t.currentPrice} (SL ${t.stopLoss}, TP ${t.takeProfit}, PnL ${t.pnlEur}€)`)
    .join(' | ');

  const speaker = targetAgent ?? state.agents.find((a) => a.id === 'chief') ?? state.agents[0];
  const chiefMemories = (state.agents.find((a) => a.id === 'chief')?.memoryNotes ?? []).slice(0, 12).join(' | ');
  const toolInfo = describeAgentWorkstationTool(speaker);
  const ragCorpus = buildRagCorpus({
    structuredMemories: state.structuredMemories,
    studies: state.studies,
    dialogues: state.agentDialogues,
    library: REAL_LIBRARY_CATALOG,
  });
  const archivedDocs = await searchArchivedMemory(ownerMessage, speaker.id).catch(() => []);
  const ragMatches = retrieveRelevantKnowledge([...ragCorpus, ...archivedDocs], ownerMessage, {
    agentId: speaker.id,
    specialties: speaker.specialties,
    topK: 8,
  });
  const ragBlock = ragMatches.length
    ? ragMatches.map((r) => `- [${r.sourceType}/${r.category}] ${r.title}: ${r.content.slice(0, 180)}`).join('\n')
    : '  (Nessun documento RAG specifico corrispondente alla query.)';
  const speakerPersona = speaker.personality
    ? `Archetipo: ${speaker.personality.archetype}; Tono: ${speaker.personality.tone}; Stile: ${speaker.personality.speakingStyle}.`
    : '';
  const scopeLabel = targetAgent
    ? `Rispondi come ${targetAgent.codeNumber ?? ''} ${targetAgent.name} (${targetAgent.role}, reparto ${targetAgent.department}). Postazione software attiva: ${toolInfo.software} (${toolInfo.taskLabel}). ${speakerPersona} La tua memoria personale persistente: ${targetAgent.memoryNotes.slice(0, 12).join(' | ')}. Studi completati: ${targetAgent.studyCount}.`
    : `Rispondi come ${speaker.codeNumber ?? ''} ${speaker.name} (${speaker.role}) a nome dei ${state.agents.filter((a) => !a.fired && !a.poweredOff).length}/${state.agents.length} AI Trading Agents attivi della Intelligence City (${state.agents.filter((a) => a.fired).length} licenziati). Postazione software attiva: ${toolInfo.software}. ${speakerPersona} Memoria storica del team: ${chiefMemories}.`;

  const prompt = [
    scopeLabel,
    `Sei un AI Trading Agent professionale e rigoroso: presentati con nome e ruolo, senza attribuirti esperienze umane, conti reali o risultati non registrati. Rispondi in italiano chiaro, preciso, ricordando sempre ordini precedenti, dialoghi tra colleghi e dati reali.`,
    `DATI REALI ATTUALI DEL DATABASE (usa SOLO questi, non inventare nulla):`,
    `- Ultimo scan mercati: ${state.lastScanAt ?? 'MAI ESEGUITO'} (stato: ${state.lastScanStatus})`,
    `- Mercati: ${openMarkets.length} APERTI, ${closedMarkets.length} CHIUSI, ${unavailMarkets.length} DATA UNAVAILABLE`,
    `- Quotazioni reali live: ${marketLines || 'Nessun dato ancora.'}`,
    `- Studi reali in DB (${state.studies.length}):\n${recentStudies || '  (Nessuno studio ancora salvato.)'}`,
    `- Collaborazioni recenti tra colleghi:\n${recentDialogues || '  (Nessun dialogo registrato ancora.)'}`,
    `- CONOSCENZA RECUPERATA VIA RAG (BM25 memoria attiva + archivio PostgreSQL, ${ragCorpus.length + archivedDocs.length} documenti):\n${ragBlock}`,
    `- Decisioni/veti salvati: ${state.decisions.length} | Memorie strutturate (6 strati): ${state.structuredMemories.length}`,
    `- Trade PAPER aperti (${openTrades.length}): ${openTradeLines || 'nessuno'}. Chiusi: ${closedTrades.length}.`,
    `- Capitale PAPER: ${state.config.paperCapitalEur} EUR, rischio simulazione PAPER: ${state.config.paperSimulationRiskPct ?? 1}%, rischio max MT5 Demo: ${state.config.maxRiskPerTradePct}%, daily stop: -${state.config.maxDailyStopPct}%`,
    `- Sicurezza: KillSwitch=${state.killSwitchActive ? 'ATTIVO' : 'OFF'}, Hold=${state.tradingHoldActive ? 'ATTIVO' : 'OFF'}, ModalitàRicerca=${state.researchModeActive ? 'ATTIVA' : 'OFF'}, Soldi reali bloccati=SI`,
    `- Ultimi log reali:\n${recentLogs}`,
    directiveSummary ? `- AZIONE IN CORSO / APPENA ESEGUITA: ${directiveSummary}` : '',
    executionReport ? `- ESITO REALE DELL'AZIONE APPENA ESEGUITA: ${executionReport}` : '',
    `COMANDO / DOMANDA DEL PROPRIETARIO: "${ownerMessage}"`,
    `REGOLE DI SICUREZZA NON AGGIRABILI: non puoi scaricare o eseguire file sul computer del proprietario, non puoi creare account o email su siti esterni, non puoi togliere Stop Loss/Take Profit né attivare soldi reali. Il rischio è hard-capped al max 2% per PAPER e MT5 Demo; richieste superiori vengono bloccate/ridotte.`,
    `Rispondi in modo conciso e ad alta precisione (max 5-7 frasi), citando i numeri veri ed eventuali ricordi pertinenti. Non puoi licenziarti da solo.`,
  ]
    .filter(Boolean)
    .join('\n');

  const aiResult = await generateAiText(
    prompt,
    'Rispondi esclusivamente basandoti sui dati reali, memoria persistente e dialoghi forniti nel prompt. Zero invenzioni, zero promesse di guadagno.',
    28_000,
  );

  return {
    text: aiResult.text,
    speakerName: `${speaker.name} (${speaker.role})`,
    speakerId: speaker.id,
    sources: aiResult.sources,
  };
}

export async function runAgentMeetingSummary(state: PersistentDbState): Promise<string> {
  const activeAgents = state.agents.filter((a) => !a.fired && !a.poweredOff);
  const openMarkets = state.markets.filter((m) => m.status === 'APERTO' && m.price !== null);
  const unavailCount = state.markets.filter((m) => m.status === 'DATA UNAVAILABLE').length;
  const openTrades = state.paperTrades.filter((t) => t.status === 'APERTO');
  const recentDecisions = state.decisions.slice(0, 5).map((d) => `${d.symbol} ${d.action}: ${d.reason}`).join(' | ');
  const recentStudies = state.studies.slice(0, 4).map((s) => `${s.agentName}: ${s.title} (${s.outcome})`).join(' | ');
  const highNews = state.news.filter((n) => n.riskImpact === 'ALTO').map((n) => n.title).slice(0, 3);

  if (activeAiProvider() !== 'none') {
    try {
      const prompt = [
        `Riassumi una riunione operativa breve e concreta tra i ${activeAgents.length} AI Trading Agents attivi della Intelligence City (in particolare Chief, Risk Manager, Watchdog, Quant Researcher, Backtest Engineer, Portfolio Manager e Auditor).`,
        `Usa SOLO questi dati reali:`,
        `- Mercati APERTI: ${openMarkets.map((m) => `${m.symbol} ${m.price} (${m.mtf[0]?.trend ?? 'N/D'})`).slice(0, 10).join(', ') || 'nessuno'}`,
        `- Mercati DATA UNAVAILABLE: ${unavailCount}`,
        `- News alto impatto: ${highNews.join('; ') || 'nessuna rilevata'}`,
        `- Trade PAPER aperti: ${openTrades.length}`,
        `- Ultimi studi: ${recentStudies || 'nessuno studio salvato ancora'}`,
        `- Ultime decisioni: ${recentDecisions || 'nessuna decisione salvata ancora'}`,
        `Produci un verbale reale di massimo 5 punti brevi in italiano semplice: (1) Stato mercati, (2) Stato rischio e blocchi, (3) Cosa studiare/migliorare, (4) Collaborazione tra agenti, (5) Problemi da segnalare al proprietario. Non promettere guadagni.`,
      ].join('\n');

      const aiResult = await generateAiText(
        prompt,
        'Sei il segretario AI di un comitato di rischio e ricerca trading. Zero teatro, solo fatti misurati dal database.',
        20_000,
      );

      const text = aiResult.text;
      if (text) return text;
    } catch {
      // Fall back to real deterministic meeting minutes below
    }
  }

  return [
    `1) Mercati: ${openMarkets.length} aperti (${openMarkets.slice(0, 4).map((m) => `${m.symbol} ${m.price}`).join(', ') || 'N/D'}), ${unavailCount} non disponibili.`,
    `2) Rischio: max ${state.config.maxRiskPerTradePct}% per trade, daily stop -${state.config.maxDailyStopPct}%, ${openTrades.length} posizioni PAPER aperte.`,
    `3) Studi & Backtest: ${state.studies.length} studi completati (${recentStudies || 'avviato ciclo su fonti reali'}).`,
    `4) Collaborazione: ${state.agentDialogues.length} scambi inter-reparto salvati in memoria persistente.`,
    `5) News & Avvisi: ${highNews.length ? highNews.join(' | ') : 'nessuna news ad alto impatto nelle ultime ore.'}`,
  ].join('\n');
}


// Test provider interno: usa solo env server, nessun token esposto, cache per processo.
let internalProviderTestPromise: Promise<ProviderDiagnostic[]> | null = null;
export function runInternalProviderTests(): Promise<ProviderDiagnostic[]> {
  if (!internalProviderTestPromise) internalProviderTestPromise = testAiProviders().catch(() => aiProviderDiagnostics());
  return internalProviderTestPromise;
}
if (process.env.AUTO_PROVIDER_TEST !== '0' && aiProviderDiagnostics().some(p => p.configured)) {
  const timer = setTimeout(() => { void runInternalProviderTests(); }, 12000);
  (timer as unknown as { unref?: () => void }).unref?.();
}

async function parseRes(res: Response): Promise<any> { const t = await res.text(); try { return JSON.parse(t); } catch { return { choices: [{ message: { content: t } }] }; } }
