import type { MediaItem } from '@/types/media';
import { shikimoriDetail } from '@/providers/shikimori';
import { tmdbMovie } from '@/providers/tmdb';
import { textId, type Part } from './news';
import { shikiIds } from './shikiIds';

/** Сведения для карточки: их нет в списке франшизы, поэтому спрашиваем каталог при открытии. */
export interface About { originalTitle?: string; genres: string[]; description?: string; url?: string; posterUrl?: string; year?: number | null; total?: number | null }

const cache = new Map<string, About>();
async function once(key: string, load: () => Promise<About>): Promise<About> {
  const known = cache.get(key);
  if (known) return known;
  const about = await load();
  cache.set(key, about);
  return about;
}

/** Часть франшизы, которой нет в библиотеке. show — карточка сериала, если это его новый сезон. */
export function partAbout(p: Part, show?: MediaItem, signal?: AbortSignal): Promise<About> {
  if (p.type === 'season') {
    const s = p.seasons?.find((x) => x.number === p.number);
    return Promise.resolve({ originalTitle: show?.originalTitle, genres: [...(show?.genres ?? []), ...(show?.tags ?? [])], description: show?.description, url: `https://www.themoviedb.org/tv/${p.id}/season/${p.number}`, year: s?.year, total: s?.episodes });
  }
  return once(p.key, async () => {
    if (p.type === 'movie') return tmdbMovie(p.id, signal);
    const det = await shikimoriDetail(p.type === 'anime' ? 'animes' : p.type === 'manga' ? 'mangas' : 'ranobe', Number(p.id), signal);
    return { originalTitle: p.node?.originalTitle, url: p.node?.url, year: p.node?.year, total: p.node?.total, ...det };
  });
}

/** Описание и жанры своей карточки Shikimori. null, если номера в каталоге нет. */
export async function itemAbout(i: MediaItem, signal?: AbortSignal): Promise<About | null> {
  const id = shikiIds(i)[0] ?? textId(i);
  if (!id) return null;
  const kind = i.category === 'anime' ? 'animes' : i.category === 'manga' ? 'mangas' : 'ranobe';
  return once(`${kind}-${id}`, () => shikimoriDetail(kind, id, signal));
}
