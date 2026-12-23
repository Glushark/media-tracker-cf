import { useEffect, useMemo, useState } from 'react';
import type { MediaItem } from '@/types/media';
import { loadRelated, missingParts, type Part } from '@/lib/news';

export type MissingPart = Part & { skipped: boolean };

/** Части вселенной, которых нет в списке. Каталоги опрашиваются только при open и один раз за открытие вселенной. */
export function useRelated(members: MediaItem[], items: MediaItem[], open: boolean) {
  const [parts, setParts] = useState<Part[] | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open || parts) return;
    const ctrl = new AbortController();
    setError('');
    loadRelated(members, ctrl.signal).then(setParts, (e: unknown) => { if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : 'Не удалось загрузить.'); });
    return () => ctrl.abort();
    // Состав вселенной меняется при добавлении, но каталог от этого другим не станет: перечитывать не нужно
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, attempt]);

  const missing = useMemo<MissingPart[]>(() => (open && parts ? missingParts(parts, items) : []), [open, parts, items]);
  return { missing, loading: open && !parts && !error, loaded: open && !!parts, error: open ? error : '', retry: () => setAttempt((n) => n + 1) };
}
