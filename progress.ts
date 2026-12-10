import type { MediaItem, Progress, Status } from '@/types/media';
import { CATEGORIES } from './constants';
import { currentSeasonIndex, hasSeasons, recalc } from './seasons';

export const today = () => new Date().toISOString().slice(0, 10);

export function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

interface Trackable {
  status: Status;
  progress: Progress;
  startedAt: string | null;
  finishedAt: string | null;
}

/** Меняет прогресс тайтла или сезона на шаг и сам правит статус и даты. */
function advance<T extends Trackable>(t: T, step: number, dir: 1 | -1): T {
  const { total } = t.progress;
  let current = Math.max(0, t.progress.current + dir * step);
  if (total != null) current = Math.min(current, total);
  if (current === t.progress.current) return t;

  const patch: Partial<Trackable> = {};
  if (dir > 0 && (t.status === 'planned' || t.status === 'on_hold' || t.status === 'dropped')) {
    patch.status = 'in_progress';
    patch.startedAt = t.startedAt ?? today();
  }
  if (total != null && current >= total) {
    patch.status = 'completed';
    patch.finishedAt = today();
  }
  if (dir < 0 && t.status === 'completed') {
    patch.status = 'in_progress';
    patch.finishedAt = null;
  }
  return { ...t, progress: { ...t.progress, current }, ...patch };
}

/** «+1 серия» или «−». У тайтла с сезонами меняется текущий сезон, общий прогресс пересчитывается. */
export function applyDelta(item: MediaItem, dir: 1 | -1): MediaItem {
  const step = CATEGORIES[item.category].step;
  if (hasSeasons(item)) {
    const seasons = item.seasons ?? [];
    const idx = currentSeasonIndex(item);
    const next = advance(seasons[idx], step, dir);
    if (next === seasons[idx]) return item;
    return recalc({ ...item, seasons: seasons.map((s, i) => (i === idx ? next : s)), updatedAt: Date.now() });
  }
  const next = advance(item, step, dir);
  return next === item ? item : { ...next, updatedAt: Date.now() };
}

/** «Начать смотреть/читать»: тайтл (или его текущий сезон) переходит в «В процессе» и получает дату начала. */
export function beginItem(item: MediaItem): MediaItem {
  if (hasSeasons(item)) {
    const seasons = item.seasons ?? [];
    const idx = currentSeasonIndex(item);
    const s = seasons[idx];
    if (s.status === 'in_progress' || s.status === 'completed' || s.status === 'dropped') return item;
    const started = { ...s, status: 'in_progress' as const, startedAt: s.startedAt ?? today() };
    return recalc({ ...item, seasons: seasons.map((x, i) => (i === idx ? started : x)), updatedAt: Date.now() });
  }
  if (item.status === 'in_progress' || item.status === 'completed' || item.status === 'dropped') return item;
  return { ...item, status: 'in_progress', startedAt: item.startedAt ?? today(), updatedAt: Date.now() };
}

export function percent(item: MediaItem): number | null {
  const { current, total } = item.progress;
  return total ? Math.min(100, Math.round((current / total) * 100)) : null;
}

export function minutesSpent(item: MediaItem): number {
  return item.progress.current * CATEGORIES[item.category].minutesPerUnit;
}

export function progressText(item: MediaItem): string {
  const { current, total } = item.progress;
  return `${current}${total ? ' / ' + total : ''} ${CATEGORIES[item.category].unit}`;
}

export function fmtHours(minutes: number): string {
  return minutes < 60 ? `${minutes} мин` : `${Math.round(minutes / 60)} ч`;
}

export function relDate(ts: number): string {
  const d = Math.floor((Date.now() - ts) / 864e5);
  if (d <= 0) return 'сегодня';
  if (d === 1) return 'вчера';
  if (d < 30) return `${d} дн. назад`;
  if (d < 365) return `${Math.floor(d / 30)} мес. назад`;
  return `${Math.floor(d / 365)} г. назад`;
}
