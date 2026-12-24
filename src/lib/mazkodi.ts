export const MAZKODI = 'https://mazkodi.com';

/** Страница аниме по номеру Shikimori, а если есть что смотреть дальше — сразу следующая серия. */
export function mazkodiUrl(shikiId: number, current: number, total: number | null): string {
  const page = `${MAZKODI}/anime/shikimori/${shikiId}`;
  return total != null && current >= total ? page : `${page}/episode/${current + 1}`;
}

/** Ссылка из каталога, а не та, что вписали сами: её можно заменить на место, где смотрят. */
export const isCatalogUrl = (url?: string) => !url || /^https?:\/\/(?:[\w-]+\.)*(?:shikimori\.\w+|myanimelist\.net|anilist\.co|mazkodi\.com)\//.test(url);
