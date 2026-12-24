import type { Category, MediaItem, Status } from '@/types/media';
import { shikimoriDetail, shikimoriQuery } from '@/providers/shikimori';
import { tmdbDiscover, tmdbMovie, tmdbShow } from '@/providers/tmdb';
import type { MetadataResult } from '@/providers/types';
import { itemFromResult } from './newItem';
import { recalc } from './seasons';
import { shikiIds } from './shikiIds';
import { textId } from './news';
import { plannedSeasons, spreadProgress, tmdbId } from './tmdbEnrich';

/*
 * Каталог: новенькое по виду, жанру и году. Аниме и манга из Shikimori, остальное из TMDB.
 * Книг тут нет: Google Books умеет искать по названию, но не по году и жанру.
 */

export type CatalogType = Exclude<Category, 'book'>;
export const CATALOG_TYPES: CatalogType[] = ['anime', 'movie', 'series', 'drama', 'manga'];

export type CatalogSort = 'popular' | 'rating' | 'new';
export const CATALOG_SORTS: Record<CatalogSort, string> = { popular: 'Сначала популярное', rating: 'Сначала с высокой оценкой', new: 'Сначала новое' };

export interface CatalogQuery { type: CatalogType; genre: string; /** 'all', 'soon', 'с-по' или один год */ years: string; sort: CatalogSort }

/** Тайтл каталога. rating — средняя оценка там, 0 — ещё не оценили. */
export interface CatalogEntry extends MetadataResult { key: string; category: CatalogType; rating: number; kind?: string; /** Франшиза Shikimori: есть с чем связать */ franchise?: string }
export interface CatalogPage { entries: CatalogEntry[]; more: boolean }

/* ---------- фильтры ---------- */

const thisYear = new Date().getFullYear();
/** Годы от нового к старому, дальше десятилетиями. */
export const YEAR_OPTIONS: [string, string][] = [
  ['2020-', 'С 2020 и новее'],
  ['all', 'Все годы'],
  ['soon', 'Скоро выйдет'],
  ...Array.from({ length: thisYear - 2009 }, (_, k): [string, string] => [String(thisYear - k), String(thisYear - k)]),
  ['2000-2009', '2000-е'],
  ['1990-1999', '90-е'],
  ['1900-1989', 'До 90-х'],
];

/** Номера жанров в каталогах: у аниме, манги, фильмов и сериалов они разные. */
type Row = [string, number?, number?, number?, number?];
const GENRE_IDS: Row[] = [
  // название, аниме, манга, фильмы, сериалы и дорамы
  ['Экшен', 1, 56, 28, 10759], ['Приключения', 2, 68, 12, 10759], ['Комедия', 4, 49, 35, 35], ['Драма', 8, 50, 18, 18], ['Романтика', 22, 62, 10749],
  ['Фэнтези', 10, 57, 14, 10765], ['Фантастика', 24, 53, 878, 10765], ['Ужасы', 14, 80, 27], ['Мистика', 37, 48], ['Детектив', 7, 46, 9648, 9648], ['Триллер', 117, 153, 53],
  ['Криминал', undefined, undefined, 80, 80], ['Исторический', 13, 69, 36], ['Военный', 38, 70, 10752, 10768], ['Психологический', 40, 67], ['Повседневность', 36, 54], ['Спорт', 30, 76],
  ['Музыка', 19, 78, 10402], ['Семейный', undefined, undefined, 10751, 10751], ['Документальный', undefined, undefined, 99, 99], ['Мультфильм', undefined, undefined, 16, 16], ['Вестерн', undefined, undefined, 37, 37], ['Этти', 9, 51],
];
const THEME_IDS: Row[] = [
  ['Вампиры', 32, 64], ['Исэкай', 130, 172], ['Реинкарнация', 106, 161], ['Школа', 23, 60], ['Гарем', 35, 71], ['Меха', 18, 83], ['Космос', 29, 85], ['Самураи', 21, 88], ['Боевые искусства', 17, 66],
  ['Мифология', 6, 72], ['Видеоигры', 103, 175], ['Выживание', 141, 176], ['Путешествие во времени', 111, 174], ['Сёнэн', 27, 47], ['Сэйнэн', 42, 52],
];
const column = (t: CatalogType) => (t === 'anime' ? 1 : t === 'manga' ? 2 : t === 'movie' ? 3 : 4);
const pick = (rows: Row[], t: CatalogType) => rows.filter((r) => r[column(t)]).map((r) => r[0]);
export const genresFor = (t: CatalogType) => ({ genres: pick(GENRE_IDS, t), themes: pick(THEME_IDS, t) });
const genreId = (name: string, t: CatalogType) => [...GENRE_IDS, ...THEME_IDS].find((r) => r[0] === name)?.[column(t)];

