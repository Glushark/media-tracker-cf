import type { Category, MediaItem, Release, Season, Status } from '@/types/media';
import { isAbort, ProviderError } from '@/providers/types';
import { tmdbCollection, tmdbDetail, tmdbMovie, type TmdbDetail, type TmdbSeason } from '@/providers/tmdb';
import { shikimoriDetail, shikimoriQuery, type ShikiNode } from '@/providers/shikimori';
import { stalePoster } from './poster';
import { shikiIds } from './shikiIds';
import { mergeTags, normalizeTaxonomy } from './taxonomy';
import { itemFromResult } from './newItem';
import { putStatus } from './progress';
import { byStory, universeName } from './universe';
import { hasSeasons, recalc } from './seasons';
import { plannedSeasons, splitBySeasons, spreadProgress, tmdbId } from './tmdbEnrich';

/*
 * «Новинки» и «Показать связанные».
 *
 * Проверка собирает семьи: все части франшизы (Shikimori), серии фильмов (TMDB) или сезоны сериала.
 * Что из них показать, решается при отрисовке по текущему списку (visibleNews): только следующая часть
 * после досмотренного. Досмотрели второй сезон — третий появится сразу, без новой проверки.
 * Отказ хранится в карточке (newsSkip), поэтому с синхронизацией о нём знают все устройства.
 */

/** Одна часть семьи: тайтл каталога или сезон сериала. */
export interface Part {
  key: string;
  type: 'anime' | 'manga' | 'ranobe' | 'movie' | 'season';
  id: string;
  title: string;
  /** Основная часть истории, а не спецвыпуск или мини-серии */
  main: boolean;
  /** Продолжение, которое стоит предложить, даже если оно вышло давно и вы смотрели более поздние части */
  gap?: boolean;
  /** ГГГГ-ММ-ДД, если известна */
  date?: string;
  release?: Release;
  posterUrl?: string;
  /** Для сезона: карточка сериала, номер и все сезоны по данным TMDB */
  itemId?: string;
  number?: number;
  seasons?: TmdbSeason[];
  /** Поля для новой карточки Shikimori */
  node?: ShikiNode;
}
export interface NewsItem extends Part { sourceId: string; sourceTitle: string }
interface Family { kind: 'anime' | 'movie' | 'show'; parts: Part[] }
export interface NewsState { checkedAt: number; families: Family[] }

const KEY = 'mediatracker.news2';
export const NEWS_EVERY = 20 * 3600 * 1000;
export function loadNews(): NewsState {
  try {
    localStorage.removeItem('mediatracker.news');
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '') as NewsState;
    if (Array.isArray(raw.families)) return raw;
  } catch { /* ещё не проверяли */ }
  return { checkedAt: 0, families: [] };
}
export function saveNews(s: NewsState): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* не критично: проверим ещё раз */ }
}

const started = (i: MediaItem) => i.status === 'completed' || i.status === 'in_progress' || i.status === 'on_hold';
const isShow = (i: MediaItem) => i.category === 'series' || i.category === 'drama';
const isText = (i: MediaItem) => i.category === 'manga' || i.category === 'book';

/** Номер манги или ранобэ в Shikimori (нумерация у них общая, но отдельная от аниме). */
export function textId(i: MediaItem): number {
  if (!isText(i)) return 0;
  if (i.external?.source === 'shikimori' && i.external.id) return Number(i.external.id) || 0;
  const byId = /^shikimori-(?:manga|ranobe)-(\d+)$/.exec(i.id)?.[1];
  // Старые карточки без номера: он есть в ссылке на Shikimori или в адресе постера
  const byLink = /shikimori\.\w+\/(?:mangas|ranobe)\/[a-z]*(\d+)/.exec(i.url ?? '')?.[1] ?? /shikimori\.\w+\/(?:system\/mangas\/\w+|uploads\/poster\/mangas)\/(\d+)[./]/.exec(i.posterUrl ?? '')?.[1];
  return Number(byId ?? byLink ?? 0);
}

