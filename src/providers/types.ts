import type { Category, ExternalSource, Release } from '@/types/media';

/** Нормализованный результат поиска, не зависящий от конкретного API. */
export interface MetadataResult {
  source: ExternalSource;
  externalId: string;
  title: string;
  originalTitle?: string;
  year: number | null;
  posterUrl?: string;
  description?: string;
  genres: string[];
  /** Вышло, онгоинг или анонс, если источник это сообщает */
  release?: Release;
  /** Короткая подпись в списке результатов (тип, оригинальное название), если жанров в поиске нет */
  subtitle?: string;
  /** Страница тайтла в источнике */
  url?: string;
  /** id в MyAnimeList: у Shikimori такие же id, по ним подтягиваются русские названия */
  malId?: number;
  /** Сезоны сериала, если источник их знает */
  seasons?: { number: number; title: string; episodes: number; year: number | null; date?: string }[];
  /** Серия фильмов, к которой относится тайтл */
  universe?: string;
  /** минуты (фильм), серии, главы или страницы; null, если неизвестно */
  total: number | null;
}

export interface SearchOptions {
  signal?: AbortSignal;
  /** Включать контент 18+ в результаты */
  adult?: boolean;
}

export interface MetadataProvider {
  id: ExternalSource;
  /** Человекочитаемое имя для подписи в интерфейсе */
  label: string;
  search(query: string, category: Category, opts?: SearchOptions): Promise<MetadataResult[]>;
  /** Необязательно: догрузить поля, которых нет в результатах поиска (жанры, описание, runtime). */
  resolve?(result: MetadataResult, category: Category, opts?: SearchOptions): Promise<MetadataResult>;
}

export class ProviderError extends Error {
  constructor(message: string, readonly status = 0) {
    super(message);
  }
}

/** Ошибка запроса, которая не лечится повтором: тайтл не найден или параметры отклонены. */
export const isClientError = (e: unknown) => e instanceof ProviderError && e.status >= 400 && e.status < 500 && e.status !== 429;

/** Источники хранятся в MediaItem.external.source, поэтому id у каждого провайдера свой. */
export const isAbort = (e: unknown) => e instanceof Error && e.name === 'AbortError';
