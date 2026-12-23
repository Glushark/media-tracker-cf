import type { MediaItem, Release, Season } from '@/types/media';
import { isAbort, ProviderError } from '@/providers/types';
import { tmdbCollection, tmdbDetail, tmdbMovie, type TmdbDetail, type TmdbSeason } from '@/providers/tmdb';
import { shikimoriDetail, shikimoriQuery, type ShikiNode } from '@/providers/shikimori';
import { itemFromResult } from './newItem';
import { universeName } from './universe';
import { hasSeasons, recalc } from './seasons';
import { plannedSeasons, splitBySeasons, spreadProgress, tmdbId } from './tmdbEnrich';

/*
 * «Новинки»: что вышло или анонсировано у того, что вы смотрели.
 * Факты (сколько серий, вышло или онгоинг) обновляются молча, а новый сезон, фильм или аниме
 * только предлагается: в список он попадает по кнопке. Отказ хранится в карточке (newsSkip),
 * поэтому с синхронизацией о нём знают все устройства.
 */
export interface NewsItem {
  key: string;
  kind: 'season' | 'movie' | 'anime';
  /** Карточка, из-за которой это предложено */
  sourceId: string;
  sourceTitle: string;
  title: string;
  posterUrl?: string;
  /** ГГГГ-ММ-ДД, если известна */
  date?: string;
  release?: Release;
  /** Номер в каталоге */
  id: string;
  /** Все сезоны сериала на момент проверки (для kind: season) */
  seasons?: TmdbSeason[];
  /** Сколько первых сезонов уже есть в карточке */
  known?: number;
  node?: ShikiNode;
}
export interface NewsState { checkedAt: number; items: NewsItem[] }

const KEY = 'mediatracker.news';
export const NEWS_EVERY = 20 * 3600 * 1000;
export function loadNews(): NewsState {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '') as NewsState;
    if (Array.isArray(raw.items)) return raw;
  } catch { /* ещё не проверяли */ }
  return { checkedAt: 0, items: [] };
}
export function saveNews(s: NewsState): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* не критично: проверим ещё раз */ }
}

/** Смотрел или смотрит. Брошенное и то, что только в планах, новинок не порождает. */
const watched = (i: MediaItem) => i.status === 'completed' || i.status === 'in_progress' || i.status === 'on_hold';
const isShow = (i: MediaItem) => i.category === 'series' || i.category === 'drama';

/** Номера тайтла в Shikimori, включая его сезоны. У старого импорта номер есть только в id. */
export function shikiIds(i: MediaItem): number[] {
  const one = (x: { id: string; external?: MediaItem['external'] }) =>
    x.external?.source === 'shikimori' && x.external.id ? Number(x.external.id) : Number(/^shikimori-anime-(\d+)$/.exec(x.id)?.[1] ?? 0);
  return i.category === 'anime' ? [i, ...(i.seasons ?? [])].map(one).filter((n) => n > 0) : [];
}

/** Сколько первых сезонов TMDB уже учтено в карточке. */
function knownSeasons(i: MediaItem, list: TmdbSeason[]): number {
  if (i.seasons?.length) {
    return Math.max(...i.seasons.map((s, k) => Number(/-s(\d+)$/.exec(s.id)?.[1] ?? k + 1)));
  }
  let sum = 0;
  let n = 0;
  for (const s of list) {
    sum += s.episodes;
    if (n > 0 && sum > (i.progress.total ?? 0)) break;
    n = s.number;
  }
  return n;
}

/** Тихое обновление фактов о сериале. Досмотренные сезоны не трогаем: они досмотрены в том виде, в каком были. */
export function refreshShow(i: MediaItem, d: TmdbDetail): MediaItem {
  let next = i;
  if (hasSeasons(i)) {
    const fresh = new Map(d.seasons.map((s) => [s.number, s.episodes]));
    let seasons = (i.seasons as Season[]).map((s) => {
      const total = fresh.get(Number(/^tmdb-tv-\d+-s(\d+)$/.exec(s.id)?.[1] ?? 0));
      return total && s.status !== 'completed' && total !== s.progress.total && total >= s.progress.current ? { ...s, progress: { ...s.progress, total } } : s;
    });
    // Ещё не начатому сериалу новые сезоны просто дописываем: спрашивать не о чем
    const add = i.status === 'planned' ? d.seasons.filter((s) => s.number > knownSeasons(i, d.seasons)) : [];
    if (add.length) seasons = [...seasons, ...plannedSeasons(tmdbId(i) as string, add)];
    if (add.length || seasons.some((s, k) => s !== i.seasons?.[k])) {
      next = { ...recalc({ ...i, seasons }), year: i.year, release: i.release, startedAt: i.startedAt, finishedAt: i.finishedAt };
    }
  } else if (i.status === 'planned' && d.seasons.length > 1) next = splitBySeasons(i, d.seasons);
  else if (i.status !== 'completed' && d.seasons.length <= 1 && d.total && d.total !== i.progress.total && d.total >= i.progress.current) {
    next = { ...i, progress: { ...i.progress, total: d.total } };
  }
  return d.release && d.release !== next.release ? { ...next, release: d.release } : next;
}

