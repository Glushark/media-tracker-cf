import type { MediaItem } from '@/types/media';

/** Вселенная: тайтлы с одинаковым полем universe, по событиям или по выходу. */
export interface Universe {
  name: string;
  items: MediaItem[];
  done: number;
  /** Первый по порядку, который ещё не завершён и не брошен */
  next?: MediaItem;
}

/** По году выхода; без года в конец. Внутри одного года по названию, чтобы порядок не прыгал. */
export const byRelease = (a: MediaItem, b: MediaItem) =>
  (a.year ?? 9999) - (b.year ?? 9999) || a.title.localeCompare(b.title, 'ru', { numeric: true });

/** Порядок внутри вселенной: story — по событиям истории, release — по выходу. */
export type UniverseSort = 'story' | 'release';

/** По событиям. Без места в хронологии (антологии, спецвыпуски) в конец, по году выхода. */
export const byStory = (a: MediaItem, b: MediaItem) =>
  (a.universeOrder ?? Infinity) === (b.universeOrder ?? Infinity) ? byRelease(a, b) : (a.universeOrder ?? Infinity) - (b.universeOrder ?? Infinity);

export const universeCompare = (sort: UniverseSort) => (sort === 'story' ? byStory : byRelease);

const SORT_KEY = 'mediatracker.universeSort';
export function readUniverseSort(): UniverseSort {
  try { return localStorage.getItem(SORT_KEY) === 'release' ? 'release' : 'story'; } catch { return 'story'; }
}
export function saveUniverseSort(sort: UniverseSort): void {
  try { localStorage.setItem(SORT_KEY, sort); } catch { /* не критично */ }
}

export function listUniverses(items: MediaItem[], sort: UniverseSort): Universe[] {
  const map = new Map<string, MediaItem[]>();
  for (const i of items) {
    if (!i.universe) continue;
    const list = map.get(i.universe);
    if (list) list.push(i); else map.set(i.universe, [i]);
  }
  return [...map]
    .map(([name, list]) => {
      const sorted = list.sort(universeCompare(sort));
      return {
        name,
        items: sorted,
        done: sorted.filter((i) => i.status === 'completed').length,
        next: sorted.find((i) => i.status !== 'completed' && i.status !== 'dropped'),
      };
    })
    .sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name, 'ru'));
}
