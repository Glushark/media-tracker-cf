import { isAbort, ProviderError, type MetadataProvider, type MetadataResult } from './types';

/** Google Books: хорошо находит книги на русском, ключ не нужен (лимит у анонимных запросов невысокий). */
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
    const url = new URL('https://www.googleapis.com/books/v1/volumes');
    url.searchParams.set('q', query);
    url.searchParams.set('maxResults', '8');
    url.searchParams.set('printType', 'books');
    let res: Response;
    try {
      res = await fetch(url, { signal: opts?.signal });
    } catch (e) {
      if (isAbort(e)) throw e;
      throw new ProviderError('Не удалось связаться с Google Books.');
    }
    if (res.status === 429) throw new ProviderError('Google Books просит подождать и повторить поиск.');
    if (!res.ok) throw new ProviderError(`Google Books ответил ошибкой ${res.status}.`);
    const json = (await res.json()) as { items?: Volume[] };
    return (json.items ?? [])
      .filter((v) => v.volumeInfo.title)
      .map<MetadataResult>((v) => {
        const i = v.volumeInfo;
        const authors = i.authors?.length ? `Автор: ${i.authors.slice(0, 2).join(', ')}` : '';
        const desc = i.description ? stripHtml(i.description).slice(0, 600) : '';
        const thumb = i.imageLinks?.thumbnail ?? i.imageLinks?.smallThumbnail;
        return {
          source: 'googlebooks',
          externalId: v.id,
          url: `https://books.google.com/books?id=${v.id}`,
          title: i.title as string,
          year: i.publishedDate ? Number(i.publishedDate.slice(0, 4)) || null : null,
          posterUrl: thumb ? thumb.replace(/^http:/, 'https:') : undefined,
          description: [authors, desc].filter(Boolean).join('. ') || undefined,
          genres: [...new Set((i.categories ?? []).flatMap((c) => c.split('/').map((x) => x.trim())))].slice(0, 3),
          subtitle: i.authors?.slice(0, 2).join(', '),
          total: i.pageCount || null,
        };
      });
  },
};
