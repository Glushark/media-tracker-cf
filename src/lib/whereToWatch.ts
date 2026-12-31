import type { MediaItem } from '@/types/media';
import { hboUrl } from './hbo';
import { activeUrl, hasSeasons, currentSeasonIndex } from './seasons';
import { sourceLink } from './sourceLink';
import { readWatchPlace } from './watchPlace';

export interface Place { url: string; /** Название сервиса, если ссылку нашли сами */ on?: string; /** Своей ссылки нет: кнопка ведёт в поиск Google */ search: boolean }

/**
 * Куда ведёт кнопка просмотра. Своя ссылка или MAZKODI — сразу туда, потом HBO Max, если тайтл там есть.
 * Страница каталога (TMDB, Shikimori, Google Books) фильм не показывает, поэтому вместо неё ищем в Google, где он есть.
 * Анонсы искать рано, а «Аниме открывать на Shikimori» — выбор в настройках, его не меняем.
 */
export function whereToWatch(item: MediaItem): Place | null {
  const own = activeUrl(item);
  const hbo = !own || sourceLink(own) ? hboUrl(item) : null;
  if (hbo) return { url: hbo, search: false, on: 'HBO Max' };
  const season = hasSeasons(item) ? item.seasons?.[currentSeasonIndex(item)] : undefined;
  const asIs = !sourceLink(own) || (season?.release ?? item.release) === 'announced' || (item.category === 'anime' && readWatchPlace() === 'catalog');
  if (own && asIs) return { url: own, search: false };
  if ((season?.release ?? item.release) === 'announced') return null;
  const reading = item.category === 'manga' || item.category === 'book';
  // Год отличает фильм от тёзки, а сериалам важнее номер сезона
  const detail = season && (item.seasons?.length ?? 0) > 1 ? `${currentSeasonIndex(item) + 1} сезон` : reading ? '' : item.year;
  const text = [item.title, detail, reading ? 'читать онлайн' : 'где смотреть онлайн'].filter(Boolean).join(' ');
  return { url: `https://www.google.com/search?${new URLSearchParams({ q: text })}`, search: true };
}
