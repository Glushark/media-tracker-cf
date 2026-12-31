import type { Category, Release } from '@/types/media';
import { isAbort, ProviderError, type MetadataProvider, type MetadataResult } from './types';

const BASE = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p/w342';
const ASIAN_COUNTRIES = ['KR', 'JP', 'CN', 'TW', 'TH', 'HK'];

type Kind = 'movie' | 'tv';
const kindOf = (c: Category): Kind => (c === 'movie' ? 'movie' : 'tv');

async function get<T>(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const key = import.meta.env.VITE_TMDB_API_KEY;
  if (!key) throw new ProviderError('Не задан VITE_TMDB_API_KEY. Добавьте ключ в файл .env (см. .env.example).');
  const url = new URL(BASE + path);
  url.searchParams.set('api_key', key);
  url.searchParams.set('language', 'ru-RU');
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { signal });
  if (!res.ok) throw new ProviderError(`TMDB ответил ошибкой ${res.status}.`, res.status);
  return (await res.json()) as T;
}

interface GenreList { genres: { id: number; name: string }[] }
let genreCache: Map<number, string> | null = null;

async function genreMap(signal?: AbortSignal): Promise<Map<number, string>> {
  if (genreCache) return genreCache;
  const [m, t] = await Promise.all([
    get<GenreList>('/genre/movie/list', {}, signal),
    get<GenreList>('/genre/tv/list', {}, signal),
  ]);
  genreCache = new Map([...m.genres, ...t.genres].map((g) => [g.id, g.name]));
  return genreCache;
}

interface SearchHit {
  id: number;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  release_date?: string;
  first_air_date?: string;
  overview?: string;
  poster_path?: string | null;
  genre_ids?: number[];
  origin_country?: string[];
  original_language?: string;
  vote_average?: number;
  vote_count?: number;
}

export interface TmdbSeason { number: number; title: string; episodes: number; year: number | null; date?: string }
export interface TmdbDetail { total: number | null; release?: Release; seasons: TmdbSeason[]; universe?: string; collectionId?: string; year?: number | null }

interface RawDetail {
  runtime?: number | null;
  status?: string;
  number_of_episodes?: number | null;
  release_date?: string;
  belongs_to_collection?: { id?: number; name?: string } | null;
  seasons?: { season_number: number; name?: string; episode_count?: number; air_date?: string | null }[];
}

/** «Гарри Поттер (Коллекция)» → «Гарри Поттер» */
const collectionName = (s?: string) =>
  s?.replace(/[\s,–—-]*[([]?\s*(коллекция|collection|антология|anthology)\s*[)\]]?\s*$/i, '').replace(/^коллекция\s+/i, '').trim() || undefined;

/** Длительность или число серий, статус выхода, сезоны сериала и серия фильмов. */
export async function tmdbDetail(id: string, category: Category, signal?: AbortSignal): Promise<TmdbDetail> {
  const d = await get<RawDetail>(`/${kindOf(category)}/${id}`, {}, signal);
  if (category === 'movie') {
    return {
      total: d.runtime || null,
      release: d.status === 'Released' ? 'released' : d.status ? 'announced' : undefined,
      seasons: [],
      universe: collectionName(d.belongs_to_collection?.name),
      collectionId: d.belongs_to_collection?.id ? String(d.belongs_to_collection.id) : undefined,
      year: Number(d.release_date?.slice(0, 4)) || null,
    };
  }
  const release = d.status === 'Ended' || d.status === 'Canceled' ? 'released' : d.status === 'Returning Series' ? 'ongoing' : d.status ? 'announced' : undefined;
  // Нулевой сезон — это спецвыпуски; у ещё не снятых сезонов серий ноль.
  const seasons = (d.seasons ?? [])
    .filter((s) => s.season_number > 0 && (s.episode_count ?? 0) > 0)
    .sort((a, b) => a.season_number - b.season_number)
    .map((s) => ({
      number: s.season_number,
      title: s.name || `Сезон ${s.season_number}`,
      episodes: s.episode_count as number,
      year: s.air_date ? Number(s.air_date.slice(0, 4)) || null : null,
      date: s.air_date || undefined,
    }));
  return { total: d.number_of_episodes || null, release, seasons };
}

/** Все фильмы серии (коллекции TMDB). */
export async function tmdbCollection(id: string, signal?: AbortSignal): Promise<{ id: string; title: string; date?: string; posterUrl?: string }[]> {
  const d = await get<{ parts?: SearchHit[] }>(`/collection/${id}`, {}, signal);
  return (d.parts ?? []).map((p) => ({ id: String(p.id), title: p.title || p.name || p.original_title || '', date: p.release_date || undefined, posterUrl: p.poster_path ? IMG + p.poster_path : undefined }));
}