/** Мини-серии и спецвыпуски. Часовой спецвыпуск — это уже фильм, поэтому смотрим на длину. */
const isSide = (n: ShikiNode) =>
  n.kind === 'special' || n.kind === 'music' || n.kind === 'pv' || n.kind === 'cm' || (n.kind === 'tv_special' && n.duration < 60) || (n.duration > 0 && n.duration < 15);

const animePart = (n: ShikiNode): Part => ({
  key: `shikimori-anime-${n.id}`, type: 'anime', id: String(n.id), title: n.title, main: !isSide(n) && n.kind !== 'ova', gap: n.kind === 'tv',
  date: n.date, release: n.release, posterUrl: n.posterUrl, node: n,
});
const textPart = (n: ShikiNode): Part => {
  const type = n.kind === 'novel' || n.kind === 'light_novel' ? 'ranobe' : 'manga';
  return { key: `shikimori-${type}-${n.id}`, type, id: String(n.id), title: n.title, main: true, date: n.date, release: n.release, posterUrl: n.posterUrl, node: n };
};

const byDate = (a: Part, b: Part) => (a.date ?? '9').localeCompare(b.date ?? '9') || (a.number ?? 0) - (b.number ?? 0);
const today = () => new Date().toISOString().slice(0, 10);

/* ---------- что показать ---------- */

type State = 'done' | 'have' | 'skip' | 'none';

/**
 * Следующие части после досмотренного. Не больше двух: продолжение и, если есть свежая, мини-серия или OVA.
 * Продолжение, которое уже в списке, но не досмотрено, закрывает собой всё, что за ним.
 */
export function nextParts(sorted: Part[], stateOf: (p: Part) => State): Part[] {
  const st = sorted.map(stateOf);
  const first = st.indexOf('done');
  if (first < 0) return [];
  const last = st.lastIndexOf('done');
  const lastMain = sorted.reduce((acc, p, k) => (p.main && st[k] === 'done' ? k : acc), first);
  const out: Part[] = [];
  for (let k = first + 1; k < sorted.length; k++) {
    if (!sorted[k].main || st[k] === 'done') continue;
    const inGap = k < lastMain;
    // Пропуск между досмотренными: интересны только настоящие сезоны, и отказ от них не закрывает новые
    if (inGap && (!sorted[k].gap || st[k] === 'skip')) continue;
    // Пропущенная часть уже в планах: остальные пропуски подождут, а новинки после последней досмотренной покажем
    if (inGap && st[k] === 'have') { k = lastMain; continue; }
    if (st[k] === 'none') out.push(sorted[k]);
    break;
  }
  const since = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
  // Мини-серия тоже ждёт своей очереди: пока впереди недосмотренный сезон, то, что после него, не предлагаем
  const barrier = sorted.findIndex((p, k) => k > lastMain && p.main && (st[k] === 'have' || st[k] === 'none'));
  const side = sorted.find((p, k) => k > last && (barrier < 0 || k < barrier) && !p.main && st[k] === 'none' && (p.release !== 'released' || (p.date ?? '') >= since));
  if (side && (!out.length || byDate(side, out[0]) < 0)) out.push(side);
  return out;
}

