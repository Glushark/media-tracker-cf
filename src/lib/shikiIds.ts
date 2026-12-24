import type { MediaItem } from '@/types/media';

/** Номера аниме в Shikimori, включая сезоны карточки. У старого импорта номер есть только в id. */
export function shikiIds(i: MediaItem): number[] {
  const one = (x: { id: string; external?: MediaItem['external'] }) =>
    x.external?.source === 'shikimori' && x.external.id ? Number(x.external.id) : Number(/^shikimori-anime-(\d+)$/.exec(x.id)?.[1] ?? 0);
  return i.category === 'anime' ? [i, ...(i.seasons ?? [])].map(one).filter((n) => n > 0) : [];
}
