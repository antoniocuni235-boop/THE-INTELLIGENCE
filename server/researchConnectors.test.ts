import test from 'node:test'; import assert from 'node:assert/strict';
import { researchConnectorStatus, searchResearchSources } from './researchConnectors.js';
test('research connectors: real sources parsed, missing keys declared', async () => {
  const fake = async (url: string) => {
    const u = String(url);
    if (u.includes('api.github.com')) return { ok: true, json: async () => ({ items: [{ full_name: 'a/b', html_url: 'https://github.com/a/b', description: 'quant' }] }) } as Response;
    if (u.includes('arxiv')) return { ok: true, text: async () => '<feed><entry><id>https://arxiv.org/abs/1</id><title>Paper</title><summary>Abstract</summary></entry></feed>' } as Response;
    return { ok: true, json: async () => ['q', ['Wiki'], ['desc'], ['https://en.wikipedia.org/wiki/Wiki']] } as Response;
  };
  const r = await searchResearchSources('quant trading', fake as typeof fetch, {});
  assert.equal(r.hits.length, 3); assert.ok(r.errors.some(e => e.includes('YOUTUBE_API_KEY')));
  assert.deepEqual(researchConnectorStatus({}), { github: true, arxiv: true, wikipedia: true, youtube: false, web: false });
});
