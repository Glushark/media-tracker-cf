const SHIKI = 'https://shikimori.one';

/** Постеры Shikimori хранятся полным адресом, а не путём через прокси сайта: так они не зависят от адреса, на котором открыто приложение. */
export function normalizePoster(url?: string): string | undefined {
  if (!url) return url;
  return url.startsWith('/shiki/') ? SHIKI + url.slice('/shiki'.length) : url;
}

/** Запасной адрес через прокси своего сайта (если shikimori.one напрямую недоступен). */
export function proxyPoster(url?: string): string | undefined {
  return url && url.startsWith(SHIKI + '/') ? '/shiki' + url.slice(SHIKI.length) : undefined;
}

export const shikiImage = (path: string) => (/^https?:/.test(path) ? path : SHIKI + path);