/** Страница каталога TMDB по условиям. Аниме отсюда убираем: для него есть свой раздел, а азиатские сериалы живут в дорамах. */
export async function tmdbDiscover(category: 'movie' | 'series' | 'drama', params: Record<string, string>, signal?: AbortSignal): Promise<{ items: (MetadataResult & { rating: number })[]; pages: number }> {
  const kind = kindOf(category);
  const ask = (extra: Record<string, string>) => get<{ results: SearchHit[]; total_pages?: number }>(`/discover/${kind}`, {
    ...params,
    ...extra,
    ...(kind === 'tv' ? { without_genres: '10767,10763,10764,10766' } : {}),
    ...(category === 'drama' ? { with_origin_country: ASIAN_COUNTRIES.join('|') } : {}),
  }, signal);
  const d = await ask({});
  const name = (h: SearchHit) => h.title || h.name || h.original_title || h.original_name || '';
  // Русского названия нет, а своё на тайском или китайском: берём английское. Не вышло — остаётся как есть
  const strange = (s: string) => /[^\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Common}\p{Script=Inherited}]/u.test(s);
  const english = new Map<number, string>();
  if (d.results.some((h) => strange(name(h)))) {
    const en = await ask({ language: 'en-US' }).catch((e: unknown) => { if (isAbort(e)) throw e; return { results: [] as SearchHit[] }; });
    en.results.forEach((h) => { if (!strange(name(h))) english.set(h.id, name(h)); });
  }
  const isAnime = (h: SearchHit) => h.original_language === 'ja' && !!h.genre_ids?.includes(16);
  const isAsian = (h: SearchHit) => !!h.origin_country?.some((c) => ASIAN_COUNTRIES.includes(c));
  const hits = d.results.filter((h) => !isAnime(h) && !(category === 'series' && isAsian(h)));
  return {
    pages: Math.min(d.total_pages ?? 1, 500), // дальше TMDB не отдаёт
    items: hits.map((h) => ({
      source: 'tmdb',
      externalId: String(h.id),
      url: `https://www.themoviedb.org/${kind}/${h.id}`,
      title: strange(name(h)) ? english.get(h.id) ?? name(h) : name(h),
      originalTitle: h.original_title || h.original_name,
      year: Number((h.release_date || h.first_air_date || '').slice(0, 4)) || null,
      posterUrl: h.poster_path ? IMG + h.poster_path : undefined,
      description: h.overview || undefined,
      genres: [],
      total: null,
      rating: (h.vote_count ?? 0) >= 5 ? h.vote_average ?? 0 : 0,
    })),
  };
}

/** Полная карточка сериала по номеру: жанры, описание и сезоны. */
export async function tmdbShow(id: string, category: Category, signal?: AbortSignal): Promise<MetadataResult> {
  const [d, more] = await Promise.all([get<SearchHit & { genres?: { name: string }[] }>(`/tv/${id}`, {}, signal), tmdbDetail(id, category, signal)]);
  return {
    source: 'tmdb',
    externalId: id,
    url: `https://www.themoviedb.org/tv/${id}`,
    title: d.name || d.original_name || '',
    originalTitle: d.original_name,
    year: Number(d.first_air_date?.slice(0, 4)) || null,
    posterUrl: d.poster_path ? IMG + d.poster_path : undefined,
    description: d.overview || undefined,
    genres: (d.genres ?? []).map((g) => g.name),
    release: more.release,
    seasons: more.seasons,
    total: more.total,
  };
}

export interface Video { key: string; site: string; type: string; iso_639_1: string; official?: boolean }
/** Ролики фильма, сериала или сезона: path вида /movie/603 или /tv/1399/season/2. */
export async function tmdbVideos(path: string): Promise<Video[]> {
  return (await get<{ results?: Video[] }>(`${path}/videos`, { include_video_language: 'ru,uk,en,null' })).results ?? [];
}

/** Полная карточка фильма по номеру, без поиска. */
export async function tmdbMovie(id: string, signal?: AbortSignal): Promise<MetadataResult> {
  const d = await get<RawDetail & SearchHit & { genres?: { name: string }[] }>(`/movie/${id}`, {}, signal);
  return {
    source: 'tmdb',
    externalId: id,
    url: `https://www.themoviedb.org/movie/${id}`,
    title: d.title || d.original_title || '',
    originalTitle: d.original_title,
    year: Number(d.release_date?.slice(0, 4)) || null,
    posterUrl: d.poster_path ? IMG + d.poster_path : undefined,
    description: d.overview || undefined,
    genres: (d.genres ?? []).map((g) => g.name),
    release: d.status === 'Released' ? 'released' : d.status ? 'announced' : undefined,
    universe: collectionName(d.belongs_to_collection?.name),
    total: d.runtime || null,
  };
}

export const tmdbProvider: MetadataProvider = {
  id: 'tmdb',
  label: 'TMDB',

  async search(query, category, opts) {
    const signal = opts?.signal;
    const kind = kindOf(category);
    const [data, genres] = await Promise.all([
      get<{ results: SearchHit[] }>(`/search/${kind}`, { query, include_adult: opts?.adult ? 'true' : 'false' }, signal),
      genreMap(signal),
    ]);
    let hits = data.results;
    if (category === 'drama') {
      const asian = hits.filter((h) => h.origin_country?.some((c) => ASIAN_COUNTRIES.includes(c)));
      if (asian.length) hits = asian;
    }
    return hits.slice(0, 8).map<MetadataResult>((h) => {
      const date = h.release_date || h.first_air_date || '';
      return {
        source: 'tmdb',
        externalId: String(h.id),
        url: `https://www.themoviedb.org/${kind}/${h.id}`,
        title: h.title || h.name || '',
        originalTitle: h.original_title || h.original_name,
        year: date ? Number(date.slice(0, 4)) || null : null,
        posterUrl: h.poster_path ? IMG + h.poster_path : undefined,
        description: h.overview || undefined,
        genres: (h.genre_ids ?? []).map((id) => genres.get(id)).filter((g): g is string => !!g),
        total: null, // уточняется в resolve()
      };
    });
  },

  async resolve(result, category, opts) {
    const d = await tmdbDetail(result.externalId, category, opts?.signal);
    return { ...result, total: d.total, release: d.release, seasons: d.seasons, universe: d.universe };
  },
};
