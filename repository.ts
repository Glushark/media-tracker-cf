import type { MediaItem } from '@/types/media';

/**
 * Единственная точка доступа к хранилищу. Интерфейс асинхронный, чтобы
 * localStorage можно было заменить на Supabase или Firebase без правок UI
 * (см. README, раздел «Подключение Supabase»).
 */
export interface TitleRepository {
  list(): Promise<MediaItem[]>;
  upsert(item: MediaItem): Promise<void>;
  remove(id: string): Promise<void>;
  removeMany(ids: string[]): Promise<void>;
  /** Полная замена данных (импорт). */
  replaceAll(items: MediaItem[]): Promise<void>;
}
