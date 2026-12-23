import type { CSSProperties } from 'react';
import type { Status } from '@/types/media';
import { STATUSES } from '@/lib/constants';

export function StatusBadge({ status, full }: { status: Status; full?: boolean }) {
  const s = STATUSES[status];
  return (
    <span
      className={`led-pill items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-[11px] font-semibold ${full ? 'flex h-7 w-full justify-center' : 'inline-flex py-0.5'}`}
      style={{ '--led': s.color } as CSSProperties}
    >
      <span className="led h-1.5 w-1.5 rounded-full" />
      {s.label}
    </span>
  );
}
