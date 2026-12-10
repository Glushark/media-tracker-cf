import type { MediaItem } from '@/types/media';
import { percent } from '@/lib/progress';

export function ProgressBar({ item, h = 4 }: { item: MediaItem; h?: number }) {
  const p = percent(item);
  const width = p ?? (item.progress.current ? 35 : 0); // у онгоингов общего числа нет, рисуем условную полосу
  return (
    <div
      className="neon-track w-full rounded-full"
      style={{ height: h }}
      role="progressbar"
      aria-valuenow={p ?? undefined}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="neon-thread bar h-full rounded-full"
        style={{ width: `${width}%`, opacity: p == null ? 0.5 : 1 }}
      />
    </div>
  );
}
