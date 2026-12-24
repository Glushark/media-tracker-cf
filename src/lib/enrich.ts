import type { MediaItem, Season } from '@/types/media';
import { isAbort, isClientError } from '@/providers/types';
import { stalePoster } from './poster';
import { shikiKindOf, shikimoriBatch, shikimoriDetail, shikimoriFranchise, type Franchise, type ShikiBrief, type ShikiKind } from '@/providers/shikimori';
import { buildGroup, itemToSeason, SEASON_KINDS, seasonChain } from './franchise';
import { hasSeasons } from './seasons';
import { mergeTags, normalizeTaxonomy } from './taxonomy';

export type EnrichState =
  | { state: 'running'; phase: 'brief' | 'seasons' | 'detail' | 'tmdb'; done: number; total: number }
  | { state: 'done'; updated: number; missing: number; grouped: number; stopped: boolean }
  | { state: 'error'; message: string };

interface Options {
  getItems: () => MediaItem[];
  transform: (fn: (items: MediaItem[]) => MediaItem[]) => void;
  onProgress: (s: EnrichState) => void;
  signal: AbortSignal;
  /** Дополнительно подтянуть жанры и описания (по одному запросу на тайтл, медленно) */
  withGenres: boolean;
  /** Объединить сезоны одного аниме в одну карточку и добавить недостающие как «В планах» */
  withSeasons: boolean;
}

/** У Shikimori лимит 5 запросов в секунду и 90 в минуту: держим паузу между запросами. */
const BATCH_PAUSE = 800;
const DETAIL_PAUSE = 750;

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const t = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
  });

async function retry<T>(fn: () => Promise<T>, signal: AbortSignal): Promise<T> {
  for (let n = 0; ; n++) {
    try {
      return await fn();
    } catch (e) {
      if (isAbort(e) || n >= 2 || isClientError(e)) throw e;
      await sleep(3000 * (n + 1), signal); // часто это лимит запросов: ждём и пробуем снова
    }
  }
}

export const isShikimoriItem = (i: MediaItem) => i.external?.source === 'shikimori' && !!i.external.id;
const needsBrief = (i: MediaItem) => isShikimoriItem(i) && (!i.external?.briefed || !i.external.kind);
const needsSeasons = (i: MediaItem) =>
  isShikimoriItem(i) && i.category === 'anime' && !i.external?.franchised && !hasSeasons(i) && (!i.external?.kind || SEASON_KINDS.includes(i.external.kind));
export const pendingBrief = (items: MediaItem[]) => items.filter(needsBrief).length;
export const pendingSeasons = (items: MediaItem[]) => items.filter(needsSeasons).length;
export const pendingDetail = (items: MediaItem[]) => items.filter((i) => isShikimoriItem(i) && !i.external?.detailed).length;

/** Порция тайтлов. Если Shikimori отклонил запрос, делит её пополам, пока не найдёт проблемный тайтл, и пропускает только его. */
async function briefChunk(kind: ShikiKind, ids: number[], signal: AbortSignal): Promise<Map<number, ShikiBrief>> {
  try {
    return await retry(() => shikimoriBatch(kind, ids, signal), signal);
  } catch (e) {
    if (!isClientError(e)) throw e;
    if (ids.length <= 1) return new Map();
    const mid = Math.ceil(ids.length / 2);
    await sleep(BATCH_PAUSE, signal);
    const a = await briefChunk(kind, ids.slice(0, mid), signal);
    await sleep(BATCH_PAUSE, signal);
    const b = await briefChunk(kind, ids.slice(mid), signal);
    return new Map([...a, ...b]);
  }
}

