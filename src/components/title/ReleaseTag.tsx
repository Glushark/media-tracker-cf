import type { CSSProperties } from 'react';
import type { Release } from '@/types/media';
import { RELEASES } from '@/lib/constants';

/** Метка «Онгоинг» или «Анонс». Для вышедших тайтлов не показывается, чтобы не загромождать карточку. */
export function ReleaseTag({ release }: { release?: Release }) {
  if (!release || release === 'released') return null;
  const r = RELEASES[release];
  return (
    <span
      className="led-pill inline-flex items-center rounded-full px-2 py-px text-[11px] font-semibold uppercase tracking-wider"
      style={{ '--led': r.color } as CSSProperties}
    >
      {r.label}
    </span>
  );
}
