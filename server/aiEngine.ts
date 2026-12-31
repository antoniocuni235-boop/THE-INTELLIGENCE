import { GoogleGenAI } from '@google/genai';
import { searchArchivedMemory, type PersistentDbState } from './db.js';
import { fetchRealPublicStudyContext } from './markets.js';
import type { Agent, LibraryBook, MarketSnapshot } from '../src/shared/types.js';
import { REAL_LIBRARY_CATALOG } from '../src/shared/rosterAndLibrary.js';
import { buildRagCorpus, describeAgentWorkstationTool, retrieveRelevantKnowledge } from '../src/shared/ragEngine.js';

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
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
  const ai = createGeminiClient();

  const marketCtx = sampleMarket?.price
    ? `Contesto reale attuale: ${sampleMarket.symbol} = ${sampleMarket.price} (${sampleMarket.source}, stato ${sampleMarket.status}).`
    : 'Nessun prezzo live selezionato al momento.';
  const publicLine = publicCtx
    ? `Fonte pubblica recuperata adesso (${publicCtx.sourceLabel}): "${publicCtx.title}" (${publicCtx.url}) — Sintesi reale: ${publicCtx.summary}`
    : '';

  if (ai) {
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

      const interaction = await Promise.race([
        ai.interactions.create({
          model: 'gemini-helium',
          input: prompt,
          system_instruction: 'Sei un ricercatore quantitativo AI rigoroso e trasparente. Rispondi solo con fatti verificabili e fonti reali.',
          tools: [{ type: 'google_search' }],
          store: false,
        }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Gemini study timeout (>9s)')), 9000)),
      ]);

      const text = (interaction.output_text ?? '').trim();
      if (text) {
        const sources = extractUrlCitations(interaction.steps);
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

  const ai = createGeminiClient();
  if (ai) {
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

      const interaction = await Promise.race([
        ai.interactions.create({
          model: 'gemini-helium',
          input: prompt,
          system_instruction: 'Sei un coordinatore di team quantitativo serio. Solo fatti veri dal DB, zero invenzioni, italiano chiaro.',
          store: false,
        }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Collab timeout')), 5000)),
      ]);

      const text = (interaction.output_text ?? '').trim();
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
  const ai = createGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY non configurata sul server. Impossibile generare risposta AI.');
  }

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

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    system_instruction: 'Rispondi esclusivamente basandoti sui dati reali, memoria persistente e dialoghi forniti nel prompt. Zero invenzioni, zero promesse di guadagno.',
    store: false,
  });

  const text = (interaction.output_text ?? '').trim();
  if (!text) {
    throw new Error('Risposta AI vuota dal server.');
  }

  return {
    text,
    speakerName: `${speaker.name} (${speaker.role})`,
    speakerId: speaker.id,
    sources: extractUrlCitations(interaction.steps),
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

  const ai = createGeminiClient();
  if (ai) {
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

      const interaction = await Promise.race([
        ai.interactions.create({
          model: 'gemini-helium',
          input: prompt,
          system_instruction: 'Sei il segretario AI di un comitato di rischio e ricerca trading. Zero teatro, solo fatti misurati dal database.',
          store: false,
        }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Meeting timeout')), 7000)),
      ]);

      const text = (interaction.output_text ?? '').trim();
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
