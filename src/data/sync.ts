import type { MediaItem } from '@/types/media';
import type { TitleRepository } from './repository';
import { localRepository } from './local.repository';
import { normalizeItem } from '@/lib/taxonomy';

/*
 * Синхронизация с общим хранилищем на Cloudflare (worker/index.ts, /api/items).
 *
 * Как это устроено:
 * - localStorage остаётся главной копией на устройстве: без сети всё работает как раньше;
 * - каждое изменение помечается «к отправке» и уходит на сервер пачкой через пару секунд;
 * - потом устройство забирает с сервера всё, что изменилось после прошлого раза (по номеру rev);
 * - если один тайтл правили в двух местах, побеждает правка с более свежим updatedAt.
 *
 * Ключ доступа хранится только на этом устройстве (localStorage), в коде его нет.
 */

const STATE_KEY = 'mediatracker.sync';
const PUSH_DELAY = 1500;
const PULL_EVERY = 60_000;
const BATCH = 250;

interface SyncState {
  key: string | null;
  /** Номер последнего изменения на сервере, которое это устройство уже видело */
  rev: number;
  /** id тайтлов, изменённых здесь и ещё не отправленных */
  dirty: string[];
  /** Удалённые здесь и ещё не отправленные */
  deleted: { id: string; at: number }[];
  lastSync: number | null;
  lastError: string | null;
}

export type SyncStatus = Pick<SyncState, 'lastSync' | 'lastError'> & { connected: boolean; busy: boolean; pending: number };

function loadState(): SyncState {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (raw) return { key: null, rev: 0, dirty: [], deleted: [], lastSync: null, lastError: null, ...JSON.parse(raw) };
  } catch {
    /* повреждённое состояние: начинаем с чистого */
  }
  return { key: null, rev: 0, dirty: [], deleted: [], lastSync: null, lastError: null };
}

let state = loadState();
let items: MediaItem[] = [];
let busy = false;
let pushTimer: ReturnType<typeof setTimeout> | undefined;
const itemListeners = new Set<(items: MediaItem[]) => void>();
const statusListeners = new Set<(s: SyncStatus) => void>();

function saveState() {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    /* место кончилось — синхронизация всё равно продолжит работать в памяти */
  }
  const s = status();
  statusListeners.forEach((fn) => fn(s));
}

export function status(): SyncStatus {
  return { connected: !!state.key, busy, pending: state.dirty.length + state.deleted.length, lastSync: state.lastSync, lastError: state.lastError };
}

export function onStatus(fn: (s: SyncStatus) => void): () => void {
  statusListeners.add(fn);
  return () => statusListeners.delete(fn);
}

