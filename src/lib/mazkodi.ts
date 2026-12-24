export const MAZKODI = 'https://mazkodi.com';

/** Страница аниме: по своему номеру MAZKODI, если он известен, иначе по номеру Shikimori. Если есть что смотреть дальше — сразу следующая серия. */
export function mazkodiUrl(ids: { own?: number; shiki?: number }, current: number, total: number | null): string {
  const page = `${MAZKODI}/anime/${ids.own ?? `shikimori/${ids.shiki}`}`;
  return total != null && current >= total ? page : `${page}/episode/${current + 1}`;
}

/** Ссылка из каталога, а не та, что вписали сами: её можно заменить на место, где смотрят. */
export const isCatalogUrl = (url?: string) => !url || /^https?:\/\/(?:[\w-]+\.)*(?:shikimori\.\w+|myanimelist\.net|anilist\.co|mazkodi\.com)\//.test(url);
