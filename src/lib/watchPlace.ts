/** Где открывать аниме с карточки. Своя ссылка в карточке всегда важнее. */
export type WatchPlace = 'mazkodi' | 'catalog';

const KEY = 'mediatracker.watchPlace';

export function readWatchPlace(): WatchPlace {
  try { return localStorage.getItem(KEY) === 'catalog' ? 'catalog' : 'mazkodi'; } catch { return 'mazkodi'; }
}

export function saveWatchPlace(p: WatchPlace): void {
  try { localStorage.setItem(KEY, p); } catch { /* не критично: останется MAZKODI */ }
}
