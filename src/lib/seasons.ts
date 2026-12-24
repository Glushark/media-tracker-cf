import type { MediaItem, Progress, Release, Season, Status } from '@/types/media';
import { isCatalogUrl, mazkodiUrl } from './mazkodi';
import { readWatchPlace } from './watchPlace';
import { shikiIds } from './shikiIds';

/*
 * Сезоны. Если у тайтла есть seasons, его общий статус, прогресс и даты не вводятся вручную,
 * а считаются по сезонам (recalc). Порядок в массиве seasons и есть порядок сезонов.
 */

export const hasSeasons = (i: MediaItem): boolean => !!i.seasons && i.seasons.length > 0;

/** Общий статус по статусам сезонов. */
export function deriveStatus(seasons: Season[]): Status {
  const st = seasons.map((s) => s.status);
  if (st.every((s) => s === st[0])) return st[0];
  if (st.includes('in_progress')) return 'in_progress';
  if (st.every((s) => s === 'completed' || s === 'dropped')) return st.includes('dropped') ? 'dropped' : 'completed';
  if (st.includes('on_hold')) return 'on_hold';
  if (st.includes('completed')) return 'in_progress'; // что-то досмотрено, остальное ещё впереди
  if (st.includes('dropped')) return 'dropped';
  return 'planned';
}

export interface Aggregate {
  status: Status;
  progress: Progress;
  startedAt: string | null;
  finishedAt: string | null;
  year: number | null;
  release?: Release;
}

/** Выход тайтла по сезонам: всё вышло, всё анонс, иначе онгоинг (часть вышла, часть ещё впереди). */
export function deriveRelease(seasons: Season[]): Release | undefined {
  const r = seasons.map((s) => s.release).filter((x): x is Release => !!x);
  if (!r.length) return undefined;
  if (r.every((x) => x === 'released')) return 'released';
  if (r.every((x) => x === 'announced')) return 'announced';
  return 'ongoing';
}

export function aggregate(seasons: Season[]): Aggregate {
  const totals = seasons.map((s) => s.progress.total);
  const total = totals.every((t) => t != null) ? totals.reduce<number>((a, t) => a + (t as number), 0) : null;
  const current = seasons.reduce((a, s) => a + s.progress.current, 0);
  const status = deriveStatus(seasons);
  const starts = seasons.map((s) => s.startedAt).filter((d): d is string => !!d).sort();
  const ends = seasons.map((s) => s.finishedAt).filter((d): d is string => !!d).sort();
  return {
    status,
    progress: { current, total },
    startedAt: starts[0] ?? null,
    finishedAt: status === 'completed' ? ends[ends.length - 1] ?? null : null,
    year: seasons.find((s) => s.year != null)?.year ?? null,
    release: deriveRelease(seasons),
  };
}

/** Пересчитывает общие поля по сезонам. Без сезонов возвращает тайтл как есть. */
export function recalc(item: MediaItem): MediaItem {
  if (!item.seasons || !item.seasons.length) return item;
  const a = aggregate(item.seasons);
  return {
    ...item,
    status: a.status,
    progress: { ...item.progress, ...a.progress },
    startedAt: a.startedAt,
    finishedAt: a.finishedAt,
    year: a.year ?? item.year,
    release: a.release ?? item.release,
  };
}

/** Сезон, к которому применяются «+1 серия» и «Начать»: идущий сейчас, иначе первый нерешённый, иначе последний. */
export function currentSeasonIndex(item: MediaItem): number {
  const s = item.seasons ?? [];
  const going = s.findIndex((x) => x.status === 'in_progress');
  if (going >= 0) return going;
  const open = s.findIndex((x) => x.status !== 'completed' && x.status !== 'dropped');
  return open >= 0 ? open : Math.max(0, s.length - 1);
}

/**
 * Ссылка текущего сезона, а если её нет, общая ссылка тайтла.
 * Аниме открываем на MAZKODI сразу на нужной серии, если в карточке не вписана своя ссылка. Анонсы смотреть ещё негде.
 */
export function activeUrl(item: MediaItem): string | undefined {
  const t = hasSeasons(item) ? item.seasons?.[currentSeasonIndex(item)] : item;
  const own = t?.url ?? item.url;
  if (!t || item.category !== 'anime' || !isCatalogUrl(own) || readWatchPlace() === 'catalog' || (t.release ?? item.release) === 'announced') return own;
  const id = shikiIds({ ...item, id: t.id, external: t.external, seasons: undefined })[0];
  const page = hasSeasons(item) ? undefined : item.mazkodiId;
  return page || id ? mazkodiUrl({ own: page, shiki: id }, t.progress.current, t.progress.total) : own;
}

/** «Сезон 2 из 3» для карточки. */
export function seasonLabel(item: MediaItem): string | null {
  if (!hasSeasons(item)) return null;
  return `Сезон ${currentSeasonIndex(item) + 1} из ${item.seasons?.length}`;
}
