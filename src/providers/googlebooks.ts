import { bookSections, rankBooks } from '@/lib/books';
import { isAbort, ProviderError, type MetadataProvider, type MetadataResult } from './types';

/** Google Books: русские и украинские издания. Запрос идёт через Worker (/books), там лежит ключ; без ключа Google чаще всего отказывает. */
interface Volume {
  id: string;
  volumeInfo: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    publishedDate?: string;
    pageCount?: number;
    categories?: string[];
    description?: string;
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
  };
}

const stripHtml = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

export const googleBooksProvider: MetadataProvider = {
  id: 'googlebooks',
  label: 'Google Books',

  async search(query, _category, opts) {
    let res: Response;
    try {
      res = await fetch(`/books/search?q=${encodeURIComponent(query)}`, { signal: opts?.signal });
      // Без Worker (локально) сайт отдаёт страницу вместо данных: тогда спрашиваем Google напрямую
      if (!(res.headers.get('content-type') ?? '').includes('json')) {
        res = await fetch(`https://www.googleapis.com/books/v1/volumes?${new URLSearchParams({ q: query, maxResults: '20', printType: 'books' })}`, { signal: opts?.signal });
      }
    } catch (e) {
      if (isAbort(e)) throw e;
      throw new ProviderError('Не удалось связаться с Google Books.');
    }
    if (!res.ok) {
      const reason = ((await res.json().catch(() => null)) as { error?: unknown } | null)?.error;
      throw new ProviderError(res.status === 429 ? 'Google Books просит подождать и повторить поиск.' : typeof reason === 'string' ? `${reason}.` : `Google Books ответил ошибкой ${res.status}.`);
    }
    const json = (await res.json()) as { items?: Volume[] };
    const found = (json.items ?? [])
      .filter((v) => v.volumeInfo.title)
      .map<MetadataResult>((v) => {
        const i = v.volumeInfo;
        const authors = i.authors?.length ? `Автор: ${i.authors.slice(0, 2).join(', ')}` : '';
        const desc = i.description ? stripHtml(i.description).slice(0, 600) : '';
        const thumb = i.imageLinks?.thumbnail ?? i.imageLinks?.smallThumbnail;
        return {
          source: 'googlebooks',
          externalId: v.id,
          title: i.title as string,
          year: i.publishedDate ? Number(i.publishedDate.slice(0, 4)) || null : null,
          posterUrl: thumb ? thumb.replace(/^http:/, 'https:') : undefined,
          description: [authors, desc].filter(Boolean).join('. ') || undefined,
          genres: bookSections(i.categories ?? []),
          subtitle: i.authors?.slice(0, 2).join(', '),
          total: i.pageCount || null,
        };
      });
    return rankBooks(found, query);
  },
};
