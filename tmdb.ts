import type { Category } from '@/types/media';
import { ProviderError, type MetadataProvider, type MetadataResult } from './types';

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
  if (!res.ok) throw new ProviderError(`TMDB ответил ошибкой ${res.status}.`);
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
    const signal = opts?.signal;
    const kind = kindOf(category);
    if (kind === 'movie') {
      const d = await get<{ runtime?: number | null; status?: string }>(`/movie/${result.externalId}`, {}, signal);
      const release = d.status === 'Released' ? 'released' : d.status ? 'announced' : undefined;
      return { ...result, total: d.runtime || null, release };
    }
    const d = await get<{ number_of_episodes?: number | null; status?: string }>(`/tv/${result.externalId}`, {}, signal);
    const release = d.status === 'Ended' || d.status === 'Canceled' ? 'released' : d.status === 'Returning Series' ? 'ongoing' : d.status ? 'announced' : undefined;
    return { ...result, total: d.number_of_episodes || null, release };
  },
};
