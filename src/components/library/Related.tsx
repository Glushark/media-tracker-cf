import { Plus, X } from 'lucide-react';
import type { NewsApi } from '@/hooks/useNews';
import type { MissingPart } from '@/hooks/useRelated';
import { partWhen, type Part } from '@/lib/news';
import { shortTitle } from '@/lib/universe';
import { small, WIDTH } from './ShelfCard';

const TYPE: Record<Part['type'], string> = { anime: 'Аниме', manga: 'Манга', ranobe: 'Ранобэ', movie: 'Фильм', season: 'Сезон' };

/** То, чего нет в списке: полупрозрачная карточка того же размера, с кнопками как в «Новинках». */
export function MissingCard({ part: p, api, universe, holderId }: { part: MissingPart; api: NewsApi; universe: string; holderId: string }) {
  const busy = api.busy.has(p.key);
  return (
    <article title={p.title} aria-label={`Нет в списке: ${p.title}`} className={`flex flex-col gap-1.5 rounded-xl border border-dashed border-line bg-surface p-1.5 ${WIDTH}`}>
      <div className="relative aspect-[2/3] overflow-hidden rounded-lg bg-surface2 opacity-50">
        {p.posterUrl && <img src={p.posterUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
        <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wider text-white">{TYPE[p.type]}</span>
      </div>
      <div className="flex flex-1 flex-col gap-1 px-0.5 pb-0.5">
        <h4 className="line-clamp-2 text-[13px] font-semibold leading-tight opacity-80">{shortTitle(p.title, universe)}</h4>
        <div className="mt-auto text-[11px] leading-snug text-muted">{p.skipped ? 'Не интересно' : partWhen(p).replace(/ г\.$/, '')}</div>
        <div className="flex gap-1">
          <button type="button" disabled={busy} onClick={() => void api.accept(p, undefined, universe)} className={`${small} neon-btn`}><Plus size={13} className="hidden sm:block" />{busy ? '…' : 'В планы'}</button>
          {!p.skipped && <button type="button" onClick={() => api.skip(p, holderId)} title="Не интересно" aria-label={`Не интересно: ${p.title}`} className="neon neon-sm btn-white press grid h-8 w-7 shrink-0 place-items-center rounded-md border sm:w-8"><X size={14} /></button>}
        </div>
      </div>
    </article>
  );
}
