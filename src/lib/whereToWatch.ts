import type { MediaItem } from '@/types/media';
import { hboUrl } from './hbo';
import { activeUrl, hasSeasons, currentSeasonIndex } from './seasons';
import { itemSource, sourceLink } from './sourceLink';
import { readWatchPlace } from './watchPlace';

/** Текущий сезон или сам тайтл ещё не вышел. */
export function isAnnounced(item: MediaItem): boolean {
  const season = hasSeasons(item) ? item.seasons?.[currentSeasonIndex(item)] : undefined;
  return (season?.release ?? item.release) === 'announced';
}

/** «Выйдет в 2027» для анонса, в котором ещё ничего не отмечено. */
export function soonLabel(item: MediaItem): string | null {
  const now = hasSeasons(item) ? item.seasons?.[currentSeasonIndex(item)] : item;
  if (!now || !isAnnounced(item) || now.progress.current > 0) return null;
  return now.year && now.year >= new Date().getFullYear() ? `Выйдет в ${now.year}` : 'Ещё не вышло';
}

export interface Place { url: string; /** Название сервиса, если ссылку нашли сами */ on?: string; /** Своей ссылки нет: кнопка ведёт в поиск Google */ search: boolean; /** Ещё не вышло: показываем страницу тайтла, а не место для просмотра */ soon?: boolean }

/**
 * Куда ведёт кнопка просмотра. Своя ссылка или MAZKODI — сразу туда, потом HBO Max, если тайтл там есть.
 * Страница каталога (TMDB, Shikimori, Google Books) фильм не показывает, поэтому вместо неё ищем в Google, где он есть.
 * Анонс смотреть ещё негде: ведём на его страницу в каталоге. А «Аниме открывать на Shikimori» — выбор в настройках, его не меняем.
 */
export function whereToWatch(item: MediaItem): Place {
  const own = activeUrl(item);
  const hbo = !own || sourceLink(own) ? hboUrl(item) : null;
  if (hbo) return { url: hbo, search: false, on: 'HBO Max' };
  const season = hasSeasons(item) ? item.seasons?.[currentSeasonIndex(item)] : undefined;
  const google = (q: string) => `https://www.google.com/search?${new URLSearchParams({ q })}`;
  if (isAnnounced(item) && (!own || sourceLink(own))) {
    return { url: sourceLink(own)?.url ?? itemSource(item)?.url ?? google([item.title, item.year].filter(Boolean).join(' ')), search: false, soon: true };
  }
  const asIs = !sourceLink(own) || (item.category === 'anime' && readWatchPlace() === 'catalog');
  if (own && asIs) return { url: own, search: false };
  const reading = item.category === 'manga' || item.category === 'book';
  // Год отличает фильм от тёзки, а сериалам важнее номер сезона
  const detail = season && (item.seasons?.length ?? 0) > 1 ? `${currentSeasonIndex(item) + 1} сезон` : reading ? '' : item.year;
  const text = [item.title, detail, reading ? 'читать онлайн' : 'где смотреть онлайн'].filter(Boolean).join(' ');
  return { url: google(text), search: true };
}
