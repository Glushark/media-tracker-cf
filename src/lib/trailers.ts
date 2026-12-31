import { useEffect, useState } from 'react';
import type { MediaItem } from '@/types/media';
import { tmdbVideos, type Video } from '@/providers/tmdb';
import { currentSeasonIndex, hasSeasons } from './seasons';
import { shikiIds } from './shikiIds';
import { tmdbId } from './tmdbEnrich';

/*
 * Трейлеры анонсов: TMDB для фильмов и сериалов, Shikimori для аниме.
 * Спрашиваем, только когда карточка анонса на экране. Ответ помним три дня: трейлер мог появиться позже.
 */
const KEY = 'mediatracker.trailers';
const FRESH = 3 * 24 * 3600 * 1000;
type Kept = Record<string, { at: number; url: string }>;

function read(): Kept {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Kept; } catch { return {}; }
}
const kept = read();

const LANGUAGES = ['ru', 'uk', 'en'];
/** Сначала трейлер, потом тизер; из них русский, украинский, английский. */
export function bestVideo(list: Video[]): string {
  const rank = (v: Video) => {
    const lang = LANGUAGES.indexOf(v.iso_639_1);
    return (v.type === 'Trailer' ? 0 : 10) + (lang < 0 ? 5 : lang) + (v.official ? 0 : 0.5);
  };
  const best = list.filter((v) => v.site === 'YouTube' && /^[\w-]{6,20}$/.test(v.key) && (v.type === 'Trailer' || v.type === 'Teaser')).sort((a, b) => rank(a) - rank(b))[0];
  return best ? `https://www.youtube.com/watch?v=${best.key}` : '';
}

async function shikiTrailer(id: number): Promise<string> {
  const res = await fetch(`/shiki/api/animes/${id}/videos`, { headers: { Accept: 'application/json' } });
  if (!res.ok || !res.headers.get('content-type')?.includes('json')) throw new Error(`Shikimori: ${res.status}`);
  const list = (await res.json()) as { url?: string; kind?: string }[];
  return list.find((v) => v.kind === 'pv' && /^https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//.test(v.url ?? ''))?.url?.replace(/^http:/, 'https:') ?? '';
}

function source(item: MediaItem): { key: string; load: () => Promise<string> } | null {
  if (item.category === 'manga' || item.category === 'book') return null;
  const n = hasSeasons(item) ? currentSeasonIndex(item) : 0;
  if (item.category === 'anime') {
    const season = item.seasons?.[n];
    const id = shikiIds(season ? { ...item, id: season.id, external: season.external, seasons: undefined } : item)[0];
    return id ? { key: `anime-${id}`, load: () => shikiTrailer(id) } : null;
  }
  const id = tmdbId(item);
  if (!id) return null;
  // Второму сезону трейлер первого не подойдёт, поэтому спрашиваем про сам сезон
  const path = item.category === 'movie' ? `/movie/${id}` : n > 0 ? `/tv/${id}/season/${n + 1}` : `/tv/${id}`;
  return { key: path, load: async () => bestVideo(await tmdbVideos(path)) };
}

/** Каталоги не любят, когда их спрашивают разом, поэтому запросы идут по одному. */
let line: Promise<unknown> = Promise.resolve();
const asked = new Map<string, Promise<string>>();
function trailer(key: string, load: () => Promise<string>): Promise<string> {
  const known = asked.get(key);
  if (known) return known;
  const next = line.then(load).then((url) => {
    kept[key] = { at: Date.now(), url };
    try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* не критично: спросим ещё раз */ }
    return url;
  });
  line = next.catch(() => undefined);
  asked.set(key, next);
  next.catch(() => asked.delete(key));
  return next;
}

/** Ссылка на трейлер или пустая строка, если его нет или мы ещё не знаем. */
export function useTrailer(item: MediaItem, wanted: boolean): string {
  const src = wanted ? source(item) : null;
  const key = src?.key ?? '';
  const [url, setUrl] = useState(() => kept[key]?.url ?? '');
  useEffect(() => {
    setUrl(kept[key]?.url ?? '');
    if (!src || Date.now() - (kept[key]?.at ?? 0) < FRESH) return;
    let here = true;
    trailer(key, src.load).then((u) => { if (here) setUrl(u); }, () => undefined);
    return () => { here = false; };
    // Источник однозначно задан ключом
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return url;
}
