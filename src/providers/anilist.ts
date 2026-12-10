import type { Category } from '@/types/media';
import { ruGenre } from './genres';
import { isAbort, ProviderError, type MetadataProvider, type MetadataResult } from './types';

/** AniList: GraphQL-база аниме и манги, ключ не нужен. Названия латиницей и по-японски, без русского поиска. */
const URL_API = 'https://graphql.anilist.co';

interface Media {
  id: number;
  idMal?: number | null;
  title: { romaji?: string | null; english?: string | null; native?: string | null };
  startDate?: { year?: number | null };
  coverImage?: { large?: string | null };
  description?: string | null;
  genres?: string[];
  tags?: { name: string; rank: number }[];
  episodes?: number | null;
  chapters?: number | null;
  status?: string | null;
}

const clean = (s?: string | null) => (s ? s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() || undefined : undefined);

export const anilistProvider: MetadataProvider = {
  id: 'anilist',
  label: 'AniList',

  async search(query, category: Category, opts) {
    // isAdult: false скрывает 18+, без этого фильтра приходит всё
    const adultArg = opts?.adult ? '' : ', isAdult: false';
    const gql = `query ($search: String, $type: MediaType) {
      Page(perPage: 8) {
        media(search: $search, type: $type, sort: SEARCH_MATCH${adultArg}) {
          id idMal title { romaji english native } startDate { year } coverImage { large }
          description(asHtml: false) genres tags { name rank } episodes chapters status
        }
      }
    }`;
    let res: Response;
    try {
      res = await fetch(URL_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query: gql, variables: { search: query, type: category === 'anime' ? 'ANIME' : 'MANGA' } }),
        signal: opts?.signal,
      });
    } catch (e) {
      if (isAbort(e)) throw e;
      throw new ProviderError('Не удалось связаться с AniList.');
    }
    if (res.status === 429) throw new ProviderError('AniList просит подождать и повторить поиск.');
    if (!res.ok) throw new ProviderError(`AniList ответил ошибкой ${res.status}.`);
    const json = (await res.json()) as { data?: { Page: { media: Media[] } } };
    return (json.data?.Page.media ?? []).map<MetadataResult>((m) => {
      const themes = (m.tags ?? []).filter((t) => t.rank >= 60).slice(0, 5).map((t) => ruGenre(t.name));
      return {
        source: 'anilist',
        externalId: String(m.id),
        malId: m.idMal ?? undefined,
        url: `https://anilist.co/${category}/${m.id}`,
        title: m.title.english || m.title.romaji || m.title.native || '',
        originalTitle: m.title.native || m.title.romaji || undefined,
        year: m.startDate?.year ?? null,
        posterUrl: m.coverImage?.large ?? undefined,
        description: clean(m.description),
        genres: [...new Set([...(m.genres ?? []).map(ruGenre), ...themes])],
        total: (category === 'anime' ? m.episodes : m.chapters) ?? null,
        release: m.status === 'FINISHED' || m.status === 'CANCELLED' ? 'released' : m.status === 'RELEASING' || m.status === 'HIATUS' ? 'ongoing' : m.status === 'NOT_YET_RELEASED' ? 'announced' : undefined,
      };
    });
  },
};
