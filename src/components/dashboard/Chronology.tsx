import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { MediaItem, Status } from '@/types/media';
import type { NewsApi } from '@/hooks/useNews';
import { loadRelated, partKey, partRows, type FamilyRow, type Part } from '@/lib/news';
import { Modal } from '../forms/Modal';
import { FamilyList, FamilyStats } from './FamilyList';
import { PartCard } from './PartCard';

interface Props {
  /** Тайтл, от которого смотрим. Его самого в библиотеке может и не быть */
  seed: MediaItem;
  items: MediaItem[];
  api: NewsApi;
  onOpen: (item: MediaItem) => void;
  onClose: () => void;
}

/** Вся франшиза по порядку выхода: что было до этого тайтла и что после. Каталог спрашиваем при открытии. */
export function Chronology({ seed, items, api, onOpen, onClose }: Props) {
  const [parts, setParts] = useState<Part[] | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [part, setPart] = useState<Part | null>(null);
  const closePart = useCallback(() => setPart(null), []);
  useEffect(() => {
    const ctrl = new AbortController();
    setError('');
    loadRelated([seed], ctrl.signal).then((p) => { if (!ctrl.signal.aborted) setParts(p); }, (e: unknown) => { if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : 'Каталог не ответил.'); });
    return () => ctrl.abort();
    // Франшиза у тайтла одна: правки карточки её не меняют
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed.id, attempt]);

  // Своё название вселенной, если что-то из неё уже собрано: новое ляжет туда же
  const universe = useMemo(() => {
    if (seed.universe) return seed.universe;
    const ids = new Set(partRows(parts ?? [], items).map((r) => r.itemId));
    return items.find((i) => ids.has(i.id) && i.universe)?.universe;
  }, [parts, items, seed.universe]);
  const rows = useMemo(() => partRows(parts ?? [], items, universe), [parts, items, universe]);
  const show = (r: FamilyRow) => {
    const own = items.find((i) => i.id === r.itemId);
    if (own) onOpen(own);
    else if (r.part) setPart(r.part);
  };
  const add = (p: Part, s: Status) => void api.accept(p, undefined, universe, s);
  return (
    <Modal title="Вся франшиза" onClose={onClose}>
      <div className="flex flex-col gap-1">
        <div className="text-[15px] font-semibold leading-snug">{universe ?? seed.title}</div>
        {rows.length > 1 && <FamilyStats rows={rows} />}
      </div>
      {api.error && <div role="alert" className="text-[13px]" style={{ color: 'var(--s-dropped)' }}>{api.error}</div>}
      {error ? <div role="alert" className="text-[13px] text-muted">{error} <button type="button" onClick={() => setAttempt((n) => n + 1)} className="ml-1 text-accent">Повторить</button></div>
        : !parts ? <div role="status" className="flex items-center gap-2 text-[13px] text-muted"><Loader2 size={15} className="animate-spin" />Собираю части.</div>
          : rows.length < 2 ? <p className="text-[14px] text-muted">Других частей в каталоге нет: это самостоятельная история.</p>
            : <FamilyList rows={rows} api={api} here={partKey(seed) ?? seed.id} onAdd={add} onShow={show} />}
      {part && <PartCard part={part} show={items.find((i) => i.id === part.itemId)} skipped sourceId="" universe={universe} api={api} onAdded={closePart} onSkip={closePart} onClose={closePart} />}
    </Modal>
  );
}
