import type { MediaItem } from '@/types/media';
import type { Universe } from '@/lib/universe';
import { Poster } from '../title/Poster';

/** Плитки вселенных: веер постеров, сколько уже позади и что дальше по порядку. */
export function Universes({ list, onOpen }: { list: Universe[]; onOpen: (name: string) => void }) {
  if (!list.length) {
    return (
      <div className="rounded-xl border border-dashed border-line p-10 text-center text-muted">
        Вселенных пока нет. Нажмите «Выбрать», отметьте фильмы и сериалы и соберите их кнопкой «Во вселенную».
      </div>
    );
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {list.map((u) => <Tile key={u.name} u={u} onOpen={onOpen} />)}
    </div>
  );
}

function Tile({ u, onOpen }: { u: Universe; onOpen: (name: string) => void }) {
  const total = u.main.length;
  const pct = Math.round((u.done / total) * 100);
  const covers: MediaItem[] = u.items.slice(0, 3);
  return (
    <button type="button" onClick={() => onOpen(u.name)} style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 110px' }} className="neon fade-in flex min-w-0 items-center gap-4 rounded-xl border border-line bg-surface p-3 text-left">
      <span className="flex shrink-0" aria-hidden="true">
        {covers.map((c, i) => (
          <span key={c.id} className="block w-14 overflow-hidden rounded-lg [&_span]:hidden" style={{ marginLeft: i ? -26 : 0, zIndex: 3 - i }}><Poster item={c} /></span>
        ))}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="line-clamp-2 text-[15px] font-semibold leading-snug">{u.name}</span>
        <span className="tnum text-[12px] text-muted">Завершено {u.done} из {total}</span>
        <span className="neon-track block h-1 w-full rounded-full"><span className="neon-thread bar block h-full rounded-full" style={{ width: `${pct}%` }} /></span>
        {u.sources.length > 0 && !u.adapted && <span className="truncate text-[12px] text-muted">Первоисточник: {u.sources.some((s) => s.status === 'completed') ? 'прочитан' : 'не прочитан'}</span>}
        {u.next && <span className="truncate text-[12px] text-muted">Дальше: {u.next.title}</span>}
      </span>
    </button>
  );
}
