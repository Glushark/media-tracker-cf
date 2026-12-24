import type { Category, MediaItem, Release, Season, Status } from '@/types/media';
import { CATEGORIES, STATUSES } from './constants';
import { newId } from './progress';
import { recalc } from './seasons';
import { normalizeItem } from './taxonomy';

export const EXPORT_SCHEMA = 'mediatracker.export';

export interface ExportFile {
  schema: typeof EXPORT_SCHEMA;
  version: 1;
  exportedAt: string;
  categories: Category[];
  count: number;
  items: MediaItem[];
}

/** Экспорт всей библиотеки или только выбранных категорий. */
export function buildExport(items: MediaItem[], categories: Category[]): string {
  const picked = items.filter((i) => categories.includes(i.category));
  const file: ExportFile = {
    schema: EXPORT_SCHEMA,
    version: 1,
    exportedAt: new Date().toISOString(),
    categories,
    count: picked.length,
    items: picked,
  };
  return JSON.stringify(file, null, 2);
}

export function downloadText(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null;
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const numOrNull = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/**
 * Разбирает JSON и приводит записи к MediaItem.
 * Понимает и вложенный progress { current, total }, и плоские current/total
 * (так экспортирует веб-прототип).
 */
const releaseOf = (v: unknown): Release | undefined => (v === 'released' || v === 'ongoing' || v === 'announced' ? v : undefined);

function parseSeasons(v: unknown): Season[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: Season[] = [];
  for (const raw of v) {
    if (!isObj(raw) || !str(raw.title).trim()) continue;
    const p = isObj(raw.progress) ? raw.progress : {};
    const sc = numOrNull(raw.score);
    const url = str(raw.url).trim();
    const ext = isObj(raw.external) && str(raw.external.source) ? (raw.external as unknown as Season['external']) : undefined;
    out.push({
      id: str(raw.id) || newId(),
      title: str(raw.title).trim(),
      status: (str(raw.status) in STATUSES ? str(raw.status) : 'planned') as Status,
      progress: {
        current: Math.max(0, numOrNull(p.current) ?? 0),
        total: numOrNull(p.total) == null ? null : Math.max(0, numOrNull(p.total) as number),
      },
      score: sc == null ? null : Math.min(10, Math.max(0.5, Math.round(sc * 2) / 2)),
      year: numOrNull(raw.year),
      release: releaseOf(raw.release),
      startedAt: str(raw.startedAt) || null,
      finishedAt: str(raw.finishedAt) || null,
      url: /^https?:\/\//i.test(url) ? url : undefined,
      external: ext,
    });
  }
  return out.length ? out : undefined;
}

function parseLog(v: unknown): MediaItem['log'] {
  const rows = isObj(v) ? Object.entries(v).filter(([k, n]) => /^\d{4}-\d{2}$/.test(k) && (numOrNull(n) ?? 0) > 0) : [];
  return rows.length ? Object.fromEntries(rows.map(([k, n]) => [k, Number(n)])) : undefined;
}

export type ImportSource = 'native' | 'shikimori';

export function parseImport(text: string): { items: MediaItem[]; skipped: number; source: ImportSource } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Это не похоже на JSON. Проверьте, что текст скопирован целиком.');
  }
  const list = Array.isArray(data) ? data : isObj(data) && Array.isArray(data.items) ? data.items : null;
  if (!list) throw new Error('В данных нет списка тайтлов (поле items).');

  const items: MediaItem[] = [];
  let skipped = 0;
  let source: ImportSource = 'native';
  for (const [idx, r] of (list as unknown[]).entries()) {
    if (isShikimoriRecord(r)) {
      const it = fromShikimori(r, idx);
      if (it) { items.push(it); source = 'shikimori'; } else skipped++;
      continue;
    }
    if (!isObj(r) || !str(r.title).trim() || !(str(r.category) in CATEGORIES)) {
      skipped++;
      continue;
    }
    const p = isObj(r.progress) ? r.progress : r;
    const score = numOrNull(r.score);
    const updatedAt = numOrNull(r.updatedAt) ?? Date.now();
    const url = str(r.url).trim();
    const buyUrl = str(r.buyUrl).trim();
    const seasons = parseSeasons(r.seasons);
    const built = normalizeItem({
      id: str(r.id) || newId(),
      title: str(r.title).trim(),
      originalTitle: str(r.originalTitle) || undefined,
      category: str(r.category) as Category,
      status: (str(r.status) in STATUSES ? str(r.status) : 'planned') as Status,
      year: numOrNull(r.year),
      release: releaseOf(r.release),
      favorite: r.favorite === true ? true : undefined,
      posterUrl: str(r.posterUrl) || undefined,
      description: str(r.description) || undefined,
      genres: Array.isArray(r.genres) ? r.genres.map(String) : [],
      tags: Array.isArray(r.tags) ? r.tags.map(String) : [],
      url: /^https?:\/\//i.test(url) ? url : undefined,
      buyUrl: /^https?:\/\//i.test(buyUrl) ? buyUrl : undefined,
      seasons,
      universe: str(r.universe).trim() || undefined,
      universeOrder: numOrNull(r.universeOrder) ?? undefined,
      universeOff: r.universeOff === true ? true : undefined,
      universeSide: typeof r.universeSide === 'boolean' ? r.universeSide : undefined,
      newsSkip: Array.isArray(r.newsSkip) ? r.newsSkip.map(String) : undefined,
      progress: {
        current: Math.max(0, numOrNull(p.current) ?? 0),
        total: numOrNull(p.total) == null ? null : Math.max(0, numOrNull(p.total) as number),
        season: numOrNull(p.season) ?? undefined,
        volume: numOrNull(p.volume) ?? undefined,
      },
      score: score == null ? null : Math.min(10, Math.max(0.5, Math.round(score * 2) / 2)),
      notes: str(r.notes),
      log: parseLog(r.log),
      watchedAfter: numOrNull(r.watchedAfter) ?? undefined,
      mazkodiId: numOrNull(r.mazkodiId) ?? undefined,
      startedAt: str(r.startedAt) || null,
      finishedAt: str(r.finishedAt) || null,
      createdAt: numOrNull(r.createdAt) ?? updatedAt,
      updatedAt,
    });
    items.push(seasons ? recalc(built) : built);
  }
  return { items, skipped, source };
}

