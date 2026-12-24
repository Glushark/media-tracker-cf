import type { MediaItem, Season, Status } from '@/types/media';
import { isAbort, isClientError } from '@/providers/types';
import { tmdbDetail, type TmdbSeason } from '@/providers/tmdb';
import type { EnrichState } from './enrich';
import { hasSeasons, recalc } from './seasons';

/*
 * Данные TMDB для тайтлов, которые уже в списке: сериалы делятся на сезоны,
 * а фильмы одной серии (коллекции TMDB) получают общую вселенную.
 */

const isShow = (i: MediaItem) => i.category === 'series' || i.category === 'drama';

/** Номер в TMDB: из external, а если карточку заводили без поиска, из ссылки на themoviedb.org. */
export function tmdbId(item: MediaItem): string | null {
  if (item.external?.source === 'tmdb' && item.external.id) return String(item.external.id);
  const m = /themoviedb\.org\/(movie|tv)\/(\d+)/.exec(item.url ?? '');
  return m && (m[1] === 'movie') === (item.category === 'movie') ? m[2] : null;
}

const needs = (i: MediaItem) =>
  !i.external?.grouped && !!tmdbId(i) && ((isShow(i) && !hasSeasons(i)) || (i.category === 'movie' && !i.universe));
/** Что разбирать: сериалы на сезоны или фильмы по вселенным */
export type TmdbPart = 'shows' | 'movies';
const inPart = (part: TmdbPart) => (i: MediaItem) => isShow(i) === (part === 'shows');
export const pendingTmdb = (items: MediaItem[], part: TmdbPart) => items.filter(needs).filter(inPart(part)).length;

/** Пустые сезоны «В планах» по данным TMDB. */
export const plannedSeasons = (showId: string, list: TmdbSeason[]): Season[] =>
  list.map((s) => ({
    id: `tmdb-tv-${showId}-s${s.number}`,
    title: s.title,
    status: 'planned',
    progress: { current: 0, total: s.episodes },
    score: null,
    year: s.year,
    startedAt: null,
    finishedAt: null,
  }));

/**
 * Раскладывает общий прогресс по сезонам по порядку: 8 серий из 16 станут «первый сезон досмотрен, второй впереди».
 * Уже завершённый сериал остаётся завершённым целиком.
 */
export function spreadProgress(seasons: Season[], current: number, status: Status): Season[] {
  let left = Math.max(0, current);
  // Статус недосмотренной части: пауза и «брошено» остаются на том сезоне, где остановились.
  let rest: Status | null = status === 'on_hold' || status === 'dropped' ? status : status === 'in_progress' && current === 0 ? 'in_progress' : null;
  return seasons.map((s) => {
    const total = s.progress.total;
    if (status === 'completed') return { ...s, status, progress: { ...s.progress, current: total ?? 0 } };
    const seen = total == null ? left : Math.min(left, total);
    left -= seen;
    if (total != null && total > 0 && seen === total) return { ...s, status: 'completed', progress: { ...s.progress, current: seen } };
    const own: Status = rest ?? (seen > 0 ? 'in_progress' : 'planned');
    rest = null;
    return { ...s, status: own, progress: { ...s.progress, current: seen } };
  });
}

/** Тайтл, разбитый по сезонам. Если сезон один, делить нечего. */
export function splitBySeasons(item: MediaItem, list: TmdbSeason[]): MediaItem {
  const id = tmdbId(item);
  if (!id || list.length < 2 || hasSeasons(item)) return item;
  const seasons = spreadProgress(plannedSeasons(id, list), item.progress.current, item.status);
  const next = recalc({ ...item, seasons });
  return { ...next, year: item.year ?? next.year, release: item.release, startedAt: item.startedAt, finishedAt: next.status === 'completed' ? item.finishedAt : null };
}

interface Options {
  getItems: () => MediaItem[];
  transform: (fn: (items: MediaItem[]) => MediaItem[]) => void;
  onProgress: (s: EnrichState) => void;
  signal: AbortSignal;
  part: TmdbPart;
}

export async function enrichTmdb({ getItems, transform, onProgress, signal, part }: Options): Promise<EnrichState> {
  const list = getItems().filter(needs).filter(inPart(part));
  let grouped = 0;
  let universes = 0;
  let missing = 0;
  let done = 0;
  try {
    for (const it of list) {
      if (signal.aborted) return { state: 'done', updated: universes, missing, grouped, stopped: true };
      onProgress({ state: 'running', phase: 'tmdb', done, total: list.length });
      try {
        const d = await tmdbDetail(tmdbId(it) as string, it.category, signal);
        transform((all) =>
          all.map((cur) => {
            if (cur.id !== it.id || !needs(cur)) return cur;
            const next = isShow(cur) ? splitBySeasons(cur, d.seasons) : d.universe ? { ...cur, universe: d.universe } : cur;
            if (hasSeasons(next)) grouped++;
            else if (next.universe) universes++;
            return { ...next, updatedAt: cur.updatedAt + 1, external: { ...cur.external, source: 'tmdb' as const, id: tmdbId(cur) as string, grouped: true } };
          }),
        );
      } catch (e) {
        if (isAbort(e)) throw e;
        if (!isClientError(e)) throw e;
        missing++;
      }
      done++;
    }
  } catch (e) {
    if (isAbort(e)) return { state: 'done', updated: universes, missing, grouped, stopped: true };
    return { state: 'error', message: e instanceof Error ? e.message : 'Не удалось получить данные TMDB.' };
  }
  return { state: 'done', updated: universes, missing, grouped, stopped: false };
}
