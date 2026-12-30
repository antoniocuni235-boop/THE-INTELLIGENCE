// OWNER_API_TOKEN tenuto SOLO in memoria JS di sessione: mai localStorage/sessionStorage/cookie.
let ownerApiToken = '';
export function setOwnerApiToken(token: string): void { ownerApiToken = token.trim(); }
export function hasOwnerApiToken(): boolean { return ownerApiToken.length > 0; }
export function clearOwnerApiToken(): void { ownerApiToken = ''; }

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers ?? {});
  if (method !== 'GET' && ownerApiToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${ownerApiToken}`);
  }
  return fetch(input, { ...init, headers });
}
