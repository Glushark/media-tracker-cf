import { memo, type KeyboardEvent } from 'react';
import { Check, Heart } from 'lucide-react';
import type { MediaItem } from '@/types/media';
import { finishedWhen, percent, progressText, relDate } from '@/lib/progress';
import { seasonLabel } from '@/lib/seasons';
import { ReleaseTag } from './ReleaseTag';
import { ActionLink } from './ActionLink';
import { Poster } from './Poster';
import { ProgressBar } from './ProgressBar';
import { Score } from './Score';
import { StatusBadge } from './StatusBadge';
import { StepButtons } from './StepButtons';

export interface TitleViewProps {
  item: MediaItem;
  onStep: (id: string, dir: 1 | -1) => void;
  onBegin: (id: string) => void;
  onFavorite?: (id: string) => void;
  onOpen: (item: MediaItem) => void;
  /** Режим выбора: клик отмечает тайтл вместо открытия, кнопки действий скрыты */
  selectable?: boolean;
  selected?: boolean;
  onToggle?: (id: string) => void;
}

export const openOnKey = (act: () => void) => (e: KeyboardEvent) => {
  if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    act();
  }
};

export function Checkbox({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 ${checked ? 'border-accent bg-accent text-accentfg' : 'border-white/80 bg-black/40 text-transparent'}`}
    >
      <Check size={15} strokeWidth={3} />
    </span>
  );
}

function GridCardImpl({ item, onStep, onBegin, onFavorite, onOpen, selectable, selected, onToggle }: TitleViewProps) {
  const p = percent(item);
  const finished = item.status === 'completed' || item.status === 'dropped';
  const act = () => (selectable ? onToggle?.(item.id) : onOpen(item));
  return (
    <article
      role="button"
      tabIndex={0}
      aria-label={`${selectable ? 'Выбрать' : 'Открыть'}: ${item.title}`}
      aria-pressed={selectable ? !!selected : undefined}
      onClick={act}
      onKeyDown={openOnKey(act)}
      className={`poster-card neon fade-in flex cursor-pointer flex-col gap-2 rounded-xl border bg-surface p-2 ${selected ? 'border-accent ring-2 ring-accent' : 'border-line'}`}
    >
      <Poster item={item}>
        <div className="absolute inset-x-0 bottom-0"><ProgressBar item={item} h={4} /></div>
        {item.score != null && (
          <div className="absolute right-2 top-2 rounded bg-black/55 px-1.5 py-0.5 text-white"><Score value={item.score} size="sm" /></div>
        )}
        {!selectable && onFavorite && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onFavorite(item.id); }}
            aria-label={item.favorite ? 'Убрать из избранного' : 'В избранное'}
            aria-pressed={!!item.favorite}
            className="press absolute bottom-3 left-2 grid h-8 w-8 place-items-center rounded-full bg-black/55"
            style={{ color: item.favorite ? 'var(--s-dropped)' : '#fff' }}
          >
            <Heart size={16} fill={item.favorite ? 'currentColor' : 'none'} />
          </button>
        )}
        {selectable && <div className="absolute bottom-3 right-2"><Checkbox checked={!!selected} /></div>}
      </Poster>
      <div className="flex flex-col gap-1.5 px-1">
        <h3 className="line-clamp-2 text-[14px] font-semibold leading-snug">{item.title}</h3>
        <div className="flex items-center justify-between gap-2">
          <StatusBadge status={item.status} />
          <span className="tnum text-[12px] text-muted">{p != null ? `${p}%` : ''}</span>
        </div>
        <div className="tnum text-[12px] text-muted">{progressText(item)}{item.year ? ` · ${item.year}` : ''}</div>
        {(seasonLabel(item) || (item.release && item.release !== 'released')) && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <ReleaseTag release={item.release} />
            {seasonLabel(item) && <span className="truncate text-[12px] font-medium text-accent">{seasonLabel(item)}</span>}
          </div>
        )}
      </div>
      {!selectable && (
        <div className="mt-auto flex flex-col gap-1.5 px-1 pb-1">
          <ActionLink item={item} onBegin={onBegin} />
          {finished ? (
            <div className="grid h-9 place-items-center text-[12px] text-muted">
              {item.status === 'completed' ? 'Завершено' : 'Брошено'} · {relDate(finishedWhen(item))}
            </div>
          ) : (
            <StepButtons item={item} onStep={onStep} />
          )}
        </div>
      )}
    </article>
  );
}

/** Карточка перерисовывается только когда меняются её собственные данные, а не при любом действии в списке. */
export const GridCard = memo(GridCardImpl);
