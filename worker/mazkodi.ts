import type { MediaItem } from '../src/types/media';
import { MAZKODI } from '../src/lib/mazkodi';
import { shikiIds } from '../src/lib/shikiIds';
import { applyWatches, parseWatches, sameTitle, type Watch } from '../src/lib/watched';
import type { D1Database, D1Statement } from './index';

/**
 * Серии, досмотренные на MAZKODI, отмечаются сами: раз в пять минут Worker забирает новое из истории
 * и правит карточки в базе, а устройства получают это обычной синхронизацией.
 * Ключ лежит в секретах Worker (MAZKODI_KEY). Он умеет только читать историю.
 */
export interface MazkodiState {
  /** Когда проверяли в последний раз, удачно или нет */
  at: number;
  error: string | null;
  /** С какого момента спрашивать в следующий раз */
  since: string | null;
  /** Последнее, что отметили */
  last: string | null;
  /** Что смотрели там, но нет в трекере */
  unknown: string[];
}
const EMPTY: MazkodiState = { at: 0, error: null, since: null, last: null, unknown: [] };
const LIMIT = 500;

export async function readState(db: D1Database): Promise<MazkodiState> {
  const row = await db.prepare('SELECT value FROM state WHERE key = ?').bind('mazkodi').first<{ value: string }>();
  try { return row ? { ...EMPTY, ...(JSON.parse(row.value) as MazkodiState) } : EMPTY; } catch { return EMPTY; }
}
const saveState = (db: D1Database, s: MazkodiState) =>
  db.prepare('INSERT INTO state (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2').bind('mazkodi', JSON.stringify(s)).run();

async function load(key: string, since: string | null): Promise<{ list: Watch[]; now: string }> {
  const url = new URL(`${MAZKODI}/api/tracker`);
  url.searchParams.set('limit', String(LIMIT));
  if (since) url.searchParams.set('since', since);
  // Перенаправления не принимаем: с ними ключ ушёл бы на другой адрес
  const res = await fetch(url, { redirect: 'manual', headers: { Authorization: `Bearer ${key}`, Accept: 'application/json', 'User-Agent': 'media-tracker' } });
  if (res.status === 401 || res.status === 403) throw new Error(`MAZKODI не принял ключ (${res.status})`);
  if (!res.ok) throw new Error(`MAZKODI ответил ошибкой ${res.status}`);
  const body = (await res.json().catch(() => null)) as { now?: unknown } | null;
  const now = Date.parse(String(body?.now));
  // Две минуты внахлёст: повтор безвреден, а пропуск нет
  return { list: parseWatches(body), now: new Date((Number.isNaN(now) ? Date.now() : now) - 120_000).toISOString() };
}

interface Match { item: MediaItem; shikiId: number }

/**
 * Карточка для каждого аниме истории. Как можно меньше запросов: на бесплатном тарифе их не больше 50 за раз.
 * Точное название важнее номера: в каталоге MAZKODI номера есть не у всех, а у сезонов бывают перепутаны.
 */
