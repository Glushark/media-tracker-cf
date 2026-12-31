/**
 * Cloudflare Worker:
 * - отдаёт собранный сайт из ./dist;
 * - /shiki/* проксирует на shikimori.one (запрос идёт с сервера, поэтому нет проблем с CORS);
 *   POST разрешён только для /shiki/api/graphql: по нему «Новинки» узнают про франшизы;
 * - /books/search?q=… и /books/volume/<id> ищут в Google Books с ключом GOOGLE_BOOKS_KEY из секретов: без ключа Google отказывает,
 *   а так ключ не попадает в код сайта;
 * - /hbo/* — открытый каталог HBO Max для Украины (worker/hbo.ts);
 * - раз в пять минут отмечает серии, досмотренные на MAZKODI (worker/mazkodi.ts, секрет MAZKODI_KEY);
 * - /api/* — общее хранилище списка в базе D1: один список на телефоне, ПК и у Мии.
 *
 * Доступ к /api только с ключом: заголовок `Authorization: Bearer <ключ>`.
 * Ключ лежит в секретах Worker (Settings → Variables and Secrets → SYNC_KEY), в коде его нет.
 */
import { handleHbo } from './hbo';
import { readState, syncMazkodi } from './mazkodi';

interface D1Result<T> { results: T[] }
export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<unknown>;
}
export interface D1Database {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<unknown[]>;
  exec(sql: string): Promise<unknown>;
}
interface Env {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
  DB?: D1Database;
  SYNC_KEY?: string;
  GOOGLE_BOOKS_KEY?: string;
  MAZKODI_KEY?: string;
}

/** Каждая запись — один тайтл целиком (JSON). rev растёт при каждом изменении: по нему устройства забирают только новое. */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  data TEXT,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  rev INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS items_rev ON items(rev);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

const MAX_BATCH = 300;
let schemaReady = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

/** Сравнение ключей за постоянное время, чтобы ключ нельзя было подобрать по скорости ответа. */
function sameKey(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function ensureSchema(db: D1Database) {
  if (schemaReady) return;
  for (const sql of SCHEMA.split(';').map((s) => s.trim()).filter(Boolean)) await db.prepare(sql).run();
  schemaReady = true;
}

async function currentRev(db: D1Database): Promise<number> {
  const row = await db.prepare('SELECT value FROM meta WHERE key = ?').bind('rev').first<{ value: number }>();
  return row?.value ?? 0;
}

interface IncomingItem { id?: unknown; updatedAt?: unknown }
interface PushBody { items?: IncomingItem[]; deleted?: { id?: unknown; at?: unknown }[] }

async function handleApi(request: Request, env: Env, url: URL): Promise<Response> {
  if (!env.DB || !env.SYNC_KEY) return json({ error: 'Хранилище не настроено: нет базы DB или секрета SYNC_KEY' }, 503);
  const auth = request.headers.get('Authorization') ?? '';
  const key = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!key || !sameKey(key, env.SYNC_KEY)) return json({ error: 'Неверный ключ' }, 401);

  const db = env.DB;
  await ensureSchema(db);

  // GET /api/items?since=<rev> — всё, что изменилось после rev (с удалёнными, чтобы устройства их тоже убрали).
  if (url.pathname === '/api/items' && request.method === 'GET') {
    const since = Math.max(0, Number(url.searchParams.get('since') ?? 0) || 0);
    const rows = await db
      .prepare('SELECT id, data, deleted, rev FROM items WHERE rev > ? ORDER BY rev LIMIT 2000')
      .bind(since)
      .all<{ id: string; data: string | null; deleted: number; rev: number }>();
    const items: unknown[] = [];
    const deleted: string[] = [];
    let last = since;
    for (const r of rows.results) {
      last = Math.max(last, r.rev);
      if (r.deleted) deleted.push(r.id);
      else if (r.data) items.push(JSON.parse(r.data));
    }
    const more = rows.results.length === 2000;
    return json({ items, deleted, rev: more ? last : Math.max(last, await currentRev(db)), more });
  }

  // POST /api/items — записать изменения. Побеждает более свежий updatedAt (при равенстве — последний записавший).
  if (url.pathname === '/api/items' && request.method === 'POST') {
    let body: PushBody;
    try {
      body = (await request.json()) as PushBody;
    } catch {
      return json({ error: 'Тело запроса — не JSON' }, 400);
    }
    const items = Array.isArray(body.items) ? body.items : [];
    const deleted = Array.isArray(body.deleted) ? body.deleted : [];
    if (items.length + deleted.length > MAX_BATCH) return json({ error: `Не больше ${MAX_BATCH} изменений за раз` }, 413);

    // Что уже лежит на сервере по этим id — чтобы решить, чья правка свежее.
    const ids = [...items.map((i) => i.id), ...deleted.map((d) => d.id)].filter((id): id is string => typeof id === 'string' && !!id);
    const existing = new Map<string, { updated_at: number; data: string | null; deleted: number }>();
    for (let k = 0; k < ids.length; k += 90) {
      const chunk = ids.slice(k, k + 90);
      const rows = await db
        .prepare(`SELECT id, updated_at, data, deleted FROM items WHERE id IN (${chunk.map(() => '?').join(',')})`)
        .bind(...chunk)
        .all<{ id: string; updated_at: number; data: string | null; deleted: number }>();
      rows.results.forEach((r) => existing.set(r.id, r));
    }

    let rev = await currentRev(db);
    const statements: D1Statement[] = [];
    let accepted = 0;
    // Отклонённые правки: на сервере версия свежее. Возвращаем её, чтобы устройство её взяло.
    const newer: unknown[] = [];
    const goneIds: string[] = [];
    const reject = (id: string) => {
      const cur = existing.get(id);
      if (!cur) return;
      if (cur.deleted) goneIds.push(id);
      else if (cur.data) newer.push(JSON.parse(cur.data));
    };
    for (const item of items) {
      if (typeof item?.id !== 'string' || !item.id || typeof item.updatedAt !== 'number') continue;
      const cur = existing.get(item.id);
      if (cur && cur.updated_at > item.updatedAt) { reject(item.id); continue; }
      rev += 1;
      accepted += 1;
      statements.push(
        db
          .prepare('INSERT INTO items (id, data, updated_at, deleted, rev) VALUES (?1, ?2, ?3, 0, ?4) ON CONFLICT(id) DO UPDATE SET data = ?2, updated_at = ?3, deleted = 0, rev = ?4')
          .bind(item.id, JSON.stringify(item), item.updatedAt, rev),
      );
    }
    for (const d of deleted) {
      if (typeof d?.id !== 'string' || !d.id) continue;
      const at = typeof d.at === 'number' ? d.at : Date.now();
      const cur = existing.get(d.id);
      if (cur && cur.updated_at > at) { reject(d.id); continue; }
      rev += 1;
      accepted += 1;
      statements.push(
        db
          .prepare('INSERT INTO items (id, data, updated_at, deleted, rev) VALUES (?1, NULL, ?2, 1, ?3) ON CONFLICT(id) DO UPDATE SET data = NULL, updated_at = ?2, deleted = 1, rev = ?3')
          .bind(d.id, at, rev),
      );
    }
    if (statements.length) {
      statements.push(db.prepare('INSERT INTO meta (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2').bind('rev', rev));
      await db.batch(statements);
    }
    return json({ accepted, rev, newer, deleted: goneIds });
  }

  // GET /api/stats — сколько записей лежит (для проверки и для Мии).
  if (url.pathname === '/api/stats' && request.method === 'GET') {
    const row = await db.prepare('SELECT COUNT(*) AS n FROM items WHERE deleted = 0').first<{ n: number }>();
    return json({ items: row?.n ?? 0, rev: await currentRev(db) });
  }

  // /api/mazkodi — автоотметка: GET показывает, как прошла последняя проверка, POST проверяет сейчас, всю историю.
  if (url.pathname === '/api/mazkodi' && (request.method === 'GET' || request.method === 'POST')) {
    if (!env.MAZKODI_KEY) return json({ configured: false });
    return json({ configured: true, ...(request.method === 'POST' ? await syncMazkodi(db, env.MAZKODI_KEY, true) : await readState(db)) });
  }

  return json({ error: 'Нет такого адреса' }, 404);
}