export type ImportMode = 'merge' | 'upsert' | 'replace';

const SHIKI_TYPES: Record<string, { category: Category; path: string }> = {
  anime: { category: 'anime', path: 'animes' },
  manga: { category: 'manga', path: 'mangas' },
  ranobe: { category: 'book', path: 'ranobe' },
};
const SHIKI_STATUS: Record<string, Status> = {
  planned: 'planned', watching: 'in_progress', rewatching: 'in_progress', completed: 'completed', on_hold: 'on_hold', dropped: 'dropped',
};

const isShikimoriRecord = (r: unknown): r is Raw => isObj(r) && 'target_id' in r && 'target_type' in r;

/**
 * Запись из экспорта списка Shikimori (поля target_id, target_type, status, score, episodes).
 * Названия, постеры и количество серий в экспорте скудные, их дозаполняет enrichShikimori.
 */
function fromShikimori(r: Raw, idx: number): MediaItem | null {
  const type = str(r.target_type).toLowerCase();
  const info = SHIKI_TYPES[type];
  const tid = numOrNull(r.target_id);
  const title = (str(r.target_title_ru) || str(r.target_title)).trim();
  if (!info || tid == null || !title) return null;

  // у манги прочитанное лежит в chapters, а episodes может быть 0; 9999 в таких экспортах значит «неизвестно»
  const raw = [numOrNull(r.episodes), numOrNull(r.chapters)].find((v) => v != null && v > 0 && v < 9999);
  const progress = raw ?? 0;
  const score = numOrNull(r.score);
  const rewatches = numOrNull(r.rewatches) ?? 0;
  const notes = [str(r.text).trim(), rewatches > 0 ? `Пересмотров: ${rewatches}` : ''].filter(Boolean).join('\n');
  const now = Date.now() - idx; // порядок из файла сохраняется
  const created = Date.parse(str(r.created_at));
  const updated = Date.parse(str(r.updated_at));
  const createdAt = Number.isFinite(created) ? created : now;
  const updatedAt = Number.isFinite(updated) ? updated : now; // настоящая дата изменения, а не момент импорта
  return {
    id: `shikimori-${type}-${tid}`,
    title,
    originalTitle: str(r.target_title_ru) && str(r.target_title) ? str(r.target_title) : undefined,
    category: info.category,
    status: SHIKI_STATUS[str(r.status)] ?? 'planned',
    year: null,
    genres: [],
    favorite: r.is_fav === true ? true : undefined,
    tags: type === 'ranobe' ? ['Ранобэ'] : [],
    url: `https://shikimori.one/${info.path}/${tid}`,
    progress: { current: progress, total: null },
    score: score && score > 0 ? Math.min(10, score) : null,
    notes,
    startedAt: null,
    finishedAt: null,
    createdAt,
    updatedAt,
    external: { source: 'shikimori', id: String(tid) },
  };
}

export interface MergeResult {
  items: MediaItem[];
  added: number;
  updated: number;
  removed: number;
}

/**
 * merge   — новые добавляются, существующие (по id) заменяются, если версия в файле новее;
 * upsert  — новые добавляются, существующие (по id) всегда заменяются версией из файла, остальные не трогаются;
 * replace — все тайтлы выбранных категорий заменяются данными из файла.
 */
export function mergeImport(
  existing: MediaItem[],
  incoming: MediaItem[],
  mode: ImportMode,
  categories: Category[],
  /** Для списков из других сервисов: существующие тайтлы не перезаписываются, только добавляются новые */
  addOnly = false,
): MergeResult {
  const inc = incoming.filter((i) => categories.includes(i.category));
  if (mode === 'replace') {
    const keep = existing.filter((i) => !categories.includes(i.category));
    return { items: [...inc, ...keep], added: inc.length, updated: 0, removed: existing.length - keep.length };
  }
  const map = new Map(existing.map((i) => [i.id, i]));
  // Тайтлы, уже объединённые в сезоны, не создаём заново отдельными карточками
  const inSeasons = new Set(existing.flatMap((i) => (i.seasons ?? []).map((x) => x.id)));
  let added = 0;
  let updated = 0;
  for (const i of inc) {
    if (addOnly && inSeasons.has(i.id)) continue;
    const cur = map.get(i.id);
    if (!cur) {
      map.set(i.id, i);
      added++;
    } else if (mode === 'upsert' || (!addOnly && i.updatedAt > cur.updatedAt)) {
      map.set(i.id, i);
      updated++;
    }
  }
  return { items: [...map.values()], added, updated, removed: 0 };
}
