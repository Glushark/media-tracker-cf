import type { MediaItem } from '@/types/media';
import type { TitleRepository } from './repository';
import { MOCK_ITEMS } from './mock';
import { normalizeItem } from '@/lib/taxonomy';

const KEY = 'mediatracker.v2';

function read(): MediaItem[] | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as MediaItem[]) : null;
  } catch {
    return null;
  }
}

function write(items: MediaItem[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    /* хранилище переполнено или недоступно */
  }
}

/*
 * Раньше каждое «+1 серия» читало и снова писало весь JSON (1000+ записей, мегабайты) прямо в обработчике клика.
 * Теперь база лежит в памяти, а запись в localStorage откладывается и склеивается: одна запись на серию кликов.
 */
let cache: MediaItem[] | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function load(): MediaItem[] {
  if (!cache) cache = read() ?? [];
  return cache;
}
function flush(): void {
  if (timer) clearTimeout(timer);
  timer = undefined;
  if (cache) write(cache);
}
function schedule(): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(flush, 400);
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
}

export const localRepository: TitleRepository = {
  async list() {
    const stored = read();
    // Миграция: жанры приводятся к каноничному списку, лишнее переезжает в теги (повторный запуск ничего не меняет)
    if (stored) {
      const migrated = stored.map(normalizeItem);
      cache = migrated;
      if (migrated.some((m, i) => m !== stored[i])) flush();
      return migrated;
    }
    const seed = MOCK_ITEMS.map(normalizeItem);
    cache = seed;
    flush(); // первый запуск: показываем демо-данные
    return seed;
  },
  async upsert(item) {
    const items = load();
    const idx = items.findIndex((i) => i.id === item.id);
    cache = idx >= 0 ? items.map((i, k) => (k === idx ? item : i)) : [item, ...items];
    schedule();
  },
  async remove(id) {
    cache = load().filter((i) => i.id !== id);
    flush();
  },
  async removeMany(ids) {
    const drop = new Set(ids);
    cache = load().filter((i) => !drop.has(i.id));
    flush();
  },
  async replaceAll(items) {
    cache = items;
    schedule();
  },
};