const norm = (s?: string) => (s ?? '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Поиск карточек по номерам каталогов. */
function indexItems(items: MediaItem[]) {
  const map = new Map<string, MediaItem>();
  const skip = new Set<string>();
  for (const i of items) {
    i.newsSkip?.forEach((k) => skip.add(k));
    shikiIds(i).forEach((n) => map.set(`anime:${n}`, i));
    const t = textId(i);
    if (t) map.set(`text:${t}`, i);
    if (i.category === 'movie') {
      map.set(`movie-title:${norm(i.title)}`, i);
      const id = tmdbId(i);
      if (id) map.set(`movie:${id}`, i);
    }
  }
  const byId = new Map(items.map((i) => [i.id, i]));
  const find = (p: Part): MediaItem | undefined => {
    if (p.type === 'anime') return map.get(`anime:${p.id}`);
    if (p.type === 'movie') return map.get(`movie:${p.id}`) ?? map.get(`movie-title:${norm(p.title)}`);
    if (p.type === 'season') return byId.get(p.itemId ?? '');
    return map.get(`text:${p.id}`);
  };
  const stateOf = (p: Part): State => {
    const i = find(p);
    if (p.type === 'season') {
      if (!i) return 'skip';
      const known = knownSeasons(i, p.seasons ?? []);
      if ((p.number as number) > known) return skip.has(p.key) ? 'skip' : 'none';
      const s = i.seasons?.find((x, k) => seasonNumber(x, k) === p.number);
      const status = s?.status ?? i.status;
      return status === 'completed' || status === 'dropped' ? 'done' : 'have';
    }
    if (!i) return skip.has(p.key) ? 'skip' : 'none';
    if (p.type === 'anime' && hasSeasons(i)) {
      const s = i.seasons?.find((x) => shikiIds({ ...i, id: x.id, external: x.external, seasons: undefined })[0] === Number(p.id));
      if (s) return s.status === 'completed' || s.status === 'dropped' ? 'done' : 'have';
    }
    return i.status === 'completed' || i.status === 'dropped' ? 'done' : 'have';
  };
  return { find, stateOf, isSkipped: (p: Part) => skip.has(p.key) };
}

/** Новинки по текущему списку. */
export function visibleNews(state: NewsState, items: MediaItem[]): NewsItem[] {
  if (!state.families.length) return [];
  const { find, stateOf } = indexItems(items);
  const out: NewsItem[] = [];
  for (const f of state.families) {
    const mine = f.parts.filter((p) => stateOf(p) === 'done');
    // Повод: последнее досмотренное. Брошенное продолжений не предлагает
    const source = mine.length ? find(mine[mine.length - 1]) : undefined;
    if (!source || source.status === 'dropped') continue;
    for (const p of nextParts(f.parts, stateOf)) out.push({ ...p, sourceId: source.id, sourceTitle: source.title });
  }
  // Сначала то, что уже можно смотреть, свежее выше; потом ближайшие премьеры; без даты в конце
  return out.sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? (b.date ?? '').localeCompare(a.date ?? '') : (a.date ?? '').localeCompare(b.date ?? '')));
}

/** Строка франшизы: часть из каталога или карточка из той же вселенной. */
export interface FamilyRow { key: string; /** Карточка в библиотеке */ itemId?: string; title: string; kind: string; part?: Part; year?: number | null; status?: Status; skipped: boolean; score: number | null; scoreKey: string; text: boolean }

const KIND: Record<string, string> = { tv: 'Сериал', movie: 'Фильм', ona: 'ONA', ova: 'OVA', tv_special: 'Спецвыпуск', special: 'Спецвыпуск', anime: 'Аниме', season: 'Сезон', manga: 'Манга', ranobe: 'Ранобэ', series: 'Сериал', drama: 'Дорама', book: 'Книга' };

export const partKind = (p: Part) => KIND[p.node?.kind ?? ''] ?? KIND[p.type];

/** Раздел части. У сезона он как у карточки сериала: это может быть и дорама. */
export const partCategory = (p: Part, show?: MediaItem): Category => (p.type === 'season' ? show?.category ?? 'series' : p.type === 'ranobe' ? 'book' : p.type);

/** Вся франшиза новинки с вашими статусами: сначала части по порядку выхода, потом остальное из той же вселенной. */
export function familyRows(state: NewsState, items: MediaItem[], n: NewsItem): FamilyRow[] {
  const family = state.families.find((f) => f.parts.some((p) => p.key === n.key));
  return family ? partRows(family.parts, items, items.find((i) => i.id === n.sourceId)?.universe, n.itemId) : [];
}

/** Ключ части для карточки: по нему во франшизе видно, откуда пришли. */
export function partKey(i: MediaItem): string | undefined {
  const anime = shikiIds(i)[0];
  if (anime) return `shikimori-anime-${anime}`;
  if (textId(i)) return `shikimori-${i.category === 'book' ? 'ranobe' : 'manga'}-${textId(i)}`;
  return i.category === 'movie' && tmdbId(i) ? `tmdb-movie-${tmdbId(i)}` : undefined;
}