async function handleShiki(request: Request, url: URL): Promise<Response> {
  if (request.method === 'POST' && url.pathname === '/shiki/api/graphql') {
    const body = await request.text();
    if (body.length > 20000) return new Response('Too large', { status: 413 });
    // Сразу на shikimori.io: с .one идёт перенаправление, а оно превращает POST в GET.
    const upstream = await fetch('https://shikimori.io/api/graphql', {
      method: 'POST',
      headers: { 'User-Agent': 'media-tracker', 'Content-Type': 'application/json', Accept: 'application/json' },
      body,
    });
    return new Response(upstream.body, { status: upstream.status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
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
}

/** Поиск книг. Наружу уходит только ответ Google: ключ остаётся здесь, в том числе при ошибках. */
async function handleBooks(request: Request, env: Env, url: URL): Promise<Response> {
  const id = /^\/books\/volume\/([\w-]{6,20})$/.exec(url.pathname)?.[1];
  if (request.method !== 'GET' || (!id && url.pathname !== '/books/search')) return json({ error: 'Нет такого адреса' }, 404);
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 200);
  if (!id && q.length < 2) return json({ error: 'Слишком короткий запрос' }, 400);
  if (!env.GOOGLE_BOOKS_KEY) return json({ error: 'Не задан ключ GOOGLE_BOOKS_KEY' }, 503);
  const target = new URL(`https://www.googleapis.com/books/v1/volumes${id ? `/${id}` : ''}`);
  // country обязателен: Google не определяет страну сервера и без неё может отказать
  for (const [k, v] of Object.entries({ ...(id ? {} : { q, maxResults: '20', printType: 'books' }), country: 'UA', key: env.GOOGLE_BOOKS_KEY })) target.searchParams.set(k, v);
  const upstream = await fetch(target, { headers: { Accept: 'application/json' } });
  if (!upstream.ok) {
    const reason = ((await upstream.json().catch(() => null)) as { error?: { errors?: { reason?: string }[] } } | null)?.error?.errors?.[0]?.reason ?? '';
    return json({ error: `Google Books ответил ошибкой ${upstream.status}${reason ? ` (${reason})` : ''}` }, upstream.status);
  }
  return new Response(upstream.body, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=86400' } });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env, url);
      } catch (error) {
        return json({ error: 'Ошибка хранилища', detail: String(error) }, 500);
      }
    }
    if (url.pathname.startsWith('/hbo/')) return handleHbo(request, url);
    if (url.pathname.startsWith('/books/')) return handleBooks(request, env, url);
    if (url.pathname.startsWith('/shiki/')) return handleShiki(request, url);
    return env.ASSETS.fetch(request);
  },
  /** По расписанию из wrangler.jsonc (triggers.crons) */
  async scheduled(_event: unknown, env: Env): Promise<void> {
    if (!env.DB || !env.MAZKODI_KEY) return;
    await ensureSchema(env.DB);
    await syncMazkodi(env.DB, env.MAZKODI_KEY);
  },
};
