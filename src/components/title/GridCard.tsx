import { memo, type KeyboardEvent } from 'react';
import { Check, Heart, ShoppingCart } from 'lucide-react';
import type { MediaItem } from '@/types/media';
import { finishedLabel, percent, progressText } from '@/lib/progress';
import { ReleaseTag } from './ReleaseTag';
import { ActionLink } from './ActionLink';
import { Poster } from './Poster';
import { ProgressBar } from './ProgressBar';
import { SeasonDots } from './SeasonDots';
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
  /** Номер в порядке просмотра (внутри вселенной) */
  place?: number;
  /** Короткое название: внутри вселенной её имя и так в заголовке */
  label?: string;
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

function GridCardImpl({ item, onStep, onBegin, onFavorite, onOpen, selectable, selected, onToggle, place, label }: TitleViewProps) {
  const p = percent(item);
  const finished = item.status === 'completed' || item.status === 'dropped';
  const act = () => (selectable ? onToggle?.(item.id) : onOpen(item));
  return (
    <article
      role="button"
      tabIndex={0}
      title={label ? item.title : undefined}
      aria-label={`${selectable ? 'Выбрать' : 'Открыть'}: ${item.title}`}
      aria-pressed={selectable ? !!selected : undefined}
      onClick={act}
      onKeyDown={openOnKey(act)}
      className={`poster-card neon fade-in flex cursor-pointer flex-col gap-2 rounded-xl border bg-surface p-2 ${selected ? 'border-accent ring-2 ring-accent' : 'border-line'}`}
    >
      <Poster item={item} place={place}>
        <div className="absolute inset-x-0 bottom-0"><ProgressBar item={item} h={4} /></div>
        <div className="on-poster absolute right-2 top-2"><ReleaseTag release={item.release} /></div>
        {item.score != null && !selectable && (
          <div className="absolute bottom-3 right-2 rounded bg-black/55 px-1.5 py-0.5 text-white"><Score value={item.score} size="sm" /></div>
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
        <h3 className="line-clamp-2 text-[14px] font-semibold leading-snug">{label ?? item.title}</h3>
        <SeasonDots item={item} />
      </div>
      {/* Прижато к низу и всегда одной высоты: серии, статус и кнопки соседних карточек стоят вровень */}
      <div className="mt-auto flex flex-col gap-1.5 px-1 pb-1">
        <div className="tnum flex items-center justify-between gap-2 text-[12px] text-muted">
          <span className="truncate">{progressText(item)}{item.year ? ` · ${item.year}` : ''}</span>
          <span>{p != null ? `${p}%` : ''}</span>
        </div>
        <StatusBadge status={item.status} full />
        {!selectable && (
          <>
            <div className="h-9"><ActionLink item={item} onBegin={onBegin} /></div>
            <div className="h-9">
              {finished ? (
                <div className="grid h-full place-items-center text-[12px] text-muted">{finishedLabel(item)}</div>
              ) : item.buyUrl && item.status === 'planned' ? (
                <a href={item.buyUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} aria-label={`Купить: ${item.title}`} className="neon neon-sm btn-white press inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-1.5 text-[13px] font-semibold">
                  <ShoppingCart size={15} />Купить
                </a>
              ) : (
                <StepButtons item={item} onStep={onStep} />
              )}
            </div>
          </>
        )}
      </div>
    </article>
  );
}

/** Карточка перерисовывается только когда меняются её собственные данные, а не при любом действии в списке. */
export const GridCard = memo(GridCardImpl);