/** Части каталога с вашими статусами и остальное из той же вселенной. except — карточку не повторять. */
export function partRows(parts: Part[], items: MediaItem[], universe?: string, except?: string): FamilyRow[] {
  const { find, stateOf, isSkipped } = indexItems(items);
  const used = new Set<string>();
  const rows = parts.map((p): FamilyRow => {
    const known = stateOf(p);
    const i = known === 'none' || known === 'skip' ? undefined : find(p);
    if (i) used.add(i.id);
    const s = i && (p.type === 'season' ? i.seasons?.find((x, k) => seasonNumber(x, k) === p.number)
      : hasSeasons(i) ? i.seasons?.find((x) => shikiIds({ ...i, id: x.id, external: x.external, seasons: undefined })[0] === Number(p.id)) : undefined);
    const own = s?.score ?? null;
    return {
      key: p.key, itemId: i?.id, title: p.title, kind: partKind(p), part: p, status: i && (s?.status ?? i.status), skipped: isSkipped(p),
      score: own ?? i?.score ?? null, scoreKey: own != null ? p.key : i?.id ?? p.key, text: false,
    };
  });
  const rest = universe ? items.filter((i) => i.universe === universe && !used.has(i.id) && i.id !== except) : [];
  return [...rows, ...rest.sort(byStory).map((i): FamilyRow => ({ key: i.id, itemId: i.id, title: i.title, kind: KIND[i.category], year: i.year, status: i.status, skipped: false, score: i.score, scoreKey: i.id, text: isText(i) }))];
}
const isOut = (n: Part) => (n.release ? n.release !== 'announced' : !!n.date && n.date <= today());
const rank = (n: Part) => (isOut(n) ? 0 : n.date ? 1 : 2);

const dateFmt = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', year: 'numeric' });
export function partWhen(n: Part): string {
  const when = n.date ? dateFmt.format(new Date(`${n.date}T12:00:00`)) : '';
  if (n.release === 'ongoing') return 'Выходит сейчас';
  if (isOut(n)) return when ? `Вышло ${when}` : 'Уже вышло';
  return when ? `Выйдет ${when}` : 'Дата выхода неизвестна';
}

/* ---------- сезоны сериалов ---------- */

const seasonNumber = (s: Season, k: number) => Number(/-s(\d+)$/.exec(s.id)?.[1] ?? k + 1);

/** Сколько первых сезонов TMDB уже учтено в карточке. */
function knownSeasons(i: MediaItem, list: TmdbSeason[]): number {
  if (i.seasons?.length) return Math.max(...i.seasons.map(seasonNumber));
  let sum = 0;
  let n = 0;
  for (const s of list) {
    sum += s.episodes;
    if (n > 0 && sum > (i.progress.total ?? 0)) break;
    n = s.number;
  }
  return n;
}

const seasonParts = (i: MediaItem, d: TmdbDetail): Part[] =>
  d.seasons.map((s) => ({
    key: `tmdb-tv-${tmdbId(i)}-s${s.number}`, type: 'season', id: tmdbId(i) as string, itemId: i.id, number: s.number, title: `${i.title}: сезон ${s.number}`,
    main: true, date: s.date, posterUrl: i.posterUrl, seasons: d.seasons,
  }));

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
  const total = n.total && i.status !== 'completed' && n.total >= i.progress.current ? n.total : i.progress.total;
  const year = i.year ?? n.year;
  const release = n.release ?? i.release;
  return total === i.progress.total && year === i.year && release === i.release ? i : { ...i, year, release, progress: { ...i.progress, total } };
};

/** Настоящий постер вместо заглушки или старого адреса. Свои картинки и постеры других каталогов не трогаем. */
const refreshPoster = (i: MediaItem, n: ShikiNode): MediaItem => (n.posterUrl && n.posterUrl !== i.posterUrl && stalePoster(i.posterUrl) ? { ...i, posterUrl: n.posterUrl } : i);

