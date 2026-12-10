import type { Category } from '@/types/media';
import { ruGenre } from './genres';
import { isAbort, ProviderError, type MetadataProvider, type MetadataResult } from './types';

/** Jikan — неофициальный API MyAnimeList, ключ не нужен (лимит около 3 запросов в секунду). Названия латиницей. */
const BASE = 'https://api.jikan.moe/v4';

interface Tag { name: string }
interface JikanItem {
  mal_id: number;
  title: string;
  title_english?: string | null;
  title_japanese?: string | null;
  year?: number | null;
  aired?: { prop?: { from?: { year?: number | null } } };
  published?: { prop?: { from?: { year?: number | null } } };
  images?: { jpg?: { image_url?: string | null } };
  synopsis?: string | null;
  genres?: Tag[];
  explicit_genres?: Tag[];
  themes?: Tag[];
  demographics?: Tag[];
  episodes?: number | null;
  chapters?: number | null;
  status?: string | null;
}

/** Все теги MAL: жанры, откровенные жанры (18+), темы и демографии, без повторов. */
const allTags = (it: JikanItem): string[] => {
  const names = [...(it.genres ?? []), ...(it.explicit_genres ?? []), ...(it.themes ?? []), ...(it.demographics ?? [])].map((t) => ruGenre(t.name));
  return [...new Set(names)];
};

export const jikanProvider: MetadataProvider = {
  id: 'jikan',
  label: 'MyAnimeList (Jikan)',

  async search(query, category: Category, opts) {
    const kind = category === 'anime' ? 'anime' : 'manga';
    const url = new URL(`${BASE}/${kind}`);
    url.searchParams.set('q', query);
    url.searchParams.set('limit', '8');
    if (!opts?.adult) url.searchParams.set('sfw', 'true');
    let res: Response;
    try {
      res = await fetch(url, { signal: opts?.signal });
    } catch (e) {
      if (isAbort(e)) throw e;
      throw new ProviderError('Не удалось связаться с MyAnimeList (Jikan).');
    }
    if (res.status === 429) throw new ProviderError('Jikan просит подождать пару секунд и повторить поиск.');
    if (!res.ok) throw new ProviderError(`Jikan ответил ошибкой ${res.status}.`);
    const json = (await res.json()) as { data: JikanItem[] };
    return json.data.map<MetadataResult>((it) => ({
      source: 'jikan',
      externalId: String(it.mal_id),
      malId: it.mal_id,
      url: `https://myanimelist.net/${kind}/${it.mal_id}`,
      title: it.title_english || it.title,
      originalTitle: it.title_japanese ?? it.title,
      year: it.year ?? it.aired?.prop?.from?.year ?? it.published?.prop?.from?.year ?? null,
      posterUrl: it.images?.jpg?.image_url ?? undefined,
      description: it.synopsis ?? undefined,
      genres: allTags(it),
      release: /^(finished|discontinued)/i.test(it.status ?? '') ? 'released' : /^(currently|publishing|on hiatus)/i.test(it.status ?? '') ? 'ongoing' : /^not yet/i.test(it.status ?? '') ? 'announced' : undefined,
      total: (kind === 'anime' ? it.episodes : it.chapters) ?? null,
    }));
  },
};
