/**
 * Прокси Shikimori для Cloudflare Pages: то же, что строка `/shiki/*` в public/_redirects на Netlify.
 * Запрос идёт с сервера Cloudflare, поэтому браузер не упирается в CORS.
 * Работает на бесплатном плане (входит в 100 000 запросов к Functions в сутки).
 */
export async function onRequest(context: { request: Request }): Promise<Response> {
  const { request } = context;
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });

  const url = new URL(request.url);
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
}
