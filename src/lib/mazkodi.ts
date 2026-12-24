export const MAZKODI = 'https://mazkodi.com';

/** Ссылка на аниме MAZKODI хранится без серии: нужная подставляется по прогрессу, поэтому не устаревает. */
export function episodeUrl(url: string | undefined, current: number, total: number | null): string | undefined {
  if (!url || !/^https:\/\/mazkodi\.com\/anime\/[\w-]+$/.test(url)) return url;
  return total != null && current >= total ? url : `${url}/episode/${current + 1}`;
}