/** Границы годов: [с, по]; пусто — без границы. */
function range(years: string): [string, string] {
  if (years === 'all' || years === 'soon') return ['', ''];
  const [from, to] = years.includes('-') ? years.split('-') : [years, years];
  return [from, to];
}

/* ---------- запросы ---------- */

const iso = (days = 0) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
const PAGE = 50;

async function shikiPage(q: CatalogQuery, page: number, adult: boolean, signal?: AbortSignal, random = false): Promise<CatalogPage> {
  const type = q.type as 'anime' | 'manga';
  const [from, to] = range(q.years);
  const genre = genreId(q.genre, q.type);
  const soon = q.years === 'soon';
  const args: Record<string, string | number> = {
    page: random ? 1 : page,
    kind: type === 'anime' ? '!music,!pv,!cm,!special' : '!light_novel,!novel',
    status: soon ? 'anons' : 'ongoing,released',
    ...(from ? { season: from === to ? from : `${from}_${to || thisYear}` } : {}),
    ...(genre ? { genre: String(genre) } : {}),
    ...(random ? { score: 7 } : {}),
  };
  const order = random ? 'random' : soon || q.sort === 'popular' ? 'popularity' : q.sort === 'rating' ? 'ranked' : 'aired_on';
  const nodes = await shikimoriQuery(type === 'anime' ? 'animes' : 'mangas', args, signal, 1, false, `limit: ${random ? 20 : PAGE}, censored: ${!adult}, order: ${order}`);
  return {
    more: nodes.length === PAGE,
    entries: nodes.map((n) => ({
      key: `${type}-${n.id}`, category: type, rating: n.rating ?? 0, kind: n.kind || undefined, franchise: n.franchise, source: 'shikimori', externalId: String(n.id), title: n.title, originalTitle: n.originalTitle,
      year: n.year, total: n.total, release: n.release, posterUrl: n.posterUrl, url: n.url, genres: [],
    })),
  };
}

async function tmdbPage(q: CatalogQuery, page: number, adult: boolean, signal?: AbortSignal, random = false): Promise<CatalogPage & { pages: number }> {
  const category = q.type as 'movie' | 'series' | 'drama';
  const date = category === 'movie' ? 'primary_release_date' : 'first_air_date';
  const [from, to] = range(q.years);
  const genre = genreId(q.genre, q.type);
  const soon = q.years === 'soon';
  const last = to && `${to}-12-31` < iso() ? `${to}-12-31` : iso();
  const byRating = q.sort === 'rating' || random;
  const { items, pages } = await tmdbDiscover(category, {
    page: String(page),
    include_adult: String(adult),
    sort_by: random ? 'popularity.desc' : soon || q.sort === 'popular' ? 'popularity.desc' : q.sort === 'rating' ? 'vote_average.desc' : `${date}.desc`,
    ...(soon ? { [`${date}.gte`]: iso(1) } : { [`${date}.lte`]: last, ...(from ? { [`${date}.gte`]: `${from}-01-01` } : {}) }),
    ...(genre ? { with_genres: String(genre) } : {}),
    // Без порога голосов наверх лезут фильмы с одной десяткой, а в новом — то, чего никто не видел
    ...(soon ? {} : { 'vote_count.gte': byRating ? (category === 'movie' ? '300' : category === 'series' ? '150' : '100') : q.sort === 'new' ? '5' : '0' }),
    ...(random ? { 'vote_average.gte': '7' } : {}),
  }, signal);
  return { pages, more: page < pages, entries: items.map((r) => ({ ...r, key: `${category}-${r.externalId}`, category })) };
}

const isShiki = (t: CatalogType) => t === 'anime' || t === 'manga';

export const catalogPage = (q: CatalogQuery, page: number, adult: boolean, signal?: AbortSignal): Promise<CatalogPage> =>
  (isShiki(q.type) ? shikiPage(q, page, adult, signal) : tmdbPage(q, page, adult, signal));

