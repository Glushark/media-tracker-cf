import type { MediaItem } from '@/types/media';
import type { MetadataResult } from '@/providers/types';
import { newId } from './progress';
import { normalizeTaxonomy } from './taxonomy';

/** Карточка «В планах» из данных каталога, без формы: так добавляются новинки. */
export function itemFromResult(r: MetadataResult, category: MediaItem['category'], extra: Partial<MediaItem> = {}): MediaItem {
  const tx = normalizeTaxonomy(r.genres);
  const now = Date.now();
  return {
    // У Shikimori id такой же, как при импорте списка: повторный импорт не создаст вторую карточку
    id: r.source === 'shikimori' ? `shikimori-${category === 'book' ? 'ranobe' : category}-${r.externalId}` : newId(),
    title: r.title,
    originalTitle: r.originalTitle,
    category,
    status: 'planned',
    release: r.release,
    year: r.year,
    posterUrl: r.posterUrl,
    description: r.description,
    genres: tx.genres,
    tags: tx.tags,
    url: r.url,
    progress: { current: 0, total: r.total },
    score: null,
    notes: '',
    startedAt: null,
    finishedAt: null,
    createdAt: now,
    updatedAt: now,
    external: { source: r.source, id: r.externalId, ...(r.source === 'shikimori' ? { briefed: true, detailed: true } : { grouped: true }) },
    ...extra,
  };
}
