// Ricerca reale multi-fonte, solo endpoint pubblici/ufficiali.
// Nessuna fonte inventata: errori e chiavi mancanti sono dichiarati.
export interface ResearchHit { source: string; title: string; url: string; snippet: string }
export interface ResearchResult { query: string; hits: ResearchHit[]; errors: string[]; configured: Record<string, boolean> }
type FetchFn = typeof fetch;
const clean = (s: unknown, n = 320) => String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
async function getJson(fetchFn: FetchFn, url: string, headers: Record<string,string> = {}) {
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 12_000);
  try {
    const res = await fetchFn(url, { headers: { 'User-Agent': 'NexusAurelia/1.0 research', Accept: 'application/json', ...headers }, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json() as any;
  } finally { clearTimeout(timer); }
}
async function getText(fetchFn: FetchFn, url: string) {
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 12_000);
  try {
    const res = await fetchFn(url, { headers: { 'User-Agent': 'NexusAurelia/1.0 research' }, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally { clearTimeout(timer); }
}
export function researchConnectorStatus(env: NodeJS.ProcessEnv = process.env) {
  return {
    github: true, arxiv: true, wikipedia: true,
    youtube: Boolean(env.YOUTUBE_API_KEY?.trim()),
    web: Boolean(env.BRAVE_SEARCH_API_KEY?.trim() || env.TAVILY_API_KEY?.trim()),
  };
}
export async function searchResearchSources(query: string, fetchFn: FetchFn = fetch, env: NodeJS.ProcessEnv = process.env): Promise<ResearchResult> {
  const q = query.trim().slice(0, 220); const hits: ResearchHit[] = []; const errors: string[] = [];
  if (!q) return { query: q, hits, errors: ['Query vuota'], configured: researchConnectorStatus(env) };
  const jobs: Array<Promise<void>> = [
    (async () => { // GitHub API pubblica (token opzionale solo server)
      const headers: Record<string,string> = env.GITHUB_TOKEN?.trim() ? { Authorization: `Bearer ${env.GITHUB_TOKEN.trim()}` } : {};
      const d = await getJson(fetchFn, `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&per_page=5`, headers);
      for (const r of d.items ?? []) hits.push({ source: 'GitHub', title: clean(r.full_name, 140), url: r.html_url, snippet: clean(r.description) });
    })().catch(e => { errors.push(`GitHub: ${e.message}`); }),
    (async () => { // arXiv Atom ufficiale
      const xml = await getText(fetchFn, `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(q)}&start=0&max_results=5`);
      for (const entry of xml.split('<entry>').slice(1)) {
        const title = clean(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1], 180);
        const url = clean(entry.match(/<id>([\s\S]*?)<\/id>/)?.[1], 300);
        const snippet = clean(entry.match(/<summary>([\s\S]*?)<\/summary>/)?.[1]);
        if (title && url) hits.push({ source: 'arXiv', title, url, snippet });
      }
    })().catch(e => { errors.push(`arXiv: ${e.message}`); }),
    (async () => { // Wikipedia REST/opensearch
      const d = await getJson(fetchFn, `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(q)}&limit=5&namespace=0&format=json`);
      const titles = d[1] ?? [], snippets = d[2] ?? [], urls = d[3] ?? [];
      titles.forEach((title: string, i: number) => hits.push({ source: 'Wikipedia', title: clean(title,140), url: urls[i], snippet: clean(snippets[i]) }));
    })().catch(e => { errors.push(`Wikipedia: ${e.message}`); }),
  ];
  if (env.YOUTUBE_API_KEY?.trim()) jobs.push((async () => {
    const d = await getJson(fetchFn, `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=5&q=${encodeURIComponent(q)}&key=${encodeURIComponent(env.YOUTUBE_API_KEY!.trim())}`);
    for (const r of d.items ?? []) if (r.id?.videoId) hits.push({ source: 'YouTube Data API', title: clean(r.snippet?.title,180), url: `https://www.youtube.com/watch?v=${r.id.videoId}`, snippet: clean(`${r.snippet?.channelTitle ?? ''} — ${r.snippet?.description ?? ''}`) });
  })().catch(e => { errors.push(`YouTube: ${e.message}`); }));
  else errors.push('YouTube: CONFIGURAZIONE NECESSARIA YOUTUBE_API_KEY (metadati ufficiali; trascrizioni solo se accessibili/autorizzate)');
  if (env.BRAVE_SEARCH_API_KEY?.trim()) jobs.push((async () => {
    const d = await getJson(fetchFn, `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}&count=5`, { 'X-Subscription-Token': env.BRAVE_SEARCH_API_KEY!.trim() });
    for (const r of d.web?.results ?? []) hits.push({ source: 'Web (Brave)', title: clean(r.title,180), url: r.url, snippet: clean(r.description) });
  })().catch(e => { errors.push(`Web Brave: ${e.message}`); }));
  else if (env.TAVILY_API_KEY?.trim()) jobs.push((async () => {
    const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 12_000);
    try {
      const res = await fetchFn('https://api.tavily.com/search', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.TAVILY_API_KEY!.trim()}` }, body: JSON.stringify({ query: q, max_results: 5 }), signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = await res.json() as any;
      for (const r of d.results ?? []) hits.push({ source: 'Web (Tavily)', title: clean(r.title,180), url: r.url, snippet: clean(r.content) });
    } finally { clearTimeout(timer); }
  })().catch(e => { errors.push(`Web Tavily: ${e.message}`); }));
  else errors.push('Web search: CONFIGURAZIONE NECESSARIA BRAVE_SEARCH_API_KEY o TAVILY_API_KEY');
  await Promise.all(jobs);
  const seen = new Set<string>();
  return { query: q, hits: hits.filter(h => h.url && !seen.has(h.url) && seen.add(h.url)).slice(0, 25), errors, configured: researchConnectorStatus(env) };
}
