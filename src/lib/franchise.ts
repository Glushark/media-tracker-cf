import type { MediaItem, Season } from '@/types/media';
import type { Franchise } from '@/providers/shikimori';
import { recalc } from './seasons';

/** Типы Shikimori, которые считаются сезонами. Фильмы, OVA и спешлы остаются отдельными карточками. */
export const SEASON_KINDS = ['tv', 'ona'];

/** Сезоны франшизы по порядку: связанные цепочкой «сиквел/приквел» тв-сериалы, начиная с тайтла startId. */
export function seasonChain(f: Franchise, startId: number): number[] {
  const nodes = new Map(f.nodes.filter((n) => SEASON_KINDS.includes(n.kind)).map((n) => [n.id, n]));
  if (!nodes.has(startId)) return [];
  const adj = new Map<number, Set<number>>();
  for (const l of f.links) {
    if (l.relation !== 'sequel' && l.relation !== 'prequel') continue;
    if (!nodes.has(l.from) || !nodes.has(l.to)) continue;
    if (!adj.has(l.from)) adj.set(l.from, new Set());
    if (!adj.has(l.to)) adj.set(l.to, new Set());
    adj.get(l.from)!.add(l.to);
    adj.get(l.to)!.add(l.from);
  }
  const seen = new Set([startId]);
  const queue = [startId];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const nx of adj.get(cur) ?? []) if (!seen.has(nx)) { seen.add(nx); queue.push(nx); }
  }
  return [...seen].sort((a, b) => {
    const x = nodes.get(a)!;
    const y = nodes.get(b)!;
    return (x.date || (x.year ?? 0) * 31536000) - (y.date || (y.year ?? 0) * 31536000) || a - b;
  });
}

export const itemToSeason = (i: MediaItem): Season => ({
  id: i.id,
  title: i.title,
  status: i.status,
  progress: i.progress,
  score: i.score,
  year: i.year,
  release: i.release,
  startedAt: i.startedAt,
  finishedAt: i.finishedAt,
  url: i.url,
  external: i.external,
});

const roundHalf = (n: number) => Math.round(n * 2) / 2;

/** Собирает один тайтл с сезонами. seasons уже в нужном порядке; members: исходные карточки, которые в него входят. */
export function buildGroup(id: string, seasons: Season[], members: MediaItem[]): MediaItem {
  const base = members[0];
  const scores = members.map((m) => m.score).filter((s): s is number => s != null && s > 0);
  const uniq = <T,>(a: T[]) => [...new Set(a)];
  const first = seasons[0];
  const group: MediaItem = {
    ...base,
    id,
    title: first.title,
    originalTitle: members.find((m) => m.originalTitle)?.originalTitle,
    posterUrl: members.find((m) => m.posterUrl)?.posterUrl,
    description: members.find((m) => m.description)?.description,
    genres: uniq(members.flatMap((m) => m.genres)),
    tags: uniq(members.flatMap((m) => m.tags)),
    url: first.url ?? base.url,
    seasons,
    score: scores.length ? roundHalf(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    notes: uniq(members.map((m) => m.notes.trim()).filter(Boolean)).join('\n\n'),
    createdAt: Math.min(...members.map((m) => m.createdAt)),
    updatedAt: Math.max(...members.map((m) => m.updatedAt)),
    external: { ...base.external, source: 'shikimori', franchised: true },
  };
  return recalc(group);
}
