import { X } from 'lucide-react';
import type { NewsApi } from '@/hooks/useNews';
import type { MissingPart } from '@/hooks/useRelated';
import { partCategory, partWhen, type Part } from '@/lib/news';
import { shortTitle } from '@/lib/universe';
import { AddMenu } from '../catalog/AddMenu';

const TYPE: Record<Part['type'], string> = { anime: 'Аниме', manga: 'Манга', ranobe: 'Ранобэ', movie: 'Фильм', season: 'Сезон' };
const btn = 'neon neon-sm press inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-1.5 text-[13px] font-semibold disabled:opacity-50';

/** То, чего нет в списке: карточка как в библиотеке, но полупрозрачная и с кнопками как в «Новинках». */
export function MissingCard({ part: p, api, universe, holderId }: { part: MissingPart; api: NewsApi; universe: string; holderId: string }) {
  const busy = api.busy.has(p.key);
  return (
    <article title={p.title} aria-label={`Нет в списке: ${p.title}`} className="relative flex min-w-0 flex-col gap-2 rounded-xl border border-dashed border-line bg-surface p-2">
      <div className="relative aspect-[2/3] overflow-hidden rounded-lg bg-surface2 opacity-50">
        {p.posterUrl && <img src={p.posterUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
        <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wider text-white">{TYPE[p.type]}</span>
      </div>
      <h3 className="line-clamp-2 px-1 text-[14px] font-semibold leading-snug opacity-80">{shortTitle(p.title, universe)}</h3>
      <div className="mt-auto flex flex-col gap-1.5 px-1 pb-1">
        <div className="text-[12px] text-muted">{partWhen(p).replace(/ г\.$/, '')}</div>
        <div className="flex h-7 items-center justify-center rounded-full border border-dashed border-line text-[11px] font-semibold text-muted">{p.skipped ? 'Не интересно' : 'Нет в списке'}</div>
        <AddMenu look="pill" category={partCategory(p)} title={p.title} busy={busy} onPick={(s) => void api.accept(p, undefined, universe, s)} />
        <div className="h-9">
          {!p.skipped && <button type="button" onClick={() => api.skip(p, holderId)} aria-label={`Не интересно: ${p.title}`} className={`${btn} btn-white`}><X size={15} />Не интересно</button>}
        </div>
      </div>
    </article>
  );
}
