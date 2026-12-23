import type { Category, Release } from '@/types/media';
import { shikiImage } from '@/lib/poster';
import { isAbort, ProviderError, type MetadataProvider, type MetadataResult } from './types';

/**
 * Shikimori — русскоязычная база аниме и манги/манхвы/маньхуа.
 * Ищет по русским и оригинальным названиям, жанры отдаёт по-русски. Ключ не нужен.
 * Лимит около 5 запросов в секунду.
 *
 * Сначала запросы идут через адрес /shiki на вашем сайте (на Netlify он проксирует shikimori.one, см. public/_redirects),
 * а если он недоступен, напрямую на shikimori.one. Так работает и там, где сам сайт Shikimori закрыт.
 */
const BASES = ['/shiki', 'https://shikimori.one'];
let activeBase = 0;

const KINDS: Record<string, string> = {
  tv: 'ТВ-сериал', movie: 'Фильм', ova: 'OVA', ona: 'ONA', special: 'Спешл', tv_special: 'ТВ-спешл', music: 'Клип', pv: 'PV', cm: 'Реклама',
  manga: 'Манга', manhwa: 'Манхва', manhua: 'Маньхуа', one_shot: 'Ваншот', light_novel: 'Ранобэ', novel: 'Новелла', doujin: 'Додзинси',
};

interface ListItem {
  id: number;
  name: string;
  russian?: string | null;
  url?: string | null;
  image?: { original?: string | null };
  kind?: string | null;
  status?: string | null;
  episodes?: number | null;
  chapters?: number | null;
  aired_on?: string | null;
  released_on?: string | null;
}
interface DetailItem extends ListItem {
  genres?: { name: string; russian?: string | null }[];
  description?: string | null;
}

const releaseOf = (s?: string | null): Release | undefined => (s === 'released' ? 'released' : s === 'ongoing' ? 'ongoing' : s === 'anons' ? 'announced' : undefined);
const endpoint = (c: Category) => (c === 'anime' ? 'animes' : 'mangas');
const yearOf = (d?: string | null) => (d ? Number(d.slice(0, 4)) || null : null);
/** В описаниях Shikimori встречается BBCode вида [character=1]Имя[/character]: оставляем только текст. */
const clean = (s?: string | null) => (s ? s.replace(/\[\/?[^\]]+\]/g, '').replace(/\s+/g, ' ').trim() || undefined : undefined);

/** Пробует адреса по очереди, запоминает тот, что сработал. Ответ должен быть JSON, а не страница-заглушка. */
async function call<T>(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<{ data: T; base: string }> {
  let rateLimited = false;
  let status = 0;
  for (let n = 0; n < BASES.length; n++) {
    const idx = (activeBase + n) % BASES.length;
    const base = BASES[idx];
    const url = new URL(base + path, window.location.origin);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    try {
      const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
      if (res.status === 429) { rateLimited = true; continue; }
      if (!res.ok) { status = res.status; continue; }
      if (!(res.headers.get('content-type') ?? '').includes('json')) continue; // локально /shiki отдаёт index.html
      activeBase = idx;
      return { data: (await res.json()) as T, base };
    } catch (e) {
      if (isAbort(e)) throw e;
    }
  }
  if (rateLimited) throw new ProviderError('Shikimori просит подождать пару секунд и повторить поиск.', 429);
  throw new ProviderError(status ? `Shikimori ответил ошибкой ${status} (${path}).` : 'Не удалось связаться с Shikimori.', status);
}

const toResult = (it: ListItem, category: Category): MetadataResult => ({
  source: 'shikimori',
  externalId: String(it.id),
  malId: it.id,
  url: it.url ? `https://shikimori.one${it.url}` : undefined,
  title: it.russian || it.name,
  originalTitle: it.name,
  year: yearOf(it.aired_on) ?? yearOf(it.released_on),
  posterUrl: it.image?.original ? shikiImage(it.image.original) : undefined,
  genres: [],
  release: releaseOf(it.status),
  subtitle: [it.kind ? KINDS[it.kind] ?? it.kind : '', it.russian ? it.name : ''].filter(Boolean).join(' · '),
  total: (category === 'anime' ? it.episodes : it.chapters) || null,
});

export type ShikiKind = 'animes' | 'mangas' | 'ranobe';
/** Ранобэ в приложении хранятся как книги. */
export const shikiKindOf = (c: Category): ShikiKind => (c === 'anime' ? 'animes' : c === 'manga' ? 'mangas' : 'ranobe');

export interface ShikiBrief {
  title: string;
  originalTitle: string;
  year: number | null;
  posterUrl?: string;
  url?: string;
  total: number | null;
  kind?: string;
  release?: Release;
}

/** До 50 тайтлов за один запрос (для импорта списков). censored=false, чтобы 18+ тоже находились. */
export async function shikimoriBatch(kind: ShikiKind, ids: number[], signal?: AbortSignal): Promise<Map<number, ShikiBrief>> {
  const { data } = await call<ListItem[]>(`/api/${kind}`, { ids: ids.join(','), limit: '50', censored: 'false' }, signal);
  return new Map(
    data.map((it) => [
      it.id,
      {
        title: it.russian || it.name,
        originalTitle: it.name,
        year: yearOf(it.aired_on) ?? yearOf(it.released_on),
        posterUrl: it.image?.original ? shikiImage(it.image.original) : undefined,
        url: it.url ? `https://shikimori.one${it.url}` : undefined,
        total: (kind === 'animes' ? it.episodes : it.chapters) || null,
        kind: it.kind ?? undefined,
        release: releaseOf(it.status),
      },
    ]),
  );
}

/** Тайтл из GraphQL Shikimori: в отличие от обычного API, он знает франшизу и отвечает сразу по многим. */
export interface ShikiNode {
  id: number;
  title: string;
  originalTitle: string;
  franchise?: string;
  year: number | null;
  date?: string;
  episodes: number | null;
  release?: Release;
  posterUrl?: string;
  url?: string;
}
interface RawNode {
  id: string; name: string; russian?: string | null; franchise?: string | null; status?: string | null; episodes?: number | null; url?: string | null;
  airedOn?: { date?: string | null; year?: number | null } | null; poster?: { mainUrl?: string | null } | null;
}

/** До 50 тайтлов по условиям (ids, franchise, status, kind, season, page). Значения только из каталога, не из ввода. */
export async function shikimoriQuery(args: Record<string, string | number>, signal?: AbortSignal): Promise<ShikiNode[]> {
  const list = Object.entries(args).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(', ');
  const query = `{ animes(${list}, limit: 50, censored: false) { id name russian franchise status episodes url airedOn { date year } poster { mainUrl } } }`;
  const res = await fetch('/shiki/api/graphql', { method: 'POST', signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query }) });
  if (!res.ok) throw new ProviderError(res.status === 429 ? 'Shikimori просит подождать.' : `Shikimori ответил ошибкой ${res.status}.`, res.status);
  const json = (await res.json()) as { data?: { animes?: RawNode[] }; errors?: { message?: string }[] };
  if (!json.data?.animes) throw new ProviderError(json.errors?.[0]?.message ?? 'Shikimori ответил непонятно.');
  return json.data.animes.map((n) => ({
    id: Number(n.id),
    title: n.russian || n.name,
    originalTitle: n.name,
    franchise: n.franchise ?? undefined,
    year: n.airedOn?.year ?? null,
    date: n.airedOn?.date ?? undefined,
    episodes: n.episodes || null,
    release: releaseOf(n.status),
    posterUrl: n.poster?.mainUrl ?? undefined,
    url: n.url ?? undefined,
  }));
}