/** Жанры из каталога, если их нет. Свои метки остаются, темы каталога встают после них. */
export function fillGenres(i: MediaItem, raw?: string[]): MediaItem {
  if (i.genres.length || !raw?.length) return i;
  const { genres, tags } = normalizeTaxonomy(raw);
  return genres.length || tags.length ? { ...i, genres, tags: mergeTags(i.tags, tags) } : i;
}

/* ---------- проверка ---------- */

interface Options {
  getItems: () => MediaItem[];
  transform: (fn: (items: MediaItem[]) => MediaItem[]) => void;
  signal: AbortSignal;
  onProgress: (share: number) => void;
}
type Patches = Map<string, (i: MediaItem) => MediaItem>;

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
  });
/** У Shikimori не больше 90 запросов в минуту */
const SHIKI_PAUSE = 800;
const chunks = <T,>(list: T[], n: number): T[][] => Array.from({ length: Math.ceil(list.length / n) }, (_, k) => list.slice(k * n, k * n + n));

/** Тайтл мог исчезнуть из TMDB: это не повод бросать всю проверку. */
async function detailOrNull(id: string, category: Category, signal?: AbortSignal): Promise<TmdbDetail | null> {
  try {
    return await tmdbDetail(id, category, signal);
  } catch (e) {
    if (e instanceof ProviderError && e.status === 404) return null;
    throw e;
  }
}
const collectionParts = async (cid: string, signal?: AbortSignal): Promise<Part[]> =>
  (await tmdbCollection(cid, signal)).map((p): Part => ({ key: `tmdb-movie-${p.id}`, type: 'movie', id: p.id, title: p.title, main: true, gap: true, date: p.date, posterUrl: p.posterUrl })).sort(byDate);

async function checkTmdb({ getItems, transform, signal, onProgress }: Options): Promise<Family[]> {
  const list = getItems().filter((i) => tmdbId(i) && (isShow(i) || (i.category === 'movie' && (started(i) || i.release !== 'released'))));
  const patches: Patches = new Map();
  const out: Family[] = [];
  const collections = new Set<string>();
  let done = 0;
  for (const group of chunks(list, 4)) {
    await Promise.all(group.map(async (i) => {
      const d = await detailOrNull(tmdbId(i) as string, i.category, signal);
      if (!d) return;
      patches.set(i.id, (cur) => (isShow(cur) ? refreshShow(cur, d) : refreshMovie(cur, d)));
      if (!started(i)) return;
      if (d.collectionId) collections.add(d.collectionId);
      if (isShow(i) && d.seasons.length > 1) out.push({ kind: 'show', parts: seasonParts(i, d) });
    }));
    done += group.length;
    onProgress(done / list.length);
  }
  for (const cid of collections) out.push({ kind: 'movie', parts: await collectionParts(cid, signal) });
  applyPatches(transform, patches);
  return out;
}

/** Что мы уже знаем о тайтле Shikimori: франшиза, дата, побочное ли. Меняется редко, поэтому храним и не переспрашиваем. */
interface Known { f?: string; d?: string; s?: 1; /** Постера нет и в каталоге: каждый день не спрашиваем */ p?: 1; /** Жанры уже спрашивали */ g?: 1; day: number }
const KNOWN_KEY = 'mediatracker.shiki';
const loadKnown = (): Record<string, Known> => { try { return JSON.parse(localStorage.getItem(KNOWN_KEY) ?? '{}') as Record<string, Known>; } catch { return {}; } };

