import type { CSSProperties } from 'react';
import type { Status } from '@/types/media';
import { STATUSES } from '@/lib/constants';

export function StatusBadge({ status }: { status: Status }) {
  const s = STATUSES[status];
  return (
    <span
      className="led-pill inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold"
      style={{ '--led': s.color } as CSSProperties}
    >
      <span className="led h-1.5 w-1.5 rounded-full" />
      {s.label}
    </span>
  );
}
