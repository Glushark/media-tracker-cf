import type { Category } from '@/types/media';
import { isAbort, ProviderError, type MetadataProvider, type MetadataResult, type SearchOptions } from './types';
import { tmdbProvider } from './tmdb';
import { shikimoriProvider } from './shikimori';
import { jikanProvider } from './jikan';
import { anilistProvider } from './anilist';
import { googleBooksProvider } from './googlebooks';
import { openLibraryProvider } from './openlibrary';

/**
 * Цепочка источников для категории: берётся первый, который ответил результатами.
 * Если он упал или ничего не нашёл, поиск идёт дальше по списку.
 * Фильмы, сериалы и дорамы: TMDB (русские названия и описания, язык ru-RU).
 * Аниме и манга: Shikimori (русские названия и жанры), запасные Jikan (MyAnimeList) и AniList.
 * Книги: Google Books (русские издания), запасной Open Library.
 */
const CHAIN: Record<Category, MetadataProvider[]> = {
  movie: [tmdbProvider],
  series: [tmdbProvider],
  drama: [tmdbProvider],
  anime: [shikimoriProvider, jikanProvider, anilistProvider],
  manga: [shikimoriProvider, jikanProvider, anilistProvider],
  book: [googleBooksProvider, openLibraryProvider],
};

const ALL: MetadataProvider[] = [tmdbProvider, shikimoriProvider, jikanProvider, anilistProvider, googleBooksProvider, openLibraryProvider];
const byId = (id: string) => ALL.find((p) => p.id === id);

export interface SearchOutcome {
  results: MetadataResult[];
  /** Название источника, откуда пришли результаты */
  source: string;
}

export async function searchCatalog(query: string, category: Category, opts: SearchOptions = {}): Promise<SearchOutcome> {
  const errors: string[] = [];
  let answered: MetadataProvider | null = null;
  for (const provider of CHAIN[category]) {
    try {
      const results = await provider.search(query, category, opts);
      answered = provider;
      if (results.length) return { results, source: provider.label };
    } catch (e) {
      if (isAbort(e)) throw e;
      errors.push(`${provider.label}: ${e instanceof Error ? e.message : 'ошибка'}`);
    }
  }
  // Никто не нашёл. Если хоть один источник ответил, значит, тайтла просто нет; иначе показываем ошибку.
  if (answered) return { results: [], source: answered.label };
  throw new ProviderError(errors.length ? `Не удалось выполнить поиск. ${errors.join(' ')}` : 'Нет источников для этой категории.');
}

/**
 * Догружает жанры, описание и длительность у того провайдера, из которого пришёл результат.
 * Для аниме и манги из MyAnimeList и AniList дополнительно берёт русское название, жанры и описание
 * у Shikimori по id MyAnimeList (у Shikimori те же id). Если Shikimori недоступен, остаётся как есть.
 */
export async function resolveResult(result: MetadataResult, category: Category, opts: SearchOptions = {}): Promise<MetadataResult> {
  const provider = byId(result.source);
  let out = result;
  if (provider?.resolve) {
    try {
      out = await provider.resolve(result, category, opts);
    } catch (e) {
      if (isAbort(e)) throw e;
    }
  }
  if ((category === 'anime' || category === 'manga') && result.source !== 'shikimori' && result.malId && shikimoriProvider.resolve) {
    try {
      const ru = await shikimoriProvider.resolve({ ...out, externalId: String(result.malId) }, category, opts);
      out = { ...ru, source: out.source, externalId: out.externalId, posterUrl: out.posterUrl ?? ru.posterUrl };
    } catch (e) {
      if (isAbort(e)) throw e;
    }
  }
  return out;
}

export { ProviderError };
export type { MetadataProvider, MetadataResult, SearchOptions } from './types';