async function api<T>(path: string, init?: RequestInit, key = state.key): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key ?? ''}`, ...(init?.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body.error ?? `Сервер ответил ${res.status}`);
  return body;
}

function markDirty(ids: string[]) {
  if (!state.key || !ids.length) return;
  const set = new Set(state.dirty);
  ids.forEach((id) => set.add(id));
  state.dirty = [...set];
  state.deleted = state.deleted.filter((d) => !set.has(d.id));
  saveState();
  schedulePush();
}

function markDeleted(ids: string[]) {
  if (!state.key || !ids.length) return;
  const drop = new Set(ids);
  state.dirty = state.dirty.filter((id) => !drop.has(id));
  const at = Date.now();
  state.deleted = [...state.deleted.filter((d) => !drop.has(d.id)), ...ids.map((id) => ({ id, at }))];
  saveState();
  schedulePush();
}

function schedulePush() {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void syncNow(), PUSH_DELAY);
}

/** Отправить своё, забрать чужое. Можно звать сколько угодно раз: параллельно не запустится. */
export async function syncNow(): Promise<void> {
  if (!state.key || busy || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
  busy = true;
  saveState();
  try {
    let changedByServer = false;
    // 1. Отправка: сначала снимок «что отправляем», чтобы правки во время запроса не потерялись.
    while (state.dirty.length || state.deleted.length) {
      const ids = state.dirty.slice(0, BATCH);
      const dels = state.deleted.slice(0, Math.max(0, BATCH - ids.length));
      const byId = new Map(items.map((i) => [i.id, i]));
      const payload = ids.map((id) => byId.get(id)).filter((i): i is MediaItem => !!i);
      const res = await api<{ newer: MediaItem[]; deleted: string[] }>('/api/items', { method: 'POST', body: JSON.stringify({ items: payload, deleted: dels }) });
      const sentIds = new Set(ids);
      const sentDel = new Set(dels.map((d) => d.id));
      state.dirty = state.dirty.filter((id) => !sentIds.has(id));
      state.deleted = state.deleted.filter((d) => !sentDel.has(d.id));
      // Сервер отказал, потому что у него версия свежее: берём серверную.
      if (res.newer?.length || res.deleted?.length) {
        const map = new Map(items.map((i) => [i.id, i]));
        res.newer?.forEach((raw) => map.set(raw.id, normalizeItem(raw)));
        res.deleted?.forEach((id) => map.delete(id));
        items = [...map.values()].sort((a, b) => b.updatedAt - a.updatedAt);
        changedByServer = true;
      }
      saveState();
    }

    // 2. Приём: всё, что изменилось на сервере после нашего rev (включая то, что мы только что отправили — это безвредно).
    let changed = changedByServer;
    for (;;) {
      const page = await api<{ items: MediaItem[]; deleted: string[]; rev: number; more: boolean }>(`/api/items?since=${state.rev}`);
      if (page.items.length || page.deleted.length) {
        const pending = new Set(state.dirty);
        const byId = new Map(items.map((i) => [i.id, i]));
        for (const raw of page.items) {
          const remote = normalizeItem(raw);
          const local = byId.get(remote.id);
          // Локальная правка, которая ещё не ушла и свежее серверной, остаётся.
          if (local && pending.has(local.id) && local.updatedAt > remote.updatedAt) continue;
          if (local && JSON.stringify(local) === JSON.stringify(remote)) continue;
          byId.set(remote.id, remote);
          changed = true;
        }
        for (const id of page.deleted) {
          if (pending.has(id)) continue;
          if (byId.delete(id)) changed = true;
        }
        if (changed) items = [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt);
      }
      state.rev = page.rev;
      if (!page.more) break;
    }
    if (changed) {
      await localRepository.replaceAll(items);
      itemListeners.forEach((fn) => fn(items));
    }
    state.lastSync = Date.now();
    state.lastError = null;
  } catch (error) {
    state.lastError = error instanceof Error ? error.message : String(error);
  } finally {
    busy = false;
    saveState();
  }
}

/**
 * Подключить устройство к хранилищу.
 * - На сервере пусто → загружаем туда этот список (так делается один раз, с «главного» устройства).
 * - На сервере уже есть список → это устройство его забирает, свой локальный заменяет.
 */
export async function connect(key: string): Promise<{ mode: 'uploaded' | 'downloaded'; count: number }> {
  const stats = await api<{ items: number }>('/api/stats', undefined, key);
  state = { key, rev: 0, dirty: [], deleted: [], lastSync: null, lastError: null };
  if (stats.items === 0) {
    state.dirty = items.map((i) => i.id);
    saveState();
    await syncNow();
    if (state.lastError) {
      const message = state.lastError;
      disconnect();
      throw new Error(message);
    }
    return { mode: 'uploaded', count: items.length };
  }
  const backup = items;
  items = [];
  saveState();
  await syncNow();
  if (state.lastError) {
    items = backup; // не получилось — свой список на месте, ничего не потеряно
    const message = state.lastError;
    disconnect();
    throw new Error(message);
  }
  return { mode: 'downloaded', count: items.length };
}

/** Автоотметка с MAZKODI (worker/mazkodi.ts). */
export interface MazkodiStatus { configured: boolean; at: number; error: string | null; last: string | null; unknown: string[] }

/** Как прошла последняя проверка; run — проверить сейчас и сразу забрать отмеченное. */
export async function mazkodi(run = false): Promise<MazkodiStatus | null> {
  if (!state.key) return null;
  const res = await api<MazkodiStatus>('/api/mazkodi', run ? { method: 'POST' } : undefined);
  if (run) await syncNow();
  return res;
}

/** Отключить устройство: локальный список остаётся, просто перестаёт синхронизироваться. */
export function disconnect() {
  state = { key: null, rev: 0, dirty: [], deleted: [], lastSync: null, lastError: null };
  saveState();
}

/** Репозиторий для useTitles: всё как у localRepository, плюс отправка изменений на сервер. */
export const syncRepository: TitleRepository & { subscribe(fn: (items: MediaItem[]) => void): () => void } = {
  async list() {
    items = await localRepository.list();
    if (state.key) setTimeout(() => void syncNow(), 0);
    return items;
  },
  async upsert(item) {
    const exists = items.some((i) => i.id === item.id);
    items = exists ? items.map((i) => (i.id === item.id ? item : i)) : [item, ...items];
    await localRepository.upsert(item);
    markDirty([item.id]);
  },
  async remove(id) {
    items = items.filter((i) => i.id !== id);
    await localRepository.remove(id);
    markDeleted([id]);
  },
  async removeMany(ids) {
    const drop = new Set(ids);
    items = items.filter((i) => !drop.has(i.id));
    await localRepository.removeMany(ids);
    markDeleted(ids);
  },
  async replaceAll(next) {
    // Импорт или фоновое дозаполнение: отправляем только реально изменившиеся тайтлы.
    const before = new Map(items.map((i) => [i.id, i]));
    const nextIds = new Set(next.map((i) => i.id));
    const changed = next.filter((i) => before.get(i.id) !== i).map((i) => i.id);
    const removed = items.filter((i) => !nextIds.has(i.id)).map((i) => i.id);
    items = next;
    await localRepository.replaceAll(next);
    markDirty(changed);
    markDeleted(removed);
  },
  subscribe(fn) {
    itemListeners.add(fn);
    return () => itemListeners.delete(fn);
  },
};

if (typeof window !== 'undefined') {
  // Вернулся в приложение или появилась сеть — сразу сверяемся. И раз в минуту, пока вкладка открыта.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow();
  });
  window.addEventListener('online', () => void syncNow());
  setInterval(() => {
    if (document.visibilityState === 'visible') void syncNow();
  }, PULL_EVERY);
}