async function checkAnime({ getItems, transform, signal, onProgress }: Options): Promise<Family[]> {
  const items = getItems();
  const byKey = new Map<string, MediaItem>();
  items.forEach((i) => { shikiIds(i).forEach((id) => byKey.set(`a${id}`, i)); const t = textId(i); if (t) byKey.set(`m${t}`, i); });
  const known = loadKnown();
  const day = Math.floor(Date.now() / 864e5);
  const patches: Patches = new Map();

  // Спрашиваем о новых, о невышедших (у них меняются серии и статус) и раз в неделю об одиночках: у них могла появиться франшиза
  // и о тех, у кого вместо постера заглушка или старый адрес
  const needsPoster = (k: string, i: MediaItem) => stalePoster(i.posterUrl) && (k[0] === 'm' || k === `a${shikiIds(i)[0]}`);
  // Тайтлам из старого импорта жанры никто не подтягивал: спрашиваем один раз, сразу по пятьдесят
  const needsGenres = (k: string, i: MediaItem) => !i.genres.length && (k[0] === 'm' || k === `a${shikiIds(i)[0]}`);
  const ask = [...byKey].filter(([k, i]) => { const n = known[k]; return !n || (needsGenres(k, i) && !n.g) || (needsPoster(k, i) && (!n.p || day - n.day >= 7)) || !n.d || i.release !== 'released' || (!n.f && day - n.day >= 7); }).map(([k]) => k);
  const groups = [...chunks(ask.filter((k) => k[0] === 'a'), 50), ...chunks(ask.filter((k) => k[0] === 'm'), 50)];
  for (const [n, keys] of groups.entries()) {
    const type = keys[0][0] === 'a' ? 'animes' : 'mangas';
    for (const node of await shikimoriQuery(type, { ids: keys.map((k) => k.slice(1)).join(',') }, signal, undefined, true)) {
      const key = `${keys[0][0]}${node.id}`;
      known[key] = { f: node.franchise, d: node.date, s: type === 'animes' && isSide(node) ? 1 : undefined, p: node.posterUrl ? undefined : 1, g: 1, day };
      const i = byKey.get(key);
      if (!i) continue;
      const poster = needsPoster(key, i);
      const genres = needsGenres(key, i);
      const facts = type === 'animes' && !hasSeasons(i);
      const before = patches.get(i.id);
      if (poster || facts || genres) patches.set(i.id, (cur) => {
        let next = before ? before(cur) : cur;
        if (facts) next = refreshAnime(next, node);
        if (poster) next = refreshPoster(next, node);
        return genres ? fillGenres(next, node.genres) : next;
      });
    }
    onProgress(((n + 1) / groups.length) * 0.4);
    await sleep(SHIKI_PAUSE, signal);
  }
  try { localStorage.setItem(KNOWN_KEY, JSON.stringify(known)); } catch { /* не критично: переспросим */ }

  // Вселенные собираем сразу: если дальше Shikimori откажет, это уже останется
  const families = new Map<string, Map<string, Member>>();
  for (const [key, item] of byKey) {
    const k = known[key];
    if (!k?.f) continue;
    const fam = families.get(k.f) ?? new Map<string, Member>();
    const prev = fam.get(item.id);
    if (!prev || (k.d ?? '9') < (prev.date ?? '9')) fam.set(item.id, { item, date: k.d, side: !!k.s });
    families.set(k.f, fam);
  }
  gatherFamilies(families, patches);
  applyPatches(transform, patches);

  const mine = [...families].filter(([, fam]) => [...fam.values()].some((m) => m.item.category === 'anime' && (m.item.status === 'completed' || hasSeasons(m.item)))).map(([f]) => f);
  const parts = new Map<string, Part[]>();
  const nameGroups = chunks(mine, 15);
  for (const [n, names] of nameGroups.entries()) {
    for (let page = 1; page <= 10; page++) {
      const nodes = await shikimoriQuery('animes', { franchise: names.join(','), kind: 'tv,movie,ona,ova,tv_special', page }, signal);
      for (const node of nodes) if (node.franchise) parts.set(node.franchise, [...(parts.get(node.franchise) ?? []), animePart(node)]);
      await sleep(SHIKI_PAUSE, signal);
      if (nodes.length < 50) break;
    }
    onProgress(0.4 + ((n + 1) / nameGroups.length) * 0.6);
  }
  // Где всё уже в списке, хранить нечего
  const { stateOf } = indexItems(getItems());
  return [...parts.values()].filter((p) => p.some((x) => stateOf(x) === 'none')).map((p) => ({ kind: 'anime', parts: p.sort(byDate) }));
}

