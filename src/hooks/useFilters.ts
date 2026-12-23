import { useDeferredValue, useMemo, useState } from 'react';
import type { Filters, MediaItem } from '@/types/media';
import { universeCompare, type UniverseSort } from '@/lib/universe';
import { GENRES } from '@/lib/taxonomy';

export const DEFAULT_FILTERS: Filters = { q: '', category: 'all', status: 'all', release: 'all', favorite: false, minScore: 0, genre: 'all', tag: 'all', universe: 'all', sort: 'updated' };

export function useFilters(items: MediaItem[], universeSort: UniverseSort) {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);

  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => setFilters((f) => ({ ...f, [key]: value }));
  const reset = () => setFilters((f) => ({ ...DEFAULT_FILTERS, sort: f.sort }));

  /** Только те жанры, которые есть в библиотеке, в каноничном порядке. */
  const genres = useMemo(() => GENRES.filter((g) => items.some((i) => i.genres.includes(g))), [items]);
  const tags = useMemo(() => [...new Set(items.flatMap((i) => i.tags))].sort((a, b) => a.localeCompare(b, 'ru')), [items]);

  // Поле поиска остаётся отзывчивым: тяжёлая фильтрация идёт с низким приоритетом
  const deferredQ = useDeferredValue(filters.q);

  const shown = useMemo(() => {
    const q = deferredQ.trim().toLowerCase();
    const list = items.filter(
      (i) =>
        (!q || i.title.toLowerCase().includes(q) || (i.originalTitle ?? '').toLowerCase().includes(q) || (i.universe ?? '').toLowerCase().includes(q)) &&
        (filters.category === 'all' || i.category === filters.category) &&
        (filters.status === 'all' || i.status === filters.status) &&
        (!filters.favorite || i.favorite) &&
        (filters.release === 'all' || i.release === filters.release) &&
        (filters.minScore === 0 || (i.score ?? 0) >= filters.minScore) &&
        (filters.genre === 'all' || i.genres.includes(filters.genre)) &&
        (filters.tag === 'all' || i.tags.includes(filters.tag)) &&
        (filters.universe === 'all' || i.universe === filters.universe),
    );
    // Внутри вселенной важен порядок истории или выхода, а не дата правки
    if (filters.universe !== 'all' && filters.sort === 'updated') return list.sort(universeCompare(universeSort));
    return list.sort((a, b) => {
      if (filters.sort === 'score') return (b.score ?? -1) - (a.score ?? -1);
      if (filters.sort === 'title') return a.title.localeCompare(b.title, 'ru');
      return b.updatedAt - a.updatedAt;
    });
  }, [items, filters, deferredQ, universeSort]);

  const dirty =
    filters.q !== '' || filters.category !== 'all' || filters.status !== 'all' || filters.release !== 'all' || filters.favorite || filters.minScore !== 0 || filters.genre !== 'all' || filters.tag !== 'all' || filters.universe !== 'all';

  return { filters, set, reset, genres, tags, shown, dirty };
}
