import type { MediaItem } from '@/types/media';

/** Вселенная: тайтлы с одинаковым полем universe, по событиям или по выходу. */
export interface Universe {
  name: string;
  /** Все тайтлы: сначала основные по порядку, потом первоисточник, потом связанное */
  items: MediaItem[];
  /** Что смотрят по порядку, с номерами */
  main: MediaItem[];
  /** Манга, ранобэ и книги, по которым снято остальное */
  sources: MediaItem[];
  /** Спецвыпуски, мини-серии, документальное */
  side: MediaItem[];
  /** Манга вышла позже экранной истории: она по мотивам, а не первоисточник */
  adapted: boolean;
  /** Сколько завершено из основных */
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

const isText = (i: MediaItem) => i.category === 'manga' || i.category === 'book';

interface Dated { type: string; date?: string }

/**
 * Книги и манга появились позже первой экранной части, значит, сделаны по её мотивам («Звёздные Войны»).
 * Смотрим на самую раннюю: «Рагнарёк» вышел после аниме, но история началась с ранобэ. У книг в карточке
 * бывает год переиздания, поэтому, если они есть, считаем их первоисточником.
 */
export function textsAfterScreen(own: MediaItem[], missing: Dated[] = []): boolean {
  if (own.some((i) => i.category === 'book')) return false;
  const years = (text: boolean) => [
    ...own.filter((i) => isText(i) === text).map((i) => i.year),
    ...missing.filter((p) => (p.type === 'manga' || p.type === 'ranobe') === text).map((p) => (p.date ? Number(p.date.slice(0, 4)) : null)),
  ].filter((y): y is number => !!y);
  const text = years(true);
  const screen = years(false);
  return text.length > 0 && screen.length > 0 && Math.min(...text) > Math.min(...screen);
}

/** Делит вселенную на блоки. Если она целиком из книг, книги и есть основное. */
export function splitUniverse(list: MediaItem[]): Pick<Universe, 'main' | 'sources' | 'side'> {
  const screen = list.some((i) => !isText(i));
  const sources = screen ? list.filter(isText) : [];
  const rest = screen ? list.filter((i) => !isText(i)) : list;
  const main = rest.filter((i) => !i.universeSide);
  return main.length ? { main, sources, side: rest.filter((i) => i.universeSide) } : { main: rest, sources, side: [] };
}

const stage = (u: Universe) => (!u.next ? 2 : u.main.some((i) => i.status !== 'planned') ? 0 : 1);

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
      const parts = splitUniverse(sorted);
      return {
        name,
        items: [...parts.main, ...parts.sources, ...parts.side],
        ...parts,
        adapted: textsAfterScreen(list),
        done: parts.main.filter((i) => i.status === 'completed').length,
        next: parts.main.find((i) => i.status !== 'completed' && i.status !== 'dropped'),
      };
    })
    // Сначала начатые, потом нетронутые, досмотренные в конце
    .sort((a, b) => stage(a) - stage(b) || b.main.length - a.main.length || a.name.localeCompare(b.name, 'ru'));
}

/** Внутри вселенной её название и так в заголовке: на узкой карточке важнее то, чем части отличаются. Полное видно при наведении и в карточке. */
export function shortTitle(title: string, universe?: string): string {
  if (!universe || !title.toLowerCase().startsWith(universe.toLowerCase()) || /^[\p{L}\p{N}]/u.test(title.slice(universe.length))) return title;
  const tail = title.slice(universe.length).replace(/^[\s:.,–—-]+/, '');
  return tail.length >= 6 ? tail[0].toUpperCase() + tail.slice(1) : title;
}

interface Missing { key: string; date?: string; itemId?: string }

/** Недостающие части на свои места: сезон после своего сериала, остальное по дате выхода. Где порядок задан вручную, даты с ним не сравнить: такие встают в конец. */
export function mergeMissing<P extends Missing>(own: MediaItem[], missing: P[], sort: UniverseSort | null): (MediaItem | P)[] {
  const out: (MediaItem | P)[] = [...own];
  const manual = sort === 'story' && own.some((i) => i.universeOrder != null && i.universeOrder < 1e7);
  const when = (x: MediaItem | P) => ('key' in x ? Number(x.date?.replace(/-/g, '')) || Infinity
    : sort === 'story' ? x.universeOrder ?? Infinity
    // У карточки известен только год: считаем, что она вышла раньше недостающих того же года
    : x.year ? x.year * 1e4 : Infinity);
  for (const p of missing) {
    let at = -1;
    const home = p.itemId ? out.findIndex((x) => 'id' in x && !('key' in x) && x.id === p.itemId) : -1;
    if (home >= 0) {
      at = home + 1;
      for (let x = out[at]; x && 'key' in x && x.itemId === p.itemId; x = out[++at]);
    } else if (sort && !manual && p.date) {
      const d = when(p);
      at = out.findIndex((x) => when(x) > d);
    }
    if (at < 0) out.push(p); else out.splice(at, 0, p);
  }
  return out;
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
