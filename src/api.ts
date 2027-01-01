// OWNER_API_TOKEN tenuto SOLO in memoria JS di sessione: mai localStorage/sessionStorage/cookie.
let ownerApiToken = '';
const listeners = new Set<(unlocked: boolean) => void>();
function emitOwnerTokenState(): void {
  for (const listener of listeners) listener(ownerApiToken.length > 0);
}
export function setOwnerApiToken(token: string): void { ownerApiToken = token.trim(); emitOwnerTokenState(); }
export function hasOwnerApiToken(): boolean { return ownerApiToken.length > 0; }
export function clearOwnerApiToken(): void { ownerApiToken = ''; emitOwnerTokenState(); }
export function subscribeOwnerApiToken(listener: (unlocked: boolean) => void): () => void {
  listeners.add(listener);
  listener(ownerApiToken.length > 0);
  return () => listeners.delete(listener);
}

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers ?? {});
  if (method !== 'GET' && ownerApiToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${ownerApiToken}`);
  }
  let lastError: unknown = null;
  for (let attempt = 0; attempt < (method === 'GET' ? 4 : 1); attempt++) {
    try {
      const res = await fetch(input, { ...init, headers });
      if (method === 'GET' && [502, 503, 504].includes(res.status) && attempt < 3) { await new Promise(r => setTimeout(r, 2000 * (attempt + 1) * (attempt + 1))); continue; }
      return res;
    } catch (e) { lastError = e; if (method !== 'GET' || attempt >= 3) throw e; await new Promise(r => setTimeout(r, 2000 * (attempt + 1))); }
  }
  throw lastError instanceof Error ? lastError : new Error('HTTP 502');
}
