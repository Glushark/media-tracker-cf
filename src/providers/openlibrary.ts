import { ProviderError, type MetadataProvider, type MetadataResult } from './types';

/** Open Library — книги, ключ не нужен. */
interface Doc {
  key: string;
  title: string;
  first_publish_year?: number;
  number_of_pages_median?: number;
  subject?: string[];
  cover_i?: number;
  author_name?: string[];
}

export const openLibraryProvider: MetadataProvider = {
  id: 'openlibrary',
  label: 'Open Library',

  async search(query, _category, opts) {
    const signal = opts?.signal;
    const url = new URL('https://openlibrary.org/search.json');
    url.searchParams.set('q', query);
    url.searchParams.set('limit', '8');
    url.searchParams.set('fields', 'key,title,first_publish_year,number_of_pages_median,subject,cover_i,author_name');
    const res = await fetch(url, { signal });
    if (!res.ok) throw new ProviderError(`Open Library ответила ошибкой ${res.status}.`);
    const json = (await res.json()) as { docs: Doc[] };
    return json.docs.map<MetadataResult>((d) => ({
      source: 'openlibrary',
      externalId: d.key,
      url: `https://openlibrary.org${d.key}`,
      title: d.title,
      year: d.first_publish_year ?? null,
      posterUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : undefined,
      description: d.author_name?.length ? `Автор: ${d.author_name.slice(0, 2).join(', ')}` : undefined,
      genres: (d.subject ?? []).slice(0, 3),
      total: d.number_of_pages_median ?? null,
    }));
  },
};