/** Дата выхода числом: 2024-01-06 → 20240106. По ней аниме встают в порядок просмотра. */
export const dateOrder = (date?: string) => (date ? Number(date.replace(/-/g, '')) || undefined : undefined);

interface Member { item: MediaItem; date?: string; side: boolean }

/**
 * Собирает аниме и мангу одной франшизы во вселенную, если их в списке хотя бы два.
 * То, что вы уже собрали или убрали сами, не трогает; к готовой вселенной присоединяет недостающих.
 */
function gatherFamilies(families: Map<string, Map<string, Member>>, patches: Patches) {
  for (const fam of families.values()) {
    if (fam.size < 2) continue;
    const list = [...fam.values()].sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'));
    const screen = list.filter((x) => !isText(x.item));
    const name = list.find((x) => x.item.universe)?.item.universe ?? universeName((screen.length ? screen : list).map((x) => x.item.title));
    for (const { item, date, side } of list) {
      const before = patches.get(item.id);
      patches.set(item.id, (cur) => {
        const i = before ? before(cur) : cur;
        if (i.universeOff || (i.universe && i.universe !== name)) return i;
        const universeOrder = i.universeOrder ?? dateOrder(date);
        const universeSide = i.universeSide ?? (side || undefined);
        return i.universe === name && i.universeOrder === universeOrder && i.universeSide === universeSide ? i : { ...i, universe: name, universeOrder, universeSide };
      });
    }
  }
}

