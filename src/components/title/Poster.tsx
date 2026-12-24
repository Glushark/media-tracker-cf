import { useState, type ReactNode } from 'react';
import type { MediaItem } from '@/types/media';
import { CATEGORIES } from '@/lib/constants';
import { proxyPoster, realPoster } from '@/lib/poster';

/** Постер из posterUrl, а если его нет или он не загрузился, градиент с первой буквой названия. */
export function Poster({ item, children, fill, place, bare }: { item: Pick<MediaItem, 'id' | 'title' | 'category' | 'posterUrl'>; children?: ReactNode; fill?: boolean; place?: number; /** Без подписи категории */ bare?: boolean }) {
  const url = realPoster(item.posterUrl);
  const [tries, setTries] = useState(0);
  const [prev, setPrev] = useState(url);
  if (prev !== url) { setPrev(url); setTries(0); }
  const fallback = proxyPoster(url);
  const broken = tries > (fallback ? 1 : 0);
  const src = tries === 0 ? url : fallback;
  const hue = CATEGORIES[item.category].hue + ((item.id.charCodeAt(0) || 0) * 7) % 40;
  const showImage = !!url && !broken;

  return (
    <div
      className={`relative w-full overflow-hidden ${fill ? 'h-full min-h-[168px] rounded-[10px]' : 'aspect-[2/3] rounded-lg'}`}
      style={{ background: `linear-gradient(155deg, hsl(${hue} 45% 34%), hsl(${(hue + 40) % 360} 50% 14%))` }}
    >
      {showImage ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setTries((n) => n + 1)}
        />
      ) : (
        <>
          <div className="absolute inset-0 opacity-[.18]" style={{ backgroundImage: 'repeating-linear-gradient(135deg, #fff 0 1px, transparent 1px 14px)' }} />
          <div className="absolute inset-0 grid place-items-center font-display text-5xl font-semibold text-white/80">
            {item.title.trim().charAt(0).toUpperCase()}
          </div>
        </>
      )}
      <span className="absolute left-2 top-2 flex flex-col items-start gap-1.5">
        {!bare && <span className="rounded bg-black/45 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wider text-white">{CATEGORIES[item.category].short}</span>}
        {place != null && <span aria-label={`Номер по порядку: ${place}`} className="tnum grid h-7 min-w-7 place-items-center rounded-md bg-accent px-1.5 text-[14px] font-bold text-accentfg">{place}</span>}
      </span>
      {children}
    </div>
  );
}
