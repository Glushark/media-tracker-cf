import { Minus, Plus } from 'lucide-react';
import type { MediaItem } from '@/types/media';
import { CATEGORIES } from '@/lib/constants';
import { soonLabel } from '@/lib/whereToWatch';

interface Props {
  item: MediaItem;
  onStep: (id: string, dir: 1 | -1) => void;
  compact?: boolean;
  /** Два равных блока: «− 1 серия» и «+ 1 серия» (карточки «Продолжить») */
  labeled?: boolean;
}

/** «+1 серия» и «−» прямо на карточке. Для завершённых и брошенных тайтлов не показываются, у анонсов вместо них — когда выйдет. */
export function StepButtons({ item, onStep, labeled }: Props) {
  if (item.status === 'completed' || item.status === 'dropped') return null;
  // Отмечать у анонса пока нечего
  const soon = soonLabel(item);
  if (soon) return <div className="grid h-9 place-items-center text-[12px] text-muted">{soon}</div>;
  const cat = CATEGORIES[item.category];
  const { current, total } = item.progress;
  const atEnd = total != null && current >= total;
  const unit = cat.stepLabel.replace('+', '').trim();

  if (labeled) {
    const base = 'neon neon-sm press inline-flex h-[34px] min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-2 text-[13px] font-semibold btn-white disabled:cursor-default';
    return (
      <div className="flex gap-2">
        <button
          className={base}
          onClick={(e) => { e.stopPropagation(); onStep(item.id, -1); }}
          aria-label="Уменьшить прогресс"
          disabled={current === 0}
        >
          <Minus size={15} />
          {unit}
        </button>
        <button
          className={base}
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
        className="neon neon-sm btn-white press grid h-9 w-9 shrink-0 place-items-center rounded-md border disabled:cursor-default"
        onClick={(e) => { e.stopPropagation(); onStep(item.id, -1); }}
        aria-label="Уменьшить прогресс"
        disabled={current === 0}
      >
        <Minus size={16} />
      </button>
      <button
        className="neon neon-sm btn-white press inline-flex h-9 flex-1 whitespace-nowrap items-center justify-center gap-1.5 rounded-md border px-3 text-[13px] font-semibold disabled:cursor-default"
        onClick={(e) => { e.stopPropagation(); onStep(item.id, 1); }}
        disabled={atEnd}
      >
        <Plus size={15} strokeWidth={2.6} />
        {unit}
      </button>
    </div>
  );
}
