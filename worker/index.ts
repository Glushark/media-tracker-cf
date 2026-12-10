/**
 * Cloudflare Worker: отдаёт собранный сайт из ./dist, а запросы /shiki/* проксирует на shikimori.one
 * (то же, что строка `/shiki/*` в public/_redirects на Netlify). Запрос идёт с сервера, поэтому нет проблем с CORS.
 */
interface Env {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/shiki/')) return env.ASSETS.fetch(request);
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });

    const target = 'https://shikimori.one' + url.pathname.replace(/^\/shiki/, '') + url.search;
    const upstream = await fetch(target, {
      method: request.method,
      headers: { 'User-Agent': 'media-tracker', Accept: request.headers.get('Accept') ?? '*/*' },
    });
    const headers = new Headers();
    const type = upstream.headers.get('Content-Type');
    if (type) headers.set('Content-Type', type);
    headers.set('Cache-Control', upstream.ok ? 'public, max-age=3600' : 'no-store');
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};
