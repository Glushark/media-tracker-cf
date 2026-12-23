import { memo } from 'react';
import { CATEGORIES } from '@/lib/constants';
import { finishedWhen, progressText, relDate } from '@/lib/progress';
import { seasonLabel } from '@/lib/seasons';
import { RELEASES } from '@/lib/constants';
import { ActionLink } from './ActionLink';
import { Checkbox, openOnKey, type TitleViewProps } from './GridCard';
import { ProgressBar } from './ProgressBar';
import { SeasonDots } from './SeasonDots';
import { Score } from './Score';
import { StatusBadge } from './StatusBadge';
import { StepButtons } from './StepButtons';

export const LIST_COLS =
  'grid-cols-[1fr_auto] md:grid-cols-[minmax(0,2.2fr)_110px_130px_minmax(130px,1.2fr)_60px_230px]';

function ListRowImpl({ item, onStep, onBegin, onOpen, selectable, selected, onToggle, place }: TitleViewProps) {
  const cat = CATEGORIES[item.category];
  const finished = item.status === 'completed' || item.status === 'dropped';
  const when = finished ? finishedWhen(item) : null;
  const act = () => (selectable ? onToggle?.(item.id) : onOpen(item));
  const meta = [cat.label, item.year, item.universe, item.release && item.release !== 'released' ? RELEASES[item.release].label : null, seasonLabel(item), item.genres.join(', ')].filter(Boolean).join(' · ');
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selectable ? !!selected : undefined}
      onClick={act}
      onKeyDown={openOnKey(act)}
      className={`fade-in grid cursor-pointer items-center gap-3 list-row border-b px-3 py-2.5 last:border-0 ${LIST_COLS}`}
    >
      <div className="flex min-w-0 items-center gap-3">
        {selectable && <Checkbox checked={!!selected} />}
        {place != null && <span className="tnum grid h-7 min-w-7 shrink-0 place-items-center rounded-md bg-accent px-1.5 text-[14px] font-bold text-accentfg">{place}</span>}
        <div className="min-w-0">
          <div className="truncate font-semibold">{item.favorite && <span aria-label="Избранное" className="mr-1" style={{ color: 'var(--s-dropped)' }}>♥</span>}{item.title}</div>
          <div className="truncate text-[12px] text-muted">{meta}</div>
          {item.seasons?.length ? <div className="mt-1.5"><SeasonDots item={item} /></div> : null}
          <div className="mt-1.5 flex items-center gap-2 md:hidden">
            <StatusBadge status={item.status} />
            <span className="tnum text-[12px] text-muted">{progressText(item)}</span>
            <Score value={item.score} size="sm" />
          </div>
        </div>
      </div>
      <div className="hidden text-[13px] text-muted md:block">{cat.short}</div>
      <div className="hidden md:block"><StatusBadge status={item.status} /></div>
      <div className="hidden md:block">
        <div className="tnum mb-1 text-[12px] text-muted">{progressText(item)}</div>
        <ProgressBar item={item} />
      </div>
      <div className="hidden md:block"><Score value={item.score} /></div>
      {!selectable && (
        <div className="flex w-[180px] items-center justify-end gap-1.5 justify-self-end md:w-auto">
          <ActionLink item={item} onBegin={onBegin} compact />
          {finished ? (
            <span className="text-right text-[12px] text-muted">{when != null ? relDate(when) : ''}</span>
          ) : (
            <div className="w-[132px]"><StepButtons item={item} onStep={onStep} compact /></div>
          )}
        </div>
      )}
    </div>
  );
}

/** Карточка перерисовывается только когда меняются её собственные данные, а не при любом действии в списке. */
export const ListRow = memo(ListRowImpl);
