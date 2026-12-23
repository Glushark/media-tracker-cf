import { memo } from 'react';
import { Play, Plus } from 'lucide-react';
import { CATEGORIES, STATUSES } from '@/lib/constants';
import { progressText } from '@/lib/progress';
import { shortTitle } from '@/lib/universe';
import { Checkbox, openOnKey, type TitleViewProps } from '../title/GridCard';
import { Poster } from '../title/Poster';
import { ProgressBar } from '../title/ProgressBar';
import { ReleaseTag } from '../title/ReleaseTag';
import { Score } from '../title/Score';

/** Три карточки в ряд на телефоне, дальше постоянная ширина: так короткие блоки встают рядом, а не друг под другом */
export const WIDTH = 'w-[calc((100vw-3.5rem)/3)] sm:w-[136px]';
export const small = 'neon neon-sm press inline-flex h-8 min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-md border px-1 text-[12px] font-semibold disabled:opacity-50';

/** Маленькая карточка внутри вселенной: постер, название и статус. Кнопка есть только там, где она сейчас нужна. */
function ShelfCardImpl({ item, place, isNext, onStep, onBegin, onOpen, selectable, selected, onToggle }: TitleViewProps & { isNext?: boolean }) {
  const s = STATUSES[item.status];
  const act = () => (selectable ? onToggle?.(item.id) : onOpen(item));
  const step = item.status === 'in_progress' && !(item.progress.total != null && item.progress.current >= item.progress.total);
  return (
    <article
      role="button"
      tabIndex={0}
      title={item.title}
      aria-label={`${selectable ? 'Выбрать' : 'Открыть'}: ${item.title}`}
      aria-pressed={selectable ? !!selected : undefined}
      onClick={act}
      onKeyDown={openOnKey(act)}
      className={`poster-card neon flex cursor-pointer flex-col gap-1.5 rounded-xl border bg-surface p-1.5 ${WIDTH} ${selected ? 'border-accent ring-2 ring-accent' : 'border-line'}`}
    >
      <Poster item={item} place={place}>
        <div className="absolute inset-x-0 bottom-0"><ProgressBar item={item} h={4} /></div>
        {item.release !== 'released' && <div className="on-poster absolute bottom-2.5 left-1.5"><ReleaseTag release={item.release} /></div>}
        {item.score != null && !selectable && <div className="absolute bottom-2.5 right-1.5 rounded bg-black/55 px-1 py-px text-white"><Score value={item.score} size="sm" /></div>}
        {selectable && <div className="absolute bottom-3 right-2"><Checkbox checked={!!selected} /></div>}
      </Poster>
      <div className="flex flex-1 flex-col gap-1 px-0.5 pb-0.5">
        <h4 className="line-clamp-2 text-[13px] font-semibold leading-tight">{shortTitle(item.title, item.universe)}</h4>
        <div className="mt-auto text-[11px] leading-snug text-muted">
          <div className="tnum truncate">{item.year ? `${item.year} · ` : ''}{progressText(item)}</div>
          <div className="flex items-center gap-1.5 font-semibold" style={{ color: s.color }}><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />{s.label}</div>
        </div>
        {!selectable && step && (
          <div className="flex"><button type="button" onClick={(e) => { e.stopPropagation(); onStep(item.id, 1); }} className={`${small} btn-white`}><Plus size={13} />{CATEGORIES[item.category].stepLabel.replace('+', '').trim()}</button></div>
        )}
        {!selectable && isNext && item.status === 'planned' && item.release !== 'announced' && (
          <div className="flex"><button type="button" onClick={(e) => { e.stopPropagation(); onBegin(item.id); }} className={`${small} btn-white`}><Play size={13} />Начать</button></div>
        )}
      </div>
    </article>
  );
}
export const ShelfCard = memo(ShelfCardImpl);
