import type { CSSProperties } from 'react';
import type { MediaItem } from '@/types/media';
import { STATUSES } from '@/lib/constants';
import { currentSeasonIndex, hasSeasons } from '@/lib/seasons';

/** Сезоны на карточке: номер закрашен, если сезон досмотрен, обведён, если идёт сейчас, бледный, если впереди. */
export function SeasonDots({ item }: { item: MediaItem }) {
  if (!hasSeasons(item)) return null;
  const seasons = item.seasons ?? [];
  const now = currentSeasonIndex(item);
  const many = seasons.length > 10;
  return (
    <div className="flex flex-wrap items-center gap-1" role="img" aria-label={`Сезоны: ${seasons.map((s, i) => `${i + 1} ${STATUSES[s.status].label}`).join(', ')}`}>
      {seasons.map((s, i) => {
        const done = s.status === 'completed';
        const active = i === now && !done && s.status !== 'planned';
        const total = s.progress.total;
        return (
          <span
            key={s.id}
            title={`${s.title}: ${STATUSES[s.status].label.toLowerCase()}, ${s.progress.current}${total != null ? ` из ${total}` : ''}`}
            className={`season-dot tnum grid place-items-center rounded font-semibold ${many ? 'h-4 min-w-4 text-[9px]' : 'h-5 min-w-5 text-[11px]'} ${done ? 'is-done' : active ? 'is-now' : ''}`}
            style={{ '--led': STATUSES[s.status].color } as CSSProperties}
          >
            {i + 1}
          </span>
        );
      })}
    </div>
  );
}
