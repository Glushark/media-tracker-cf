import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Loader2, Plus, X } from 'lucide-react';
import type { MediaItem } from '@/types/media';
import type { NewsApi } from '@/hooks/useNews';
import { partAbout, type About } from '@/lib/about';
import { CATEGORIES } from '@/lib/constants';
import { partKind, partWhen, type Part } from '@/lib/news';
import { normalizeTaxonomy } from '@/lib/taxonomy';
import { btnGhost, btnMain, Modal } from '../forms/Modal';

interface Props {
  part: Part;
  /** Карточка сериала, если это его новый сезон */
  show?: MediaItem;
  skipped: boolean;
  sourceId: string;
  api: NewsApi;
  onAdded: () => void;
  onSkip: () => void;
  onClose: () => void;
}

/** Тайтл, которого ещё нет в библиотеке: почитать описание и решить, добавлять ли. Само ничего не сохраняет. */
export function PartCard({ part: p, show, skipped, sourceId, api, onAdded, onSkip, onClose }: Props) {
  const [about, setAbout] = useState<About | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    setFailed(false);
    partAbout(p, show, ctrl.signal).then(setAbout).catch(() => { if (!ctrl.signal.aborted) setFailed(true); });
    return () => ctrl.abort();
  }, [p, show, attempt]);
  const tx = useMemo(() => normalizeTaxonomy(about?.genres ?? []), [about]);

  const add = async () => {
    setAdding(true);
    if (await api.accept(p, sourceId)) onAdded();
    else setAdding(false);
  };
  const unit = CATEGORIES[p.type === 'movie' ? 'movie' : p.type === 'manga' || p.type === 'ranobe' ? 'manga' : 'series'].unit;
  const total = about?.total ?? p.node?.total;
  const facts = [partKind(p), total ? `${total} ${unit}` : null, p.type !== 'movie' && p.node?.duration ? `по ${p.node.duration} мин` : null].filter(Boolean).join(' · ');
  const original = about?.originalTitle ?? p.node?.originalTitle;
  const chip = 'rounded-full border px-2.5 py-0.5 text-[12px]';

  return (
    <Modal
      title="Нет в библиотеке"
      onClose={onClose}
      footer={<>
        <button type="button" disabled={adding} onClick={() => void add()} className={`${btnMain} inline-flex items-center gap-1.5`}><Plus size={15} />{adding ? 'Добавляю…' : 'В планы'}</button>
        {!skipped && <button type="button" onClick={onSkip} className={`${btnGhost} btn-white inline-flex items-center gap-1.5`}><X size={15} />Не интересно</button>}
      </>}
    >
      <div className="flex gap-4">
        <div className="aspect-[2/3] w-[120px] shrink-0 self-start overflow-hidden rounded-lg bg-surface2 sm:w-[160px]">
          {(p.posterUrl ?? about?.posterUrl) && <img src={p.posterUrl ?? about?.posterUrl} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div>
            <div className="text-[17px] font-semibold leading-snug">{p.title}</div>
            {original && original !== p.title && <div className="mt-0.5 text-[13px] text-muted">{original}</div>}
          </div>
          <div className="tnum text-[13px]">{facts}</div>
          <div className="text-[13px] text-accent">{partWhen(p)}</div>
          {(tx.genres.length > 0 || tx.tags.length > 0) && (
            <div className="flex flex-wrap gap-1.5">
              {tx.genres.map((g) => <span key={g} className={`${chip} border-accent`}>{g}</span>)}
              {tx.tags.map((t) => <span key={t} className={`${chip} border-line text-muted`}>{t}</span>)}
            </div>
          )}
        </div>
      </div>
      {!about && !failed && <div role="status" className="flex items-center gap-2 text-[13px] text-muted"><Loader2 size={15} className="animate-spin" />Загружаю описание.</div>}
      {failed && <div role="alert" className="flex items-center gap-3 text-[13px] text-muted">Каталог не ответил, описания пока нет.<button type="button" onClick={() => setAttempt((n) => n + 1)} className="text-accent">Повторить</button></div>}
      {about && <p className="whitespace-pre-line text-[14px] leading-relaxed">{about.description ?? <span className="text-muted">Описания в каталоге пока нет.</span>}</p>}
      {about?.url && <a href={about.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 self-start text-[13px] text-accent"><ExternalLink size={14} />Открыть в каталоге</a>}
      {api.error && <div role="alert" className="text-[13px]" style={{ color: 'var(--s-dropped)' }}>{api.error}</div>}
    </Modal>
  );
}
