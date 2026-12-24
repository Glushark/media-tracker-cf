import type { MediaItem } from '@/types/media';

const words = (s: string) => s.toLowerCase().replace(/ё/g, 'е').split(/[^\p{L}]+/u).filter((w) => w.length >= 3);

/** Доля общих пар букв: ловит опечатки и другие окончания («Винланд» и «Винланде»). */
function likeness(a: string, b: string): number {
  if (a === b) return 1;
  const pairs = (w: string) => Array.from({ length: w.length - 1 }, (_, i) => w.slice(i, i + 2));
  const pb = pairs(b);
  const total = a.length + b.length - 2;
  let same = 0;
  for (const p of pairs(a)) {
    const at = pb.indexOf(p);
    if (at >= 0) { same++; pb.splice(at, 1); }
  }
  return (2 * same) / total;
}

/** Тайтлы, названные похоже на запрос: чтобы не завести второй такой же под чуть другим именем. */
export function similarTitles(items: MediaItem[], query: string, limit = 6): MediaItem[] {
  const q = words(query);
  if (!q.length) return [];
  const scored: { item: MediaItem; score: number }[] = [];
  for (const item of items) {
    const w = words(`${item.title} ${item.originalTitle ?? ''}`);
    let score = 0;
    for (const a of q) score += Math.max(0, ...w.map((b) => likeness(a, b)).filter((x) => x >= 0.6));
    // Совпасть должна хотя бы половина слов запроса
    if (score >= q.length * 0.5) scored.push({ item, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.item.title.length - b.item.title.length).slice(0, limit).map((x) => x.item);
}
