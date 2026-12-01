/** Ligações de dados: HTTPS com TLS. HTTP só é aceite no computador de desenvolvimento. */
const LOCAL_HTTP = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\]|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})(?::\d+)?(?:\/|$)/i;

export function assertHttpsUrl(url: string | undefined): string | undefined {
  const value = url?.trim();
  if (!value) return undefined;
  let parsed: URL;
  try { parsed = new URL(value); } catch { throw new Error('Endereço do servidor inválido.'); }
  if (parsed.username || parsed.password) throw new Error('O endereço do servidor não pode trazer senha.');
  if (parsed.protocol === 'https:') return value;
  if (parsed.protocol === 'http:' && LOCAL_HTTP.test(value)) return value;
  throw new Error('O servidor tem de usar HTTPS com TLS. Ligações sem cifra estão recusadas.');
}

export function isLocalDevHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local')) return true;
  return LOCAL_HTTP.test(`http://${hostname}/`);
}

/** Bloqueia pedidos HTTP fora do desenvolvimento, mesmo que alguma biblioteca os tente. */
export function secureFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith('http://') && !LOCAL_HTTP.test(url)) {
    return Promise.reject(new Error('Ligação HTTP bloqueada. Os dados em trânsito exigem HTTPS.'));
  }
  if (url.startsWith('ws://') && !/^ws:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/i.test(url)) {
    return Promise.reject(new Error('Ligação sem TLS bloqueada.'));
  }
  return fetch(input as RequestInfo, init);
}