export interface FranchiseNode { id: number; kind: string; year: number | null; date: number; name: string }
export interface Franchise { nodes: FranchiseNode[]; links: { from: number; to: number; relation: string }[] }

/** Все связанные тайтлы франшизы (сиквелы, приквелы, спин-оффы). Разбор защитный: формат могут менять. */
export async function shikimoriFranchise(id: number, signal?: AbortSignal): Promise<Franchise> {
  const { data } = await call<{ nodes?: Record<string, unknown>[]; links?: Record<string, unknown>[] }>(`/api/animes/${id}/franchise`, {}, signal);
  const nodes = (data.nodes ?? []).map((n) => ({
    id: Number(n.id),
    kind: String(n.kind ?? ''),
    year: Number(n.year) || null,
    date: Number(n.date) || 0,
    name: String(n.name ?? ''),
  })).filter((n) => n.id > 0);
  const links = (data.links ?? []).map((l) => ({
    from: Number(l.source_id),
    to: Number(l.target_id),
    relation: String(l.relation ?? '').toLowerCase(),
  }));
  return { nodes, links };
}

/** Жанры и описание одного тайтла. */
export async function shikimoriDetail(kind: ShikiKind, id: number, signal?: AbortSignal): Promise<{ genres: string[]; description?: string }> {
  const { data: d } = await call<DetailItem>(`/api/${kind}/${id}`, {}, signal);
  return { genres: (d.genres ?? []).map((g) => g.russian || g.name), description: clean(d.description) };
}

export const shikimoriProvider: MetadataProvider = {
  id: 'shikimori',
  label: 'Shikimori',

  async search(query, category, opts) {
    const params: Record<string, string> = { search: query, limit: '10' };
    if (opts?.adult) params.censored = 'false'; // по умолчанию 18+ скрыто
    const { data } = await call<ListItem[]>(`/api/${endpoint(category)}`, params, opts?.signal);
    return data.map((it) => toResult(it, category));
  },

  /** Жанры и описание есть только в карточке тайтла, поэтому догружаем их при выборе результата. */
  async resolve(result, category, opts) {
    const { data: d } = await call<DetailItem>(`/api/${endpoint(category)}/${result.externalId}`, {}, opts?.signal);
    return {
      ...result,
      title: d.russian || result.title,
      originalTitle: d.name || result.originalTitle,
      url: d.url ? `https://shikimori.one${d.url}` : result.url,
      genres: (d.genres ?? []).map((g) => g.russian || g.name),
      description: clean(d.description) ?? result.description,
      total: (category === 'anime' ? d.episodes : d.chapters) || result.total,
      release: releaseOf(d.status) ?? result.release,
    };
  },
};