async function findItems(db: D1Database, list: Watch[]): Promise<Map<number, Match>> {
  if (!list.length) return new Map();
  // Только номер и название: разбирать весь список целиком слишком долго для бесплатного тарифа
  const rows = (await db.prepare("SELECT id, json_extract(data, '$.title') AS title, json_extract(data, '$.external.source') AS source, json_extract(data, '$.external.id') AS ext, json_extract(data, '$.seasons[0].id') AS season FROM items WHERE deleted = 0 AND json_extract(data, '$.category') = 'anime'")
    .all<{ id: string; title: string; source: string | null; ext: string | null; season: string | null }>()).results;
  const byTitle = new Map<string, string | null>();
  const byNumber = new Map<number, string>();
  for (const r of rows) {
    const key = sameTitle(r.title);
    byTitle.set(key, byTitle.has(key) || r.season ? null : r.id); // двойники и карточки с сезонами по названию не различить
    const n = r.source === 'shikimori' && r.ext ? Number(r.ext) : Number(/^shikimori-anime-(\d+)$/.exec(r.id)?.[1] ?? 0);
    if (n) byNumber.set(n, r.id);
  }
  const wanted = new Map<number, { card: string; number: number | null }>();
  const inSeasons = new Map<number, number>();
  for (const w of list) {
    const card = byTitle.get(sameTitle(w.title)) ?? (w.shikimori_id ? byNumber.get(w.shikimori_id) : undefined);
    if (card) wanted.set(w.mazkodi_id, { card, number: w.shikimori_id });
    else if (w.shikimori_id) inSeasons.set(w.mazkodi_id, w.shikimori_id);
  }
  const cards = new Map<string, MediaItem>();
  const ids = [...new Set([...wanted.values()].map((x) => x.card).concat(inSeasons.size ? rows.filter((r) => r.season).map((r) => r.id) : []))];
  for (let k = 0; k < ids.length; k += 90) {
    const part = ids.slice(k, k + 90);
    for (const r of (await db.prepare(`SELECT data FROM items WHERE deleted = 0 AND id IN (${part.map(() => '?').join(',')})`).bind(...part).all<{ data: string }>()).results) {
      const item = JSON.parse(r.data) as MediaItem;
      cards.set(item.id, item);
    }
  }
  const out = new Map<number, Match>();
  for (const [mazkodiId, { card, number }] of wanted) {
    const item = cards.get(card);
    if (!item) continue;
    const own = shikiIds(item);
    out.set(mazkodiId, { item, shikiId: number && own.includes(number) ? number : own[0] ?? 0 });
  }
  for (const [mazkodiId, number] of inSeasons) {
    const item = [...cards.values()].find((i) => i.seasons?.length && shikiIds(i).includes(number));
    if (item) out.set(mazkodiId, { item, shikiId: number });
  }
  return out;
}

/** full — пройти всю историю заново: например, когда тайтл добавили в трекер уже после просмотра. */
export async function syncMazkodi(db: D1Database, key: string, full = false): Promise<MazkodiState> {
  const before = await readState(db);
  try {
    const { list, now } = await load(key, full ? null : before.since);
    const groups = new Map<number, Watch[]>();
    for (const w of list) groups.set(w.mazkodi_id, [...(groups.get(w.mazkodi_id) ?? []), w]);
    const unknown = new Set(full ? [] : before.unknown);
    const changed = new Map<string, { next: MediaItem; was: number }>();
    let last = before.last;
    const matches = await findItems(db, list);
    for (const [id, records] of groups) {
      const match = matches.get(id);
      if (!match) { unknown.add(records[0].title); continue; }
      unknown.delete(records[0].title);
      const item = changed.get(match.item.id)?.next ?? match.item;
      const next = applyWatches(item, match.shikiId, records);
      if (!next) continue;
      changed.set(item.id, { next, was: match.item.updatedAt });
      if (next.progress.current > item.progress.current) last = `${next.title}: ${next.progress.current}`;
    }
    if (changed.size) {
      let rev = (await db.prepare("SELECT value FROM meta WHERE key = 'rev'").first<{ value: number }>())?.value ?? 0;
      // Если карточку за это время поправили с устройства, её версия свежее и остаётся
      const statements: D1Statement[] = [...changed].map(([id, { next, was }]) =>
        db.prepare('UPDATE items SET data = ?1, updated_at = ?2, rev = ?3 WHERE id = ?4 AND updated_at = ?5 AND deleted = 0').bind(JSON.stringify(next), next.updatedAt, ++rev, id, was));
      statements.push(db.prepare("INSERT INTO meta (key, value) VALUES ('rev', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1").bind(rev));
      await db.batch(statements);
    }
    const state = { at: Date.now(), error: null, since: now, last, unknown: [...unknown].slice(-20) };
    await saveState(db, state);
    return state;
  } catch (e) {
    const state = { ...before, at: Date.now(), error: e instanceof Error ? e.message : String(e) };
    await saveState(db, state);
    return state;
  }
}