function applyBrief(cur: MediaItem, b: ShikiBrief | undefined): MediaItem {
  const external = { source: 'shikimori' as const, ...cur.external, briefed: true, kind: b?.kind ?? cur.external?.kind ?? 'unknown' };
  if (!b) return { ...cur, external }; // в базе не нашёлся: оставляем как есть и больше не спрашиваем
  let current = cur.progress.current;
  if (b.total != null) current = cur.status === 'completed' ? b.total : Math.min(current, b.total);
  return {
    ...cur,
    title: b.title,
    originalTitle: b.originalTitle,
    year: b.year ?? cur.year,
    posterUrl: stalePoster(cur.posterUrl) ? b.posterUrl ?? cur.posterUrl : cur.posterUrl,
    url: b.url ?? cur.url,
    release: b.release ?? cur.release,
    progress: { ...cur.progress, current, total: b.total },
    external,
  };
}

/**
 * Дозаполняет тайтлы, импортированные из списка Shikimori: русские названия, постеры, год, число серий или глав.
 * При withGenres ещё жанры (приводятся к каноничному списку, остальное уходит в теги) и описание.
 * Работает порциями, сохраняя прогресс, поэтому можно остановить и продолжить позже.
 */
export async function enrichShikimori(o: Options): Promise<EnrichState> {
  const { getItems, transform, onProgress, signal, withGenres, withSeasons } = o;
  let updated = 0;
  let missing = 0;
  let grouped = 0;
  try {
    // Фаза 1: названия, постеры, количество. Одним запросом сразу до 50 тайтлов.
    const todo = getItems().filter(needsBrief);
    let done = 0;
    onProgress({ state: 'running', phase: 'brief', done, total: todo.length });
    for (const kind of ['animes', 'mangas', 'ranobe'] as ShikiKind[]) {
      const group = todo.filter((i) => shikiKindOf(i.category) === kind);
      for (let s = 0; s < group.length; s += 50) {
        const chunk = group.slice(s, s + 50);
        const ids = chunk.map((i) => Number(i.external?.id)).filter((n) => Number.isInteger(n) && n > 0);
        const map = ids.length ? await briefChunk(kind, ids, signal) : new Map<number, ShikiBrief>();
        const byId = new Map(chunk.map((it) => [it.id, map.get(Number(it.external?.id))]));
        transform((all) => all.map((cur) => (byId.has(cur.id) ? applyBrief(cur, byId.get(cur.id)) : cur)));
        chunk.forEach((it) => (map.has(Number(it.external?.id)) ? updated++ : missing++));
        done += chunk.length;
        onProgress({ state: 'running', phase: 'brief', done, total: todo.length });
        await sleep(BATCH_PAUSE, signal);
      }
    }

    // Фаза 2: сезоны. Связанные тв-сериалы объединяются в одну карточку, недостающие сезоны добавляются «В планах».
    if (withSeasons) {
      const cands = getItems().filter(needsSeasons);
      const cache = new Map<number, Franchise>();
      const consumed = new Set<string>();
      let n = 0;
      let failures = 0;
      onProgress({ state: 'running', phase: 'seasons', done: n, total: cands.length });
      for (const it of cands) {
        n++;
        const sid = Number(it.external?.id);
        const live = getItems().find((x) => x.id === it.id);
        if (!live || consumed.has(it.id) || !needsSeasons(live)) {
          onProgress({ state: 'running', phase: 'seasons', done: n, total: cands.length });
          continue;
        }
        try {
          let fr = cache.get(sid);
          if (!fr) {
            fr = await retry(() => shikimoriFranchise(sid, signal), signal);
            await sleep(DETAIL_PAUSE, signal);
          }
          const chain = seasonChain(fr, sid);
          chain.forEach((id) => cache.set(id, fr!));
          cache.set(sid, fr);
          if (chain.length < 2) {
            transform((all) => all.map((c) => (c.id === it.id ? { ...c, external: { source: 'shikimori' as const, ...c.external, franchised: true } } : c)));
          } else {
            const now = getItems();
            const members = chain
              .map((id) => now.find((x) => isShikimoriItem(x) && x.category === 'anime' && Number(x.external?.id) === id && !hasSeasons(x)))
              .filter((x): x is MediaItem => !!x);
            const absent = chain.filter((id) => !members.some((m) => Number(m.external?.id) === id));
            const briefs = absent.length ? await retry(() => shikimoriBatch('animes', absent, signal), signal) : new Map<number, ShikiBrief>();
            if (absent.length) await sleep(BATCH_PAUSE, signal);
            const nodes = new Map(fr.nodes.map((x) => [x.id, x]));
            const seasons: Season[] = chain.map((id) => {
              const m = members.find((x) => Number(x.external?.id) === id);
              if (m) return itemToSeason(m);
              const b = briefs.get(id);
              const node = nodes.get(id);
              return {
                id: `shikimori-anime-${id}`,
                title: b?.title ?? node?.name ?? `Сезон`,
                status: 'planned',
                progress: { current: 0, total: b?.total ?? null },
                score: null,
                year: b?.year ?? node?.year ?? null,
                release: b?.release,
                startedAt: null,
                finishedAt: null,
                url: b?.url,
                external: { source: 'shikimori', id: String(id), briefed: true, kind: b?.kind ?? node?.kind },
              };
            });
            if (members.length) {
              const group = buildGroup(`shikimori-group-${chain[0]}`, seasons, members);
              const ids = new Set(members.map((m) => m.id));
              transform((all) => {
                const at = all.findIndex((x) => ids.has(x.id));
                const rest = all.filter((x) => !ids.has(x.id));
                rest.splice(Math.max(0, at), 0, group);
                return rest;
              });
              members.forEach((m) => consumed.add(m.id));
              grouped++;
            }
          }
          failures = 0;
        } catch (e) {
          if (isAbort(e)) throw e;
          if (isClientError(e)) {
            // Shikimori не отдаёт франшизу этого тайтла: больше не спрашиваем
            transform((all) => all.map((c) => (c.id === it.id ? { ...c, external: { source: 'shikimori' as const, ...c.external, franchised: true } } : c)));
          } else if (++failures >= 5) throw e;
        }
        onProgress({ state: 'running', phase: 'seasons', done: n, total: cands.length });
      }
    }

    // Фаза 3: жанры и описания, по одному запросу на тайтл
    if (withGenres) {
      const list = getItems().filter((i) => isShikimoriItem(i) && !i.external?.detailed);
      let d = 0;
      let failures = 0;
      onProgress({ state: 'running', phase: 'detail', done: d, total: list.length });
      for (const it of list) {
        try {
          const det = await retry(() => shikimoriDetail(shikiKindOf(it.category), Number(it.external?.id), signal), signal);
          const tx = normalizeTaxonomy(det.genres);
          transform((all) => all.map((cur) => (cur.id !== it.id ? cur : {
            ...cur,
            genres: tx.genres.length ? tx.genres : cur.genres,
            tags: mergeTags(cur.tags, tx.tags),
            description: cur.description ?? det.description,
            external: { source: 'shikimori' as const, ...cur.external, detailed: true },
          })));
          failures = 0;
        } catch (e) {
          if (isAbort(e)) throw e;
          // Тайтла нет или запрос отклонён: помечаем и идём дальше. Серия сетевых сбоев подряд значит, что Shikimori недоступен.
          if (isClientError(e)) {
            transform((all) => all.map((cur) => (cur.id === it.id ? { ...cur, external: { source: 'shikimori' as const, ...cur.external, detailed: true } } : cur)));
          } else if (++failures >= 5) throw e;
        }
        d++;
        onProgress({ state: 'running', phase: 'detail', done: d, total: list.length });
        await sleep(DETAIL_PAUSE, signal);
      }
    }
  } catch (e) {
    if (isAbort(e)) return { state: 'done', updated, missing, grouped, stopped: true };
    return { state: 'error', message: e instanceof Error ? e.message : 'Не удалось дополнить данные.' };
  }
  return { state: 'done', updated, missing, grouped, stopped: false };
}
