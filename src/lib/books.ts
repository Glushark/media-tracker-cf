/** Разделы Google Books → наши пометки. Чего здесь нет, остаётся как есть. */
const SECTION: Record<string, string> = {
  psychology: 'Психология', 'self-help': 'Саморазвитие', 'business & economics': 'Бизнес', philosophy: 'Философия', 'political science': 'Политика',
  'social science': 'Общество', science: 'Наука', history: 'Исторический', computers: 'Компьютеры', 'health & fitness': 'Здоровье', 'games & activities': 'Игры',
  'biography & autobiography': 'Биография', fiction: 'Художественная', 'juvenile fiction': 'Детское', 'comics & graphic novels': 'Комикс', art: 'Искусство', religion: 'Религия',
};
export const bookSections = (categories: string[]): string[] =>
  [...new Set(categories.flatMap((c) => c.split('/').map((x) => x.trim())).filter((x) => x && x.toLowerCase() !== 'general').map((x) => SECTION[x.toLowerCase()] ?? x))].slice(0, 3);

const words = (s: string) => s.toLowerCase().replace(/ё/g, 'е').match(/[\p{L}\p{N}]+/gu) ?? [];
interface Book { title: string; subtitle?: string; posterUrl?: string }

/** Google отдаёт одну книгу по нескольку раз и вперемешку с книгами о ней. Сначала то, где совпало больше слов запроса, повторы убираем. */
export function rankBooks<T extends Book>(list: T[], query: string, limit = 8): T[] {
  const asked = [...new Set(words(query))];
  const score = (b: T) => {
    const title = words(b.title);
    const all = new Set([...title, ...words(b.subtitle ?? '')]);
    const hit = asked.filter((w) => all.has(w)).length / (asked.length || 1);
    // Лишние слова в названии: «Государь» важнее, чем «Комментарий к „Государю“»
    const extra = title.filter((w) => !asked.includes(w)).length / (title.length || 1);
    return hit * 3 - extra + (b.posterUrl ? 0.3 : 0);
  };
  const seen = new Set<string>();
  return list
    .map((b, n) => ({ b, n, s: score(b) }))
    .sort((a, b) => b.s - a.s || a.n - b.n)
    .filter(({ b }) => {
      const key = `${words(b.title).join(' ')}|${words(b.subtitle ?? '').sort().join(' ')}`;
      return !seen.has(key) && !!seen.add(key);
    })
    .map(({ b }) => b)
    .slice(0, limit);
}
