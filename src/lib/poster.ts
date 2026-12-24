const SHIKI = 'https://shikimori.one';

/** Постеры Shikimori хранятся полным адресом, а не путём через прокси сайта: так они не зависят от адреса, на котором открыто приложение. */
export function normalizePoster(url?: string): string | undefined {
  if (!url) return url;
  return url.startsWith('/shiki/') ? SHIKI + url.slice('/shiki'.length) : url;
}

/** Заглушка «404» вместо постера: Shikimori отдаёт её как обычную картинку, поэтому узнаём по адресу. */
const isPlaceholder = (url: string) => /\/missing_\w+\./.test(url);

/** Адрес, который стоит показывать: без заглушки. */
export const realPoster = (url?: string): string | undefined => (url && !isPlaceholder(url) ? url : undefined);

/** Постера нет или он из старого хранилища Shikimori (/system): там бывают заглушки и чужие обложки. */
export const stalePoster = (url?: string): boolean => !realPoster(url) || /\/\/shikimori\.\w+\/system\//.test(url as string);

/** Запасной адрес через прокси своего сайта (если Shikimori напрямую недоступен). */
export function proxyPoster(url?: string): string | undefined {
  const path = /^https:\/\/shikimori\.\w+(\/.*)$/.exec(url ?? '')?.[1];
  return path && `/shiki${path}`;
}

export const shikiImage = (path: string) => realPoster(/^https?:/.test(path) ? path : SHIKI + path);