const refreshMovie = (i: MediaItem, d: TmdbDetail): MediaItem => {
  const total = i.status === 'planned' && d.total ? d.total : i.progress.total;
  const year = i.year ?? d.year ?? null;
  const release = d.release ?? i.release;
  return total === i.progress.total && year === i.year && release === i.release ? i : { ...i, year, release, progress: { ...i.progress, total } };
};

const refreshAnime = (i: MediaItem, n: ShikiNode): MediaItem => {
  const total = n.episodes && i.status !== 'completed' && n.episodes >= i.progress.current ? n.episodes : i.progress.total;
  const year = i.year ?? n.year;
  const release = n.release ?? i.release;
  return total === i.progress.total && year === i.year && release === i.release ? i : { ...i, year, release, progress: { ...i.progress, total } };
};

interface Options {
  getItems: () => MediaItem[];
  transform: (fn: (items: MediaItem[]) => MediaItem[]) => void;
  signal: AbortSignal;
  onProgress: (share: number) => void;
}
export interface CheckResult { items: NewsItem[]; errors: string[] }

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
  });
/** У Shikimori не больше 90 запросов в минуту */
const SHIKI_PAUSE = 700;
const chunks = <T,>(list: T[], n: number): T[][] => Array.from({ length: Math.ceil(list.length / n) }, (_, k) => list.slice(k * n, k * n + n));
const norm = (s?: string) => (s ?? '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

async function checkTmdb({ getItems, transform, signal, onProgress }: Options): Promise<NewsItem[]> {
  const all = getItems();
  const list = all.filter((i) => tmdbId(i) && (isShow(i) || (i.category === 'movie' && (watched(i) || i.release !== 'released'))));
  const patches = new Map<string, (i: MediaItem) => MediaItem>();
  const out: NewsItem[] = [];
  const collections = new Map<string, MediaItem>();
  let done = 0;
  for (const group of chunks(list, 4)) {
    await Promise.all(group.map(async (i) => {
      const id = tmdbId(i) as string;
      let d: TmdbDetail;
      try {
        d = await tmdbDetail(id, i.category, signal);
      } catch (e) {
        if (e instanceof ProviderError && e.status === 404) return; // тайтл удалили из TMDB
        throw e;
      }
      patches.set(i.id, (cur) => (isShow(cur) ? refreshShow(cur, d) : refreshMovie(cur, d)));
      if (!watched(i)) return;
      if (d.collectionId) {
        // Повод показываем самый свежий: его вы скорее помните
        const prev = collections.get(d.collectionId);
        if (!prev || (i.year ?? 0) > (prev.year ?? 0)) collections.set(d.collectionId, i);
      }
      const known = isShow(i) ? knownSeasons(i, d.seasons) : 0;
      const last = d.seasons[d.seasons.length - 1];
      if (!isShow(i) || !last || last.number <= known) return;
      const first = d.seasons.find((s) => s.number > known) as TmdbSeason;
      out.push({
        key: `tmdb-tv-${id}-s${last.number}`, kind: 'season', sourceId: i.id, sourceTitle: i.title, id, posterUrl: i.posterUrl,
        title: `${i.title}: ${first.number === last.number ? `сезон ${last.number}` : `сезоны ${first.number}–${last.number}`}`,
        date: first.date, seasons: d.seasons, known,
      });
    }));
    done += group.length;
    onProgress(done / list.length);
  }
  const have = new Set(all.filter((i) => i.category === 'movie').map(tmdbId));
  const names = new Set(all.filter((i) => i.category === 'movie').map((i) => norm(i.title)));
  for (const [cid, src] of collections) {
    const parts = await tmdbCollection(cid, signal);
    for (const p of parts) {
      if (have.has(p.id) || names.has(norm(p.title))) continue;
      out.push({ key: `tmdb-movie-${p.id}`, kind: 'movie', sourceId: src.id, sourceTitle: src.title, id: p.id, title: p.title, posterUrl: p.posterUrl, date: p.date });
    }
  }
  applyPatches(transform, patches);
  return out;
}

async function checkAnime({ getItems, transform, signal, onProgress }: Options): Promise<NewsItem[]> {
  const all = getItems().filter((i) => i.category === 'anime');
  const have = new Set(all.flatMap(shikiIds));
  const byId = new Map<number, MediaItem>();
  all.forEach((i) => shikiIds(i).forEach((id) => byId.set(id, i)));
  const patches = new Map<string, (i: MediaItem) => MediaItem>();
  const sources = new Map<string, MediaItem>();
  /** Франшиза → мои тайтлы в ней */
  const families = new Map<string, Map<string, { item: MediaItem; date?: string }>>();

  const idGroups = chunks([...byId.keys()], 50);
  for (const [n, ids] of idGroups.entries()) {
    for (const node of await shikimoriQuery({ ids: ids.join(',') }, signal)) {
      const i = byId.get(node.id);
      if (!i) continue;
      if (!hasSeasons(i)) patches.set(i.id, (cur) => refreshAnime(cur, node));
      if (node.franchise) {
        const fam = families.get(node.franchise) ?? new Map<string, { item: MediaItem; date?: string }>();
        const prev = fam.get(i.id);
        // У карточки с сезонами дата первого из них
        if (!prev || (node.date ?? '9') < (prev.date ?? '9')) fam.set(i.id, { item: i, date: node.date });
        families.set(node.franchise, fam);
      }
      if (watched(i) && node.franchise) {
        const prev = sources.get(node.franchise);
        if (!prev || i.updatedAt > prev.updatedAt) sources.set(node.franchise, i);
      }
    }
    onProgress(((n + 1) / idGroups.length) * 0.4);
    await sleep(SHIKI_PAUSE, signal);
  }

  gatherFamilies(families, patches);

  // Анонсы и онгоинги всегда, а вышедшее только за последний год: иначе список превратится в архив
  const now = new Date();
  const since = new Date(now.getTime() - 365 * 864e5).toISOString().slice(0, 10);
  const recent = `${now.getFullYear()},${now.getFullYear() - 1}`;
  const out = new Map<number, NewsItem>();
  const groups = chunks([...sources.keys()], 30);
  for (const [n, names] of groups.entries()) {
    for (const extra of [{ status: 'anons,ongoing' }, { status: 'released', season: recent }] as Record<string, string>[]) {
      for (let page = 1; page <= 5; page++) {
        const nodes = await shikimoriQuery({ franchise: names.join(','), kind: 'tv,movie,ona,ova', page, ...extra }, signal);
        for (const node of nodes) {
          const src = node.franchise ? sources.get(node.franchise) : undefined;
          if (!src || have.has(node.id) || (node.release === 'released' && (node.date ?? '') < since)) continue;
          out.set(node.id, {
            key: `shikimori-anime-${node.id}`, kind: 'anime', sourceId: src.id, sourceTitle: src.title, id: String(node.id),
            title: node.title, posterUrl: node.posterUrl, date: node.date, release: node.release, node,
          });
        }
        await sleep(SHIKI_PAUSE, signal);
        if (nodes.length < 50) break;
      }
    }
    onProgress(0.4 + ((n + 1) / groups.length) * 0.6);
  }
  applyPatches(transform, patches);
  return [...out.values()];
}

/** Дата выхода числом: 2024-01-06 → 20240106. По ней аниме встают в порядок просмотра. */
export const dateOrder = (date?: string) => (date ? Number(date.replace(/-/g, '')) || undefined : undefined);

/**
 * Собирает аниме одной франшизы во вселенную, если их в списке хотя бы два.
 * То, что вы уже собрали или убрали сами, не трогает; к готовой вселенной присоединяет недостающих.
 */
function gatherFamilies(families: Map<string, Map<string, { item: MediaItem; date?: string }>>, patches: Map<string, (i: MediaItem) => MediaItem>) {
  for (const fam of families.values()) {
    if (fam.size < 2) continue;
    const list = [...fam.values()].sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'));
    const name = list.find((x) => x.item.universe)?.item.universe ?? universeName(list.map((x) => x.item.title));
    for (const { item, date } of list) {
      const before = patches.get(item.id);
      patches.set(item.id, (cur) => {
        const i = before ? before(cur) : cur;
        if (i.universeOff || (i.universe && i.universe !== name)) return i;
        const universeOrder = i.universeOrder ?? dateOrder(date);
        return i.universe === name && i.universeOrder === universeOrder ? i : { ...i, universe: name, universeOrder };
      });
    }
  }
}

/** Одной правкой на всё. updatedAt растёт на единицу: сервер примет, а порядок «по обновлению» не собьётся. */
function applyPatches(transform: Options['transform'], patches: Map<string, (i: MediaItem) => MediaItem>) {
  transform((all) => {
    let changed = false;
    const next = all.map((i) => {
      const fresh = patches.get(i.id)?.(i) ?? i;
      if (fresh === i) return i;
      changed = true;
      return { ...fresh, updatedAt: i.updatedAt + 1 };
    });
    return changed ? next : all;
  });
}

/** Полная проверка. Если один каталог недоступен, находки второго всё равно вернутся. */
export async function checkNews(o: Options, previous: NewsItem[]): Promise<CheckResult> {
  const errors: string[] = [];
  let share = [0, 0];
  const report = (k: number) => (v: number) => { share = share.map((x, n) => (n === k ? v : x)); o.onProgress((share[0] + share[1]) / 2); };
  const guard = async (run: Promise<NewsItem[]>, label: string, mine: (n: NewsItem) => boolean) => {
    try {
      return await run;
    } catch (e) {
      if (isAbort(e)) throw e;
      errors.push(`${label}: ${e instanceof Error ? e.message : 'ошибка'}`);
      return previous.filter(mine);
    }
  };
  const [a, b] = await Promise.all([
    guard(checkTmdb({ ...o, onProgress: report(0) }), 'TMDB', (n) => n.kind !== 'anime'),
    guard(checkAnime({ ...o, onProgress: report(1) }), 'Shikimori', (n) => n.kind === 'anime'),
  ]);
  return { items: [...a, ...b], errors };
}

/** Что показывать сейчас: без отклонённого и без того, что уже добавили (в том числе с другого устройства). */
export function visibleNews(news: NewsItem[], items: MediaItem[]): NewsItem[] {
  if (!news.length) return news;
  const skip = new Set(items.flatMap((i) => i.newsSkip ?? []));
  const byId = new Map(items.map((i) => [i.id, i]));
  const movies = new Set(items.filter((i) => i.category === 'movie').map(tmdbId));
  const anime = new Set(items.flatMap(shikiIds));
  return news
    .filter((n) => {
      const src = byId.get(n.sourceId);
      if (!src || skip.has(n.key)) return false;
      if (n.kind === 'season') return watched(src) && knownSeasons(src, n.seasons ?? []) < (n.seasons?.[n.seasons.length - 1]?.number ?? 0);
      return n.kind === 'movie' ? !movies.has(n.id) : !anime.has(Number(n.id));
    })
    // Сначала то, что уже можно смотреть, свежее выше; потом ближайшие премьеры; без даты в конце
    .sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? (b.date ?? '').localeCompare(a.date ?? '') : (a.date ?? '').localeCompare(b.date ?? '')));
}
const isOut = (n: NewsItem) => (n.release ? n.release !== 'announced' : !!n.date && n.date <= new Date().toISOString().slice(0, 10));
const rank = (n: NewsItem) => (isOut(n) ? 0 : n.date ? 1 : 2);

