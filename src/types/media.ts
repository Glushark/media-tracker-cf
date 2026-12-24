export type Category = 'movie' | 'series' | 'anime' | 'drama' | 'manga' | 'book';

export type Status = 'in_progress' | 'planned' | 'completed' | 'on_hold' | 'dropped';

/** Статус выхода самого тайтла (не путать с вашим статусом просмотра): вышло, онгоинг, анонс */
export type Release = 'released' | 'ongoing' | 'announced';

export type SortKey = 'updated' | 'score' | 'title';

/**
 * Единица прогресса зависит от категории:
 * movie → минуты, series/anime/drama → серии, manga → главы, book → страницы.
 */
export interface Progress {
  current: number;
  /** null, если общее количество неизвестно (онгоинги) */
  total: number | null;
  season?: number;
  volume?: number;
}

export type ExternalSource = 'tmdb' | 'shikimori' | 'jikan' | 'anilist' | 'googlebooks' | 'openlibrary' | 'manual';

export interface ExternalRef {
  source: ExternalSource;
  id?: string;
  /** Названия, постеры и количество подтянуты из источника */
  /** Тип в Shikimori (tv, movie, ova…): по нему решается, можно ли считать тайтл сезоном */
  kind?: string;
  /** Связи с другими сезонами уже проверены */
  franchised?: boolean;
  briefed?: boolean;
  /** Сезоны сериала или вселенная фильма уже проверены в TMDB */
  grouped?: boolean;
  /** Жанры и описание подтянуты из источника */
  detailed?: boolean;
}

/** Сезон тайтла: у каждого свой прогресс и статус. Общие поля тайтла считаются по сезонам (lib/seasons.ts). */
export interface Season {
  id: string;
  title: string;
  status: Status;
  progress: Progress;
  score: number | null;
  year: number | null;
  release?: Release;
  startedAt: string | null;
  finishedAt: string | null;
  url?: string;
  external?: ExternalRef;
}

export interface MediaItem {
  id: string;
  title: string;
  originalTitle?: string;
  category: Category;
  status: Status;
  year: number | null;
  release?: Release;
  /** Избранное: отдельный список, а не тег */
  favorite?: boolean;
  posterUrl?: string;
  description?: string;
  genres: string[];
  tags: string[];
  /** Вселенная или серия фильмов: «Звёздные войны», «Гарри Поттер». Тайтлы собираются по одинаковому названию */
  universe?: string;
  /** Убрали из вселенной вручную: сами обратно не собираем */
  universeOff?: boolean;
  /** Место в хронологии вселенной (у аниме сюда подставляется дата выхода вида 20240106): меньше — раньше по событиям. Важен только порядок, пропуски допустимы */
  universeOrder?: number;
  /** Побочное: спецвыпуски, мини-серии, документальное. Во вселенной стоит в блоке «Связано», без номера */
  universeSide?: boolean;
  /** Новинки, от которых отказались: больше не предлагать */
  newsSkip?: string[];
  /** Страница, где смотрят или читают: кнопка «Начать» и «Продолжить» ведёт сюда */
  url?: string;
  /** Где купить (книги и манга): кнопка на карточке, пока тайтл в планах */
  buyUrl?: string;
  progress: Progress;
  /** Сезоны по порядку. Если заданы, status, progress и даты тайтла вычисляются из них */
  seasons?: Season[];
  /** 0.5–10, шаг 0.5; null — без оценки */
  score: number | null;
  notes: string;
  /** ISO-дата YYYY-MM-DD */
  startedAt: string | null;
  finishedAt: string | null;
  /** Сколько серий, глав, страниц или минут отмечено по месяцам: { '2026-12': 5 }. Отсюда статистика «По месяцам» */
  log?: Record<string, number>;
  /** Прогресс убавили вручную: отметки MAZKODI старше этого момента больше не берём, иначе они вернулись бы */
  watchedAfter?: number;
  /** Страница этого аниме на MAZKODI: известна, если его там открывали */
  mazkodiId?: number;
  createdAt: number;
  updatedAt: number;
  external?: ExternalRef;
}

export interface Filters {
  q: string;
  category: Category | 'all';
  status: Status | 'all';
  minScore: number;
  release: Release | 'all';
  favorite: boolean;
  genre: string;
  tag: string;
  universe: string;
  sort: SortKey;
}
