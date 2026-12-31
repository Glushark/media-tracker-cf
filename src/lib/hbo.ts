import { useSyncExternalStore } from 'react';
import type { MediaItem } from '@/types/media';

/*
 * Что из списка есть на HBO Max. Раз в сутки берём открытый каталог (worker/hbo.ts) и сверяем оригинальные названия.
 * Названия совпадают и у разных фильмов, поэтому ссылку даём, только когда сошёлся ещё и год.
 * В карточки ничего не пишем: исчезнет фильм с HBO — исчезнет и ссылка.
 */
type Kind = 'movie' | 'show';
interface State { at: number; on: boolean; movie: Record<string, string[]>; show: Record<string, string[]>; years: Record<string, number>; failed?: boolean }

const KEY = 'mediatracker.hbo';
const DAY = 24 * 3600 * 1000;

/** Сверено вручную 31.12.2026. Нужно, пока каталог не загрузился или HBO не отвечает. */
const KNOWN: [Kind, string, string, number][] = [
  ['show', 'Harry Potter and the Philosopher\'s Stone', '9d3f89d6-da94-4780-88d1-d12a36887992', 2026],
  ['show', 'House of the Dragon', 'c68e69d7-9317-428a-a615-cdf8fe5a2e06', 2022],
  ['show', 'The Last of Us', '93ba22b1-833e-47ba-ae94-8ee7b9eefa9a', 2023],
];
/** Сериал о Поттере у нас и в TMDB называется просто «Harry Potter», а на HBO — по первой книге. */
const OTHER_NAMES: Record<string, string> = { 'show:harry potter': 'harry potter and the philosophers stone' };

export const plainName = (s: string) =>
  s.toLowerCase().replace(/&/g, ' and ').replace(/['’`]/g, '').normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function start(): State {
  const s: State = { at: 0, on: true, movie: {}, show: {}, years: {} };
  for (const [kind, name, id, year] of KNOWN) { s[kind][plainName(name)] = [id]; s.years[id] = year; }
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<State>;
    return { ...s, ...kept, years: { ...s.years, ...kept.years }, failed: false };
  } catch { return s; }
}

let state = start();
const listeners = new Set<() => void>();
function put(next: Partial<State>) {
  state = { ...state, ...next };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* не критично: сверим ещё раз */ }
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** Перерисоваться, когда нашлось новое. */
export const useHbo = () => useSyncExternalStore(subscribe, () => state);
export const turnHbo = (on: boolean) => put({ on });

const kindOf = (i: MediaItem): Kind | null => (i.category === 'movie' ? 'movie' : i.category === 'series' || i.category === 'drama' ? 'show' : null);

function candidates(i: MediaItem): string[] {
  const kind = kindOf(i);
  if (!kind) return [];
  const names = [i.originalTitle, i.title].filter((n): n is string => !!n).map(plainName).filter(Boolean);
  return [...new Set(names.flatMap((n) => [n, OTHER_NAMES[`${kind}:${n}`]]).flatMap((n) => (n && Object.hasOwn(state[kind], n) ? state[kind][n] : [])))];
}

/** Страница на HBO или null. */
export function hboUrl(i: MediaItem): string | null {
  const year = i.year ?? i.seasons?.[0]?.year;
  if (!state.on || !year) return null;
  // Премьеры в разных странах расходятся на год
  const id = candidates(i).find((x) => state.years[x] && Math.abs(state.years[x] - year) <= 1);
  return id ? `https://www.hbomax.com/${kindOf(i)}/${id}` : null;
}

async function ask<T>(path: string): Promise<T> {
  const res = await fetch(path);
  // Без Worker (npm run dev) вместо ответа приходит страница сайта
  if (!res.ok || !res.headers.get('content-type')?.includes('json')) throw new Error(`HBO: ${res.status}`);
  return (await res.json()) as T;
}

let busy = false;
/** Обновить каталог, если ему больше суток, и узнать годы у новых совпадений. */
export async function checkHbo(items: MediaItem[]): Promise<void> {
  if (busy || !state.on || !items.length) return;
  busy = true;
  try {
    if (Date.now() - state.at > DAY) {
      const [movie, show] = await Promise.all((['movie', 'show'] as const).map(async (kind) => {
        const out: Record<string, string[]> = {};
        for (const [id, name] of await ask<[string, string][]>(`/hbo/list?kind=${kind}`)) (out[plainName(name)] ??= []).push(id);
        return out;
      }));
      put({ at: Date.now(), movie, show, failed: false });
    }
    for (const item of items) {
      for (const id of candidates(item)) {
        if (state.years[id] !== undefined) continue;
        const { year } = await ask<{ year: number | null }>(`/hbo/year?kind=${kindOf(item)}&id=${id}`);
        put({ years: { ...state.years, [id]: year ?? 0 } });
      }
    }
  } catch {
    put({ failed: true }); // остаётся то, что нашли раньше
  } finally {
    busy = false;
  }
}
