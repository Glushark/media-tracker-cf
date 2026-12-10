import { Minus, Plus } from 'lucide-react';
import type { MediaItem } from '@/types/media';
import { CATEGORIES } from '@/lib/constants';

interface Props {
  item: MediaItem;
  onStep: (id: string, dir: 1 | -1) => void;
  compact?: boolean;
  /** Два равных блока: «− 1 серия» и «+ 1 серия» (карточки «Продолжить») */
  labeled?: boolean;
}

/** «+1 серия» и «−» прямо на карточке. Для завершённых и брошенных тайтлов не показываются. */
export function StepButtons({ item, onStep, labeled }: Props) {
  if (item.status === 'completed' || item.status === 'dropped') return null;
  const cat = CATEGORIES[item.category];
  const { current, total } = item.progress;
  const atEnd = total != null && current >= total;
  const unit = cat.stepLabel.replace('+', '').trim();

  if (labeled) {
    const base = 'neon neon-sm press inline-flex h-[34px] min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-2 text-[13px] font-semibold disabled:opacity-40';
    return (
      <div className="flex gap-2">
        <button
          className={`${base} text-muted`}
          onClick={(e) => { e.stopPropagation(); onStep(item.id, -1); }}
          aria-label="Уменьшить прогресс"
          disabled={current === 0}
        >
          <Minus size={15} />
          {unit}
        </button>
        <button
          className={`${base} neon-btn`}
          onClick={(e) => { e.stopPropagation(); onStep(item.id, 1); }}
          disabled={atEnd}
        >
          <Plus size={15} strokeWidth={2.6} />
          {unit}
        </button>
      </div>
    );
  }

  return (
    <div className="flex gap-1.5">
      <button
        className="neon neon-sm press grid h-9 w-9 shrink-0 place-items-center rounded-md border text-muted disabled:opacity-40"
        onClick={(e) => { e.stopPropagation(); onStep(item.id, -1); }}
        aria-label="Уменьшить прогресс"
        disabled={current === 0}
      >
        <Minus size={16} />
      </button>
      <button
        className="neon neon-sm neon-btn press inline-flex h-9 flex-1 whitespace-nowrap items-center justify-center gap-1.5 rounded-md border px-3 text-[13px] font-semibold disabled:opacity-40"
        onClick={(e) => { e.stopPropagation(); onStep(item.id, 1); }}
        disabled={atEnd}
      >
        <Plus size={15} strokeWidth={2.6} />
        {unit}
      </button>
    </div>
  );
}
