import { Star } from 'lucide-react';

export function Score({ value, size = 'md' }: { value: number | null; size?: 'sm' | 'md' }) {
  if (value == null) return <span className="text-muted">—</span>;
  const sm = size === 'sm';
  return (
    <span className={`tnum inline-flex items-center gap-1 font-semibold ${sm ? 'text-[12px]' : 'text-sm'}`}>
      <Star size={sm ? 12 : 14} fill="var(--accent)" stroke="none" />
      {value.toFixed(1)}
    </span>
  );
}
