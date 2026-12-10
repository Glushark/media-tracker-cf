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

export const localRepository: TitleRepository = {
  async list() {
    const stored = read();
    // Миграция: жанры приводятся к каноничному списку, лишнее переезжает в теги (повторный запуск ничего не меняет)
    if (stored) {
      const migrated = stored.map(normalizeItem);
      if (migrated.some((m, i) => m !== stored[i])) write(migrated);
      return migrated;
    }
    const seed = MOCK_ITEMS.map(normalizeItem);
    write(seed); // первый запуск: показываем демо-данные
    return seed;
  },
  async upsert(item) {
    const items = read() ?? [];
    const idx = items.findIndex((i) => i.id === item.id);
    if (idx >= 0) items[idx] = item;
    else items.unshift(item);
    write(items);
  },
  async remove(id) {
    write((read() ?? []).filter((i) => i.id !== id));
  },
  async removeMany(ids) {
    const drop = new Set(ids);
    write((read() ?? []).filter((i) => !drop.has(i.id)));
  },
  async replaceAll(items) {
    write(items);
  },
};
