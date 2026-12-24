import type { MediaItem } from '../src/types/media';
import { MAZKODI } from '../src/lib/mazkodi';
import { shikiIds } from '../src/lib/shikiIds';
import { applyWatches, parseWatches, type Watch } from '../src/lib/watched';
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

/** Карточки по номерам Shikimori, как можно меньшим числом запросов: на бесплатном тарифе их не больше 50 за раз. */
async function findItems(db: D1Database, ids: number[]): Promise<Map<number, MediaItem>> {
  const out = new Map<number, MediaItem>();
  const put = (rows: { data: string }[]) => {
    for (const r of rows) {
      const item = JSON.parse(r.data) as MediaItem;
      for (const id of shikiIds(item)) if (!out.has(id)) out.set(id, item);
    }
  };
  for (let k = 0; k < ids.length; k += 90) {
    const part = ids.slice(k, k + 90).map((id) => `shikimori-anime-${id}`);
    put((await db.prepare(`SELECT data FROM items WHERE deleted = 0 AND id IN (${part.map(() => '?').join(',')})`).bind(...part).all<{ data: string }>()).results);
  }
  // У добавленных через другой каталог id свой, а у собранных по сезонам номер внутри. Таких немного
  if (ids.some((id) => !out.has(id))) {
    put((await db.prepare("SELECT data FROM items WHERE deleted = 0 AND json_extract(data, '$.category') = 'anime' AND (id NOT LIKE 'shikimori-anime-%' OR json_type(data, '$.seasons') = 'array')").all<{ data: string }>()).results);
  }
  return out;
}

/** full — пройти всю историю заново: например, когда тайтл добавили в трекер уже после просмотра. */
export async function syncMazkodi(db: D1Database, key: string, full = false): Promise<MazkodiState> {
  const before = await readState(db);
  try {
    const { list, now } = await load(key, full ? null : before.since);
    const groups = new Map<number, Watch[]>();
    const unknown = new Set(full ? [] : before.unknown);
    for (const w of list) {
      if (w.shikimori_id) groups.set(w.shikimori_id, [...(groups.get(w.shikimori_id) ?? []), w]);
      else unknown.add(w.title);
    }
    const changed = new Map<string, { next: MediaItem; was: number }>();
    let last = before.last;
    const items = await findItems(db, [...groups.keys()]);
    for (const [id, records] of groups) {
      const found = items.get(id);
      if (!found) { unknown.add(records[0].title); continue; }
      unknown.delete(records[0].title);
      const item = changed.get(found.id)?.next ?? found;
      const next = applyWatches(item, id, records);
      if (!next) continue;
      changed.set(found.id, { next, was: found.updatedAt });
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
