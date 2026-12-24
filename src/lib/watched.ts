import type { MediaItem, Season } from '@/types/media';
import { addToLog } from './progress';
import { hasSeasons, recalc } from './seasons';
import { shikiIds } from './shikiIds';

/*
 * Автоотметка серий по истории MAZKODI. Вызывается в Worker по расписанию (worker/mazkodi.ts).
 * Прогресс только растёт: пересмотр старой серии или снятая там отметка ничего здесь не убавят.
 * А если убавили здесь, прежние записи истории больше не учитываются (watchedAfter).
 */

/** Запись истории: одна серия одного аниме. */
export interface Watch {
  shikimori_id: number | null;
  mazkodi_id: number;
  title: string;
  episode: number;
  /** На какой секунде остановились; у досмотренной пусто */
  second: number | null;
  duration_min: number | null;
  completed: boolean;
  updated_at: string;
}

/** Название без регистра, «ё» и знаков препинания: «Детектив уже мертв 2» и «Детектив уже мёртв 2» — одно и то же. */
export const sameTitle = (s: string) => (s.toLowerCase().replace(/ё/g, 'е').match(/[\p{L}\p{N}]+/gu) ?? []).join(' ');

/** Разбор ответа: чужой сайт может поменять формат, поэтому берём только то, что похоже на правду. */
export function parseWatches(raw: unknown): Watch[] {
  const list = (raw as { items?: unknown } | null)?.items;
  if (!Array.isArray(list)) throw new Error('в ответе нет списка items');
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  return (list as Record<string, unknown>[]).flatMap((r) => {
    const id = num(r?.mazkodi_id);
    const episode = num(r?.episode);
    if (!id || !episode || !Number.isInteger(id) || !Number.isInteger(episode) || Number.isNaN(Date.parse(String(r.updated_at)))) return [];
    return [{ shikimori_id: num(r.shikimori_id), mazkodi_id: id, title: String(r.title ?? ''), episode, second: num(r.second), duration_min: num(r.duration_min), completed: r.completed === true, updated_at: String(r.updated_at) }];
  });
}

/** Выключили на титрах — серия досмотрена: до конца оставалось не больше двух с половиной минут. */
export function isDone(w: Watch): boolean {
  if (w.completed) return true;
  if (!w.second || !w.duration_min) return false;
  const length = w.duration_min * 60;
  return w.second >= Math.max(length - 150, length * 0.85);
}

/** Дата по киевскому времени: сервер живёт по UTC, а серия в час ночи должна попасть в свой день. */
const localDate = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kiev', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));

/** Отмечено пачкой: три и больше серий за пару минут. Их смотрели раньше, поэтому ни дат, ни часов месяца. */
function bulk(list: Watch[]): Set<Watch> {
  const out = new Set<Watch>();
  for (const w of list) {
    const near = list.filter((x) => Math.abs(Date.parse(x.updated_at) - Date.parse(w.updated_at)) <= 120_000);
    if (near.length >= 3) near.forEach((x) => out.add(x));
  }
  return out;
}

/** Новая версия карточки или null, если менять нечего. records — записи одного аниме (shikiId). */
export function applyWatches(card: MediaItem, shikiId: number, all: Watch[], now = Date.now()): MediaItem | null {
  if (!all.length) return null;
  // Запоминаем страницу один раз: у MAZKODI бывают двойники, и иначе ссылка прыгала бы между ними
  if (card.mazkodiId || hasSeasons(card)) return applyProgress(card, shikiId, all, now);
  const linked = { ...card, mazkodiId: all[0].mazkodi_id, updatedAt: card.updatedAt + 1 };
  return applyProgress(linked, shikiId, all, now) ?? linked;
}

function applyProgress(item: MediaItem, shikiId: number, all: Watch[], now: number): MediaItem | null {
  const records = all.filter((w) => Date.parse(w.updated_at) > (item.watchedAfter ?? 0));
  if (!records.length) return null;
  const season = hasSeasons(item) ? (item.seasons as Season[]).find((s) => shikiIds({ ...item, id: s.id, external: s.external, seasons: undefined })[0] === shikiId) : undefined;
  if (hasSeasons(item) && !season) return null;
  const t: MediaItem | Season = season ?? item;
  if (t.status === 'completed') return null;

  const { current, total } = t.progress;
  const done = records.filter(isDone);
  const next = Math.min(total ?? Infinity, Math.max(current, ...done.map((w) => w.episode)));
  const grew = next > current;
  const marked = bulk(done);
  const fresh = [...new Map(done.filter((w) => w.episode > current && w.episode <= next && !marked.has(w)).map((w) => [w.episode, w])).values()]
    .map((w) => localDate(w.updated_at)).sort();
  // Начали серию и посмотрели хотя бы пару минут: тайтл уже идёт
  const opened = t.status === 'planned' ? records.filter((w) => !isDone(w) && (w.second ?? 0) >= 120).map((w) => localDate(w.updated_at)).sort() : [];
  if (!grew && !opened.length) return null;

  const finished = total != null && next >= total;
  const patch: Partial<MediaItem & Season> = {
    progress: { ...t.progress, current: next },
    status: finished ? 'completed' : 'in_progress',
    startedAt: t.startedAt ?? fresh[0] ?? opened[0] ?? null,
    ...(finished ? { finishedAt: fresh[fresh.length - 1] ?? null } : {}),
  };
  const log = fresh.reduce((l, d) => addToLog(l, 1, d.slice(0, 7)), item.log);
  const updatedAt = Math.max(now, item.updatedAt + 1);
  return season
    ? recalc({ ...item, seasons: (item.seasons as Season[]).map((s) => (s === season ? { ...s, ...patch } : s)), log, updatedAt })
    : { ...item, ...patch, log, updatedAt };
}
