import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Loader2, Shuffle } from 'lucide-react';
import type { Status } from '@/types/media';
import type { MetadataResult } from '@/providers/types';
import { catalogDetail, type CatalogEntry } from '@/lib/catalog';
import { CATEGORIES } from '@/lib/constants';
import { normalizeTaxonomy } from '@/lib/taxonomy';
import { btnGhost, Modal } from '../forms/Modal';
import { AddMenu } from './AddMenu';

interface Props {
  entry: CatalogEntry;
  busy: boolean;
  /** Открыли через «Удиви меня»: можно крутить дальше */
  onAgain?: () => void;
  onAdd: (e: CatalogEntry, s: Status) => void;
  onClose: () => void;
}

/** Описание тайтла из каталога, которого ещё нет в библиотеке. Само ничего не сохраняет. */
export function CatalogModal({ entry: e, busy, onAgain, onAdd, onClose }: Props) {
  const [full, setFull] = useState<MetadataResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    setFull(null);
    setFailed(false);
    catalogDetail(e, ctrl.signal).then((r) => { if (!ctrl.signal.aborted) setFull(r); }).catch(() => { if (!ctrl.signal.aborted) setFailed(true); });
    return () => ctrl.abort();
  }, [e, attempt]);
  const tx = useMemo(() => normalizeTaxonomy(full?.genres ?? []), [full]);
  const total = full?.total ?? e.total;
  const seasons = full?.seasons?.length ?? 0;
  const facts = [e.year, seasons > 1 ? `${seasons} сез.` : null, total ? `${total} ${CATEGORIES[e.category].unit}` : null, e.rating > 0 ? `★ ${e.rating.toFixed(1)}` : null].filter(Boolean).join(' · ');
  const chip = 'rounded-full border px-2.5 py-0.5 text-[12px]';
  const url = full?.url ?? e.url;
  return (
    <Modal
      title={CATEGORIES[e.category].label}
      onClose={onClose}
      footer={<>
        <div className="w-44"><AddMenu category={e.category} title={e.title} busy={busy} onPick={(s) => onAdd(e, s)} /></div>
        {onAgain && <button type="button" onClick={onAgain} className={`${btnGhost} btn-white inline-flex items-center gap-1.5`}><Shuffle size={15} />Ещё</button>}
      </>}
    >
      <div className="flex gap-4">
        <div className="aspect-[2/3] w-[120px] shrink-0 self-start overflow-hidden rounded-lg bg-surface2 sm:w-[180px]">
          {e.posterUrl && <img key={e.key} src={e.posterUrl} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={(ev) => { ev.currentTarget.style.display = 'none'; }} />}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div>
            <div className="text-[17px] font-semibold leading-snug">{e.title}</div>
            {e.originalTitle && e.originalTitle !== e.title && <div className="mt-0.5 text-[13px] text-muted">{e.originalTitle}</div>}
          </div>
          <div className="tnum text-[13px]">{facts}</div>
          {(tx.genres.length > 0 || tx.tags.length > 0) && (
            <div className="flex flex-wrap gap-1.5">
              {tx.genres.map((g) => <span key={g} className={`${chip} border-accent`}>{g}</span>)}
              {tx.tags.map((t) => <span key={t} className={`${chip} border-line text-muted`}>{t}</span>)}
            </div>
          )}
        </div>
      </div>
      {!full && !failed && <div role="status" className="flex items-center gap-2 text-[13px] text-muted"><Loader2 size={15} className="animate-spin" />Загружаю описание.</div>}
      {failed && <div role="alert" className="flex items-center gap-3 text-[13px] text-muted">Каталог не ответил, описания пока нет.<button type="button" onClick={() => setAttempt((n) => n + 1)} className="text-accent">Повторить</button></div>}
      {full && <p className="whitespace-pre-line text-[14px] leading-relaxed">{full.description ?? <span className="text-muted">Описания в каталоге пока нет.</span>}</p>}
      {url && <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 self-start text-[13px] text-accent"><ExternalLink size={14} />Открыть в каталоге</a>}
    </Modal>
  );
}