/** Одной правкой на всё. updatedAt растёт на единицу: сервер примет, а порядок «по обновлению» не собьётся. */
function applyPatches(transform: Options['transform'], patches: Patches) {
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

/** Полная проверка. Если один каталог недоступен, находки второго и прежние находки первого останутся. */
export async function checkNews(o: Options, previous: Family[]): Promise<{ families: Family[]; errors: string[] }> {
  const errors: string[] = [];
  let share = [0, 0];
  const report = (k: number) => (v: number) => { share = share.map((x, n) => (n === k ? v : x)); o.onProgress((share[0] + share[1]) / 2); };
  const guard = async (run: Promise<Family[]>, label: string, mine: (f: Family) => boolean) => {
    try {
      return await run;
    } catch (e) {
      if (isAbort(e)) throw e;
      errors.push(`${label}: ${e instanceof Error ? e.message : 'ошибка'}`);
      return previous.filter(mine);
    }
  };
  const [a, b] = await Promise.all([
    guard(checkTmdb({ ...o, onProgress: report(0) }), 'TMDB', (f) => f.kind !== 'anime'),
    guard(checkAnime({ ...o, onProgress: report(1) }), 'Shikimori', (f) => f.kind === 'anime'),
  ]);
  return { families: [...a, ...b], errors };
}

/* ---------- всё связанное с вселенной ---------- */

/** Есть ли с чем связать. Пока франшизу не спрашивали, отвечаем «да»: узнаем при открытии. */
export function maybeLinked(i: MediaItem): boolean {
  if (i.universe) return true;
  if (i.category === 'movie') return !!tmdbId(i);
  const known = loadKnown();
  const keys = [...shikiIds(i).map((n) => `a${n}`), ...(textId(i) ? [`m${textId(i)}`] : [])];
  return keys.some((k) => !known[k] || !!known[k].f);
}

/** Части вселенной, которых нет в списке: по франшизам Shikimori и сериям TMDB её тайтлов. */
export async function loadRelated(members: MediaItem[], signal?: AbortSignal): Promise<Part[]> {
  const out = new Map<string, Part>();
  const put = (p: Part) => out.set(p.key, p);
  const franchises = new Set<string>();
  const known = loadKnown();
  const lookup = async (type: 'animes' | 'mangas', ids: number[]) => {
    const unknown = ids.filter((id) => { const k = known[`${type === 'animes' ? 'a' : 'm'}${id}`]; if (k?.f) franchises.add(k.f); return !k; });
    for (const group of chunks(unknown, 50)) for (const n of await shikimoriQuery(type, { ids: group.join(',') }, signal)) if (n.franchise) franchises.add(n.franchise);
  };
  await lookup('animes', members.flatMap(shikiIds));
  await lookup('mangas', members.map(textId).filter(Boolean));
  if (franchises.size) {
    const franchise = [...franchises].join(',');
    for (const [type, make, extra] of [['animes', animePart, { kind: '!pv,!cm,!music' }], ['mangas', textPart, {}]] as const) {
      for (let page = 1; page <= 6; page++) {
        const nodes = await shikimoriQuery(type, { franchise, page, ...extra } as Record<string, string | number>, signal);
        nodes.map(make).forEach(put);
        if (nodes.length < 50) break;
      }
    }
  }
  const collections = new Set<string>();
  await Promise.all(members.filter((i) => tmdbId(i) && (isShow(i) || i.category === 'movie')).map(async (i) => {
    const d = await detailOrNull(tmdbId(i) as string, i.category, signal);
    if (d?.collectionId) collections.add(d.collectionId);
    if (d && isShow(i)) seasonParts(i, d).forEach(put);
  }));
  for (const cid of collections) (await collectionParts(cid, signal)).forEach(put);
  return [...out.values()].sort(byDate);
}

/** Из связанного то, чего нет в списке. Список меняется, поэтому считается при отрисовке. */
export function missingParts(parts: Part[], items: MediaItem[]): (Part & { skipped: boolean })[] {
  const { stateOf, isSkipped } = indexItems(items);
  return parts.filter((p) => { const s = stateOf(p); return s === 'none' || (s === 'skip' && isSkipped(p)); }).map((p) => ({ ...p, skipped: isSkipped(p) }));
}

/* ---------- добавление ---------- */

/** Дописать в карточку сезоны по выбранный включительно. Просмотренное остаётся просмотренным. */
export function addSeasons(i: MediaItem, p: Part, status: Status = 'planned'): MediaItem {
  const list = p.seasons ?? [];
  const known = knownSeasons(i, list);
  const old = hasSeasons(i) ? (i.seasons as Season[]) : spreadProgress(plannedSeasons(p.id, list.filter((s) => s.number <= known)), i.progress.current, i.status);
  const added = plannedSeasons(p.id, list.filter((s) => s.number > known && s.number <= (p.number as number)));
  // Досмотрен или брошен — значит, и пропущенные до него тоже, а «Смотрю» относится только к нему
  const whole = status === 'completed' || status === 'dropped';
  const next = recalc({ ...i, seasons: [...old, ...added.map((s, k) => (whole || k === added.length - 1 ? putStatus(s, status) : s))] });
  return { ...next, year: i.year, release: i.release, startedAt: i.startedAt, updatedAt: Date.now() };
}

/** Новая карточка для фильма, аниме, манги или ранобэ. */
export async function itemFromPart(p: Part, universe?: string): Promise<MediaItem> {
  if (p.type === 'movie') {
    const r = await tmdbMovie(p.id);
    return itemFromResult(r, 'movie', { universe: universe ?? r.universe });
  }
  const node = p.node as ShikiNode;
  const category: Category = p.type === 'anime' ? 'anime' : p.type === 'manga' ? 'manga' : 'book';
  // Жанры и описание желательны, но не обязательны: без них карточка всё равно полезна
  const det = await shikimoriDetail(p.type === 'anime' ? 'animes' : p.type === 'manga' ? 'mangas' : 'ranobe', node.id).catch(() => ({ genres: [], description: undefined }));
  return itemFromResult(
    { source: 'shikimori', externalId: String(node.id), title: node.title, originalTitle: node.originalTitle, year: node.year, total: node.total, release: node.release, posterUrl: node.posterUrl, url: node.url, ...det },
    category,
    universe ? { universe, universeOrder: dateOrder(node.date), universeSide: category === 'anime' && isSide(node) ? true : undefined } : {},
  );
}
