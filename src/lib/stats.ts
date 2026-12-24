import type { Category, MediaItem, Status } from '@/types/media';
import { CATEGORIES, CATEGORY_KEYS, STATUS_KEYS } from './constants';
import { minutesSpent, today } from './progress';

export interface Stats {
  byCategory: Record<Category, number>;
  byStatus: Record<Status, number>;
  /** 10 корзин: оценки 0.5–1, 1.5–2, … 9.5–10 */
  histogram: number[];
  average: number | null;
  scored: number;
  minutes: number;
}

export function computeStats(items: MediaItem[]): Stats {
  const byCategory = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, 0])) as Record<Category, number>;
  const byStatus = Object.fromEntries(STATUS_KEYS.map((k) => [k, 0])) as Record<Status, number>;
  const histogram = Array<number>(10).fill(0);
  let sum = 0;
  let scored = 0;
  let minutes = 0;

  for (const i of items) {
    byCategory[i.category]++;
    byStatus[i.status]++;
    minutes += minutesSpent(i);
    if (i.score != null) {
      sum += i.score;
      scored++;
      histogram[Math.min(9, Math.max(0, Math.ceil(i.score) - 1))]++;
    }
  }
  return { byCategory, byStatus, histogram, average: scored ? sum / scored : null, scored, minutes };
}

/** С этого дня дата «Завершено» ставится только руками, значит, ей можно верить. Раньше она появлялась при заполнении списка. */
const TRUST_DATES = '2026-12-21';

export interface MonthStat { month: string; minutes: number }

/**
 * Часы по месяцам: всё, что отмечено «+1» (log), и то, что завершено с датой, вписанной вручную.
 * Дата без отметок годится для фильма (его смотрят за раз) или когда известно и начало: иначе весь сериал лёг бы в месяц финала.
 */
export function monthStats(items: MediaItem[], count = 12): MonthStat[] {
  const sum = new Map<string, number>();
  const add = (month: string, units: number, i: MediaItem) => sum.set(month, (sum.get(month) ?? 0) + units * CATEGORIES[i.category].minutesPerUnit);
  for (const i of items) {
    if (i.log) for (const [m, units] of Object.entries(i.log)) add(m, units, i);
    else if (i.status === 'completed' && (i.finishedAt ?? '') >= TRUST_DATES && (i.category === 'movie' || (i.startedAt ?? '') >= TRUST_DATES)) add((i.finishedAt as string).slice(0, 7), i.progress.current, i);
  }
  const now = today().slice(0, 7);
  const first = [...sum.keys()].sort()[0];
  if (!first) return [];
  const out: MonthStat[] = [];
  for (let d = new Date(`${now}-01T12:00:00`); out.length < count; d.setMonth(d.getMonth() - 1)) {
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (month < first) break;
    out.unshift({ month, minutes: sum.get(month) ?? 0 });
  }
  return out;
}

export interface GenreStat { genre: string; titles: number; average: number | null }

/** Жанры по числу просмотренного: завершённое и то, что уже начато. */
export function genreStats(items: MediaItem[]): { genres: GenreStat[]; without: number } {
  const map = new Map<string, { n: number; sum: number; scored: number }>();
  let without = 0;
  for (const i of items) {
    if (i.status !== 'completed' && !i.progress.current) continue;
    if (!i.genres.length && (i.category === 'anime' || i.category === 'manga')) without++;
    // Жанры из списка придуманы для кино: у книг раздел («Саморазвитие», «Финансы») лежит в тегах
    for (const g of i.category === 'book' ? [...i.genres, ...i.tags] : i.genres) {
      const x = map.get(g) ?? { n: 0, sum: 0, scored: 0 };
      map.set(g, { n: x.n + 1, sum: x.sum + (i.score ?? 0), scored: x.scored + (i.score != null ? 1 : 0) });
    }
  }
  const genres = [...map].map(([genre, x]) => ({ genre, titles: x.n, average: x.scored ? x.sum / x.scored : null }));
  return { genres: genres.sort((a, b) => b.titles - a.titles || (b.average ?? 0) - (a.average ?? 0)), without };
}
