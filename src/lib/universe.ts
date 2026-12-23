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

const stage = (u: Universe) => (!u.next ? 2 : u.items.some((i) => i.status !== 'planned') ? 0 : 1);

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
    // Сначала начатые, потом нетронутые, досмотренные в конце
    .sort((a, b) => stage(a) - stage(b) || b.items.length - a.items.length || a.name.localeCompare(b.name, 'ru'));
}

/** Название без номера сезона и подзаголовка: «Поднятие уровня в одиночку 2: Восстаньте из тени» → «Поднятие уровня в одиночку». */
export function baseTitle(title: string): string {
  let t = title.trim();
  const cut = t.search(/[:.!?]\s|\s[—–-]\s/);
  if (cut >= 4) t = t.slice(0, cut + (/[!?]/.test(t[cut]) ? 1 : 0));
  // хвосты вида «2», «II», «ТВ-2», «(2019)», «Сезон 3», «Фильм»
  for (let prev = ''; prev !== t; ) {
    prev = t;
    const next = t.replace(/(?<!№)[\s,]+(\(.*\)|\d{1,2}|[IVX]{1,4}|[ТT][ВV]-?\d*|сезон\s*\d*|часть\s*\d*|фильм\s*\d*|OVA|ONA)$/iu, '').trim();
    if (next.length >= 3) t = next;
  }
  return t;
}

/** Имя вселенной для группы: самое частое название без хвостов, при равенстве — у того, что вышло раньше. */
export function universeName(titles: string[]): string {
  const count = new Map<string, number>();
  titles.map(baseTitle).forEach((t) => count.set(t, (count.get(t) ?? 0) + 1));
  return [...count].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}
