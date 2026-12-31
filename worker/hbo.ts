/**
 * Открытый каталог HBO Max для Украины: что там есть и ссылки на страницы. Вход и подписка для этого не нужны.
 *   GET /hbo/list?kind=movie|show   → [[id, название], …], обновляется раз в сутки;
 *   GET /hbo/year?kind=movie|show&id=… → { year }: по году отличаем фильм от тёзки.
 * Ответы лежат в кэше Cloudflare, поэтому HBO спрашиваем редко.
 */
const SITE = 'https://www.hbomax.com/ua/uk';
const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const DAY = 86_400;

const text = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();

export function readList(html: string, kind: string): [string, string][] {
  const found = new Map<string, string>();
  for (const m of html.matchAll(new RegExp(`<a href="(?:/ua/uk)?/${kind}/([0-9a-f-]{36})"[^>]*>(.*?)</a>`, 'gs'))) {
    const name = text(m[2]);
    if (name) found.set(m[1], name);
  }
  return [...found];
}

/** Год стоит в начале страницы, а вся она больше мегабайта: дочитываем только до него. */
async function readYear(res: Response): Promise<number | null> {
  const reader = res.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let seen = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (value) seen += decoder.decode(value, { stream: true });
    const year = /release_date" content="(\d{4})/.exec(seen)?.[1];
    if (year || done || seen.length > 200_000) {
      void reader.cancel();
      return year ? Number(year) : null;
    }
  }
}

const reply = (body: unknown, age: number, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': age ? `public, max-age=${age}` : 'no-store' } });

export async function handleHbo(request: Request, url: URL): Promise<Response> {
  const kind = url.searchParams.get('kind') ?? '';
  const id = url.searchParams.get('id') ?? '';
  const list = url.pathname === '/hbo/list';
  if (request.method !== 'GET' || !['movie', 'show'].includes(kind) || (!list && (url.pathname !== '/hbo/year' || !ID.test(id)))) return reply({ error: 'Нет такого адреса' }, 0, 404);

  const cache = (caches as unknown as { default: Cache }).default;
  const key = new Request(`${url.origin}${url.pathname}?kind=${kind}${list ? '' : `&id=${id}`}`);
  const kept = await cache.match(key);
  if (kept) return kept;

  const upstream = await fetch(list ? `${SITE}/sitemap/${kind}s` : `${SITE}/${kind}/${id}`, { headers: { Accept: 'text/html', 'Accept-Language': 'uk' } });
  if (!upstream.ok) return reply({ error: `HBO ответил ${upstream.status}` }, 0, 502);
  let answer: Response;
  if (list) {
    const items = readList(await upstream.text(), kind);
    if (!items.length) return reply({ error: 'В каталоге HBO пусто: наверное, страница изменилась' }, 0, 502);
    answer = reply(items, DAY);
  } else {
    answer = reply({ year: await readYear(upstream) }, 30 * DAY);
  }
  await cache.put(key, answer.clone());
  return answer;
}
