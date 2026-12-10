import type { Category, MediaItem, Status } from '@/types/media';
import { CATEGORY_KEYS, STATUS_KEYS } from './constants';
import { minutesSpent } from './progress';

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