/** «Удиви меня»: случайный хороший тайтл по тем же фильтрам, которого ещё нет в библиотеке. */
export async function surprise(q: CatalogQuery, adult: boolean, skip: (e: CatalogEntry) => boolean, signal?: AbortSignal): Promise<CatalogEntry | null> {
  let pages = 1;
  for (let n = 0; n < 4; n++) {
    let found: CatalogEntry[];
    if (isShiki(q.type)) found = (await shikiPage(q, 1, adult, signal, q.years !== 'soon')).entries;
    else {
      const r = await tmdbPage(q, 1 + Math.floor(Math.random() * Math.min(pages, 25)), adult, signal, true);
      found = r.entries;
      // Первая попытка узнаёт, сколько всего страниц, следующая прыгает уже по всем
      if (n === 0 && r.pages > 1) { pages = r.pages; continue; }
    }
    const fresh = found.filter((e) => !skip(e));
    if (fresh.length) return fresh[Math.floor(Math.random() * fresh.length)];
  }
  return null;
}

/* ---------- что уже есть ---------- */

const norm = (s?: string) => (s ?? '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const group = (c: Category) => (c === 'drama' ? 'series' : c);

/** Карточка библиотеки для тайтла каталога: по номеру, а у старых записей TMDB без номера — по названию и году. */
export function ownedIndex(items: MediaItem[]): (e: CatalogEntry) => MediaItem | undefined {
  const byNumber = new Map<string, MediaItem>();
  const byTitle = new Map<string, MediaItem[]>();
  for (const i of items) {
    shikiIds(i).forEach((n) => byNumber.set(`anime-${n}`, i));
    if (i.category === 'manga' && textId(i)) byNumber.set(`manga-${textId(i)}`, i);
    if (i.category === 'movie' || i.category === 'series' || i.category === 'drama') {
      const id = tmdbId(i);
      if (id) byNumber.set(`${group(i.category)}-${id}`, i);
      else for (const t of new Set([norm(i.title), norm(i.originalTitle)])) if (t) byTitle.set(`${group(i.category)}|${t}`, [...(byTitle.get(`${group(i.category)}|${t}`) ?? []), i]);
    }
  }
  return (e) => {
    const g = group(e.category);
    const known = byNumber.get(`${g}-${e.externalId}`);
    if (known || isShiki(e.category)) return known;
    const near = (i: MediaItem) => !i.year || !e.year || Math.abs(i.year - e.year) <= 1;
    return [norm(e.title), norm(e.originalTitle)].flatMap((t) => (t ? byTitle.get(`${g}|${t}`) ?? [] : [])).find(near);
  };
}

/* ---------- добавление ---------- */

const details = new Map<string, MetadataResult>();

/** Полные сведения: описание, жанры, сезоны. Помним до закрытия вкладки. */
export async function catalogDetail(e: CatalogEntry, signal?: AbortSignal): Promise<MetadataResult> {
  const known = details.get(e.key);
  if (known) return known;
  let full: MetadataResult;
  if (isShiki(e.category)) full = { ...e, ...(await shikimoriDetail(e.category === 'anime' ? 'animes' : 'mangas', Number(e.externalId), signal)) };
  else full = e.category === 'movie' ? await tmdbMovie(e.externalId, signal) : await tmdbShow(e.externalId, e.category, signal);
  details.set(e.key, full);
  return full;
}

/** Новая карточка с выбранным статусом. Даты не ставим: когда смотрели на самом деле, знаете только вы. */
export function itemFromCatalog(e: CatalogEntry, full: MetadataResult, status: Status): MediaItem {
  const base = itemFromResult({ ...full, title: e.title, posterUrl: full.posterUrl ?? e.posterUrl }, e.category, full.universe ? { universe: full.universe } : {});
  if (e.kind && base.external) base.external = { ...base.external, kind: e.kind };
  if (full.seasons && full.seasons.length > 1) {
    const next = recalc({ ...base, seasons: spreadProgress(plannedSeasons(full.externalId, full.seasons), 0, status) });
    return { ...next, year: base.year, release: base.release };
  }
  return { ...base, status, progress: { ...base.progress, current: status === 'completed' ? base.progress.total ?? 0 : 0 } };
}