const dateFmt = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', year: 'numeric' });
export function newsWhen(n: NewsItem): string {
  const when = n.date ? dateFmt.format(new Date(`${n.date}T12:00:00`)) : '';
  if (n.release === 'ongoing') return 'Выходит сейчас';
  if (isOut(n)) return when ? `Вышло ${when}` : 'Уже вышло';
  return when ? `Выйдет ${when}` : 'Дата выхода неизвестна';
}

/** Добавить новые сезоны в карточку. Просмотренное остаётся просмотренным. */
export function addSeasons(i: MediaItem, n: NewsItem): MediaItem {
  const list = n.seasons ?? [];
  const known = knownSeasons(i, list);
  const old = hasSeasons(i) ? (i.seasons as Season[]) : spreadProgress(plannedSeasons(n.id, list.filter((s) => s.number <= known)), i.progress.current, i.status);
  const next = recalc({ ...i, seasons: [...old, ...plannedSeasons(n.id, list.filter((s) => s.number > known))] });
  return { ...next, year: i.year, release: i.release, startedAt: i.startedAt, updatedAt: Date.now() };
}

/** Новая карточка для фильма или аниме. Вселенная берётся у того тайтла, из-за которого предложили. */
export async function itemFromNews(n: NewsItem, source: MediaItem | undefined): Promise<MediaItem> {
  const extra = source?.universe ? { universe: source.universe } : {};
  if (n.kind === 'movie') {
    const r = await tmdbMovie(n.id);
    return itemFromResult(r, 'movie', { universe: r.universe, ...extra });
  }
  const node = n.node as ShikiNode;
  // Жанры и описание желательны, но не обязательны: без них карточка всё равно полезна
  const det = await shikimoriDetail('animes', node.id).catch(() => ({ genres: [], description: undefined }));
  return itemFromResult(
    { source: 'shikimori', externalId: String(node.id), title: node.title, originalTitle: node.originalTitle, year: node.year, total: node.episodes, release: node.release, posterUrl: node.posterUrl, url: node.url, ...det },
    'anime',
    { ...extra, universeOrder: extra.universe ? dateOrder(node.date) : undefined },
  );
}
