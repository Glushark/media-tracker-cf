import type { MediaItem } from '@/types/media';
import { textId } from './news';
import { shikiIds } from './shikiIds';
import { tmdbId } from './tmdbEnrich';

export interface SourceLink { url: string; /** «На Shikimori»: сразу видно, куда ведёт кнопка */ label: string }

const SITES: [RegExp, string][] = [[/shikimori\./, 'На Shikimori'], [/themoviedb\.org/, 'На TMDB'], [/myanimelist\.net/, 'На MyAnimeList'], [/anilist\.co/, 'На AniList'], [/books\.google\./, 'На Google Books'], [/openlibrary\.org/, 'На Open Library']];
/** Подпись по адресу. Чужой сайт — не источник, для него есть своя кнопка просмотра. */
export function sourceLink(url?: string): SourceLink | null {
  const label = url && SITES.find(([re]) => re.test(url))?.[1];
  return label ? { url: url as string, label } : null;
}

/** Страница тайтла в каталоге: по номеру, а если его нет — по ссылке в карточке. */
export function itemSource(i: MediaItem): SourceLink | null {
  const anime = shikiIds(i)[0];
  if (anime) return sourceLink(`https://shikimori.io/animes/${anime}`);
  const text = textId(i);
  if (text) return sourceLink(`https://shikimori.io/${i.category === 'book' ? 'ranobe' : 'mangas'}/${text}`);
  const tmdb = i.category === 'movie' || i.category === 'series' || i.category === 'drama' ? tmdbId(i) : null;
  return sourceLink(tmdb ? `https://www.themoviedb.org/${i.category === 'movie' ? 'movie' : 'tv'}/${tmdb}` : i.url);
}
