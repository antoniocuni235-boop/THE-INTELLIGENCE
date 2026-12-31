import type { Agent, AgentDialogue, LibraryBook, StructuredMemoryEntry, StudyRecord } from './types.js';

export interface RagDocument {
  id: string;
  sourceType: 'MEMORY' | 'STUDY' | 'DIALOGUE' | 'LIBRARY';
  category: string;
  agentId: string | 'SHARED';
  title: string;
  content: string;
  url?: string;
  timestamp?: string;
}

export interface RagMatch extends RagDocument {
  score: number;
  matchedTerms: string[];
}

const STOP_WORDS = new Set([
  'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una', 'di', 'del', 'della', 'dei', 'degli', 'delle',
  'a', 'ad', 'al', 'alla', 'ai', 'agli', 'alle', 'da', 'dal', 'dalla', 'in', 'nel', 'nella', 'su', 'sul',
  'con', 'per', 'tra', 'fra', 'e', 'ed', 'o', 'che', 'chi', 'cui', 'non', 'piu', 'più', 'se', 'ma',
  'come', 'sono', 'essere', 'fare', 'hai', 'hanno', 'the', 'and', 'for', 'with', 'from', 'that', 'this',
  'your', 'you', 'are', 'was', 'were', 'have', 'has', 'had', 'not', 'but', 'can', 'will', 'all', 'any',
]);

export function tokenizeForRag(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

export function buildRagCorpus(input: {
  structuredMemories: StructuredMemoryEntry[];
  studies: StudyRecord[];
  dialogues: AgentDialogue[];
  library: LibraryBook[];
}): RagDocument[] {
  const docs: RagDocument[] = [];

  for (const m of input.structuredMemories) {
    docs.push({
      id: m.id,
      sourceType: 'MEMORY',
      category: m.category,
      agentId: m.category === 'SHARED' ? 'SHARED' : m.agentId,
      title: `${m.category} · ${m.source}`,
      content: m.text,
      timestamp: m.timestamp,
    });
  }

  for (const s of input.studies) {
    docs.push({
      id: s.id,
      sourceType: 'STUDY',
      category: s.outcome,
      agentId: s.agentId,
      title: s.title,
      content: `${s.conceptLearned} ${s.hypothesis} (${s.authorOrSource})`,
      url: s.url ?? undefined,
      timestamp: s.timestamp,
    });
  }

  for (const d of input.dialogues.slice(0, 60)) {
    docs.push({
      id: d.id,
      sourceType: 'DIALOGUE',
      category: d.topic,
      agentId: d.fromAgentId,
      title: `${d.fromAgentName} → ${d.toAgentName}`,
      content: `${d.symbol ? `${d.symbol}: ` : ''}${d.message} | ${d.reply} | ${d.memorySaved}`,
      timestamp: d.timestamp,
    });
  }

  for (const b of input.library) {
    docs.push({
      id: b.id,
      sourceType: 'LIBRARY',
      category: b.category,
      agentId: 'SHARED',
      title: `${b.title} (${b.author})`,
      content: `${b.keyConcept} · ${b.category}`,
      url: b.url,
    });
  }

  return docs;
}

export function retrieveRelevantKnowledge(
  corpus: RagDocument[],
  query: string,
  options?: {
    agentId?: string;
    specialties?: string[];
    topK?: number;
  },
): RagMatch[] {
  const topK = options?.topK ?? 6;
  const queryTerms = Array.from(new Set(tokenizeForRag(query)));
  const specTerms = new Set(tokenizeForRag((options?.specialties ?? []).join(' ')));
  if (corpus.length === 0) return [];

  // Compute IDF across corpus for BM25-style weighting
  const docTokens = corpus.map((d) => tokenizeForRag(`${d.title} ${d.category} ${d.content}`));
  const df = new Map<string, number>();
  for (const toks of docTokens) {
    const uniq = new Set(toks);
    for (const t of uniq) df.set(t, (df.get(t) ?? 0) + 1);
  }
  const N = corpus.length;
  const avgLen = Math.max(1, docTokens.reduce((acc, t) => acc + t.length, 0) / N);
  const k1 = 1.2;
  const b = 0.65;

  const scored: RagMatch[] = [];
  for (let i = 0; i < corpus.length; i++) {
    const doc = corpus[i];
    const toks = docTokens[i];
    if (toks.length === 0) continue;

    const tf = new Map<string, number>();
    for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);

    let score = 0;
    const matchedTerms: string[] = [];

    for (const term of queryTerms) {
      const f = tf.get(term) ?? 0;
      if (f > 0) {
        const docFreq = df.get(term) ?? 1;
        const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
        const denom = f + k1 * (1 - b + b * (toks.length / avgLen));
        score += idf * ((f * (k1 + 1)) / denom);
        matchedTerms.push(term);
      }
    }

    // Subtle domain affinity boost for the querying agent's own memory & specialties
    if (options?.agentId && doc.agentId === options.agentId) score *= 1.22;
    else if (doc.agentId === 'SHARED') score *= 1.06;

    if (specTerms.size > 0 && score > 0) {
      let specHits = 0;
      for (const st of specTerms) {
        if (tf.has(st)) specHits++;
      }
      score += Math.min(0.8, specHits * 0.16);
    }

    if (queryTerms.length === 0 && options?.agentId && (doc.agentId === options.agentId || doc.agentId === 'SHARED')) {
      score = doc.agentId === options.agentId ? 1.2 : 0.6;
    }

    if (score > 0.05) {
      scored.push({ ...doc, score: Number(score.toFixed(4)), matchedTerms });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, topK);
}

export function describeAgentWorkstationTool(agent: Agent): {
  software: string;
  taskLabel: string;
} {
  const role = `${agent.role} ${agent.department}`.toLowerCase();
  if (role.includes('mql5') || role.includes('execution')) {
    return { software: 'MetaEditor MQL5 & MT5 Execution', taskLabel: 'Verifica codici EA, spread, SL/TP e bridge Demo' };
  }
  if (role.includes('risk') || role.includes('auditor') || role.includes('fraud')) {
    return { software: 'Risk Engine & Audit Console', taskLabel: 'Monitoraggio equity, drawdown, veti e regole dure' };
  }
  if (role.includes('quant') || role.includes('machine') || role.includes('deep') || role.includes('reinforcement') || role.includes('backtest')) {
    return { software: 'Python Quant Lab & Backtester OOS', taskLabel: 'Calcolo metriche statistiche, Sortino, Monte Carlo 60/40' };
  }
  if (role.includes('youtube') || role.includes('news') || role.includes('macro') || role.includes('intelligence')) {
    return { software: 'Research Browser (GitHub / arXiv / RSS)', taskLabel: 'Raccolta fonti pubbliche verificabili e notizie macro' };
  }
  if (role.includes('order flow') || role.includes('volume') || role.includes('on-chain') || role.includes('whale')) {
    return { software: 'Order Flow & Microstructure Terminal', taskLabel: 'Analisi liquidità, volatilità, flussi e volumi reali' };
  }
  return { software: 'MT5 Charts & Technical Workstation', taskLabel: 'Analisi MTF (EMA, RSI, ATR), Price Action, SMC/ICT' };
}
