import type { MediaItem } from '@/types/media';

/** Вселенная: тайтлы с одинаковым полем universe, в порядке выхода. */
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

export function listUniverses(items: MediaItem[]): Universe[] {
  const map = new Map<string, MediaItem[]>();
  for (const i of items) {
    if (!i.universe) continue;
    const list = map.get(i.universe);
    if (list) list.push(i); else map.set(i.universe, [i]);
  }
  return [...map]
    .map(([name, list]) => {
      const sorted = list.sort(byRelease);
      return {
        name,
        items: sorted,
        done: sorted.filter((i) => i.status === 'completed').length,
        next: sorted.find((i) => i.status !== 'completed' && i.status !== 'dropped'),
      };
    })
    .sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name, 'ru'));
}
