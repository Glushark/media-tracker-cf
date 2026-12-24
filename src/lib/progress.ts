import type { MediaItem, Progress, Status } from '@/types/media';
import { CATEGORIES } from './constants';
import { currentSeasonIndex, hasSeasons, recalc } from './seasons';

const pad = (n: number) => String(n).padStart(2, '0');

/** Сегодняшняя дата ГГГГ-ММ-ДД по местному времени (раньше бралась по UTC и отставала на сутки ночью). */
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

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

/** Записывает отмеченное в текущий месяц. Минус снимает только то, что в этом месяце и записано. */
export function addToLog(log: MediaItem['log'], units: number, month = today().slice(0, 7)): MediaItem['log'] {
  const value = Math.max(0, (log?.[month] ?? 0) + units);
  const { [month]: _, ...rest } = log ?? {};
  const next = value ? { ...rest, [month]: value } : rest;
  return Object.keys(next).length ? next : undefined;
}

/** «+1 серия» или «−». У тайтла с сезонами меняется текущий сезон, общий прогресс пересчитывается. */
export function applyDelta(item: MediaItem, dir: 1 | -1): MediaItem {
  const next = stepItem(item, dir);
  return dir < 0 && next !== item ? { ...next, watchedAfter: Date.now() } : next;
}

function stepItem(item: MediaItem, dir: 1 | -1): MediaItem {
  const step = CATEGORIES[item.category].step;
  if (hasSeasons(item)) {
    const seasons = item.seasons ?? [];
    const idx = currentSeasonIndex(item);
    const next = advance(seasons[idx], step, dir);
    if (next === seasons[idx]) return item;
    return recalc({ ...item, seasons: seasons.map((s, i) => (i === idx ? next : s)), log: addToLog(item.log, next.progress.current - seasons[idx].progress.current), updatedAt: Date.now() });
  }
  const next = advance(item, step, dir);
  return next === item ? item : { ...next, log: addToLog(item.log, next.progress.current - item.progress.current), updatedAt: Date.now() };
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

/** Ставит статус тайтлу или сезону. «Завершено» закрывает все серии, «Запланировано» после завершённого начинает с нуля. */
export function putStatus<T extends Trackable>(t: T, status: Status): T {
  if (t.status === status) return t;
  const { current, total } = t.progress;
  const next = status === 'completed' ? total ?? current : status === 'planned' && t.status === 'completed' ? 0 : current;
  return { ...t, status, progress: { ...t.progress, current: next }, finishedAt: null };
}

/**
 * Смена статуса кнопкой в окне тайтла. Дату ставим одну: начало, когда тайтл перешёл в «В процессе».
 * Общий статус тайтла с сезонами считается по ним, поэтому досмотренные сезоны не трогаем, а меняем остальные.
 */
export function setItemStatus(item: MediaItem, status: Status): MediaItem {
  if (item.status === status) return item;
  if ((item.status === 'planned' || item.status === 'on_hold') && status === 'in_progress') return beginItem(item);
  const now = Date.now();
  if (!hasSeasons(item)) {
    const next = putStatus(item, status);
    return { ...next, updatedAt: now, ...(next.progress.current < item.progress.current ? { watchedAfter: now } : {}) };
  }
  const seasons = item.seasons ?? [];
  const going = seasons.findIndex((s) => s.status === 'in_progress');
  const at = going >= 0 ? going : seasons.findIndex((s) => s.status !== 'completed');
  return recalc({
    ...item,
    updatedAt: now,
    seasons: seasons.map((s, i) => {
      if (s.status === 'completed' || (status === 'completed' && s.release === 'announced')) return s;
      if (status === 'in_progress' || status === 'on_hold') {
        if (i === at) return putStatus(s, status);
        // Вернулись к брошенному: до остальных сезонов очередь ещё дойдёт
        return item.status === 'dropped' && s.status === 'dropped' && !s.progress.current ? putStatus(s, 'planned') : s;
      }
      return putStatus(s, status);
    }),
  });
}

/** Вернуть карточку как была. Если серий становится меньше, MAZKODI не отметит их снова по своей истории. */
export function restoreItem(was: MediaItem, from: MediaItem): MediaItem {
  const now = Date.now();
  return { ...was, updatedAt: now, ...(was.progress.current < from.progress.current ? { watchedAfter: now } : {}) };
}

/** Статусы, которые тайтл и правда может принять. С сезонами не всякий: «Запланировано» не выйдет, если один уже досмотрен. */
export const possibleStatuses = (item: MediaItem): Status[] => (['planned', 'in_progress', 'completed', 'on_hold', 'dropped'] as Status[]).filter((s) => setItemStatus(item, s).status === s);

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

const dayStart = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

/** Сколько календарных суток (по местному времени) прошло между датой и сейчас. */
export function daysAgo(ts: number, now = Date.now()): number {
  return Math.round((dayStart(now) - dayStart(ts)) / 864e5);
}

/** Момент завершения: дата «Завершено» из карточки. Если её нет, не гадаем. */
export function finishedWhen(item: MediaItem): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(item.finishedAt ?? '');
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12).getTime() : null;
}

/** «Завершено · 3 дн. назад», а без даты просто «Завершено». */
export function finishedLabel(item: MediaItem): string {
  const when = finishedWhen(item);
  const label = item.status === 'completed' ? 'Завершено' : 'Брошено';
  return when == null ? label : `${label} · ${relDate(when)}`;
}

export function relDate(ts: number): string {
  const d = daysAgo(ts);
  if (d <= 0) return 'сегодня';
  if (d === 1) return 'вчера';
  if (d < 30) return `${d} дн. назад`;
  if (d < 365) return `${Math.floor(d / 30)} мес. назад`;
  return `${Math.floor(d / 365)} г. назад`;
}
