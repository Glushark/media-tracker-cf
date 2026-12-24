import { useEffect, useMemo, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import type { MediaItem, Status } from '@/types/media';
import type { NewsApi } from '@/hooks/useNews';
import { partAbout, type About } from '@/lib/about';
import { CATEGORIES } from '@/lib/constants';
import { partCategory, partKind, partWhen, type Part } from '@/lib/news';
import { sourceLink } from '@/lib/sourceLink';
import { normalizeTaxonomy } from '@/lib/taxonomy';
import { btnGhost, Modal } from '../forms/Modal';
import { AddSlot, Chips, SourceButton, TitleHead } from '../title/TitleHead';

interface Props {
  part: Part;
  /** Карточка сериала, если это его новый сезон */
  show?: MediaItem;
  skipped: boolean;
  sourceId: string;
  /** Вселенная, куда положить, если она известна */
  universe?: string;
  api: NewsApi;
  onAdded: () => void;
  onSkip: () => void;
  onClose: () => void;
}

/** Тайтл, которого ещё нет в библиотеке: почитать описание и решить, добавлять ли. Само ничего не сохраняет. */
export function PartCard({ part: p, show, skipped, sourceId, universe, api, onAdded, onSkip, onClose }: Props) {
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

  const add = async (status: Status) => {
    setAdding(true);
    if (await api.accept(p, sourceId, universe, status)) onAdded();
    else setAdding(false);
  };
  const unit = CATEGORIES[p.type === 'movie' ? 'movie' : p.type === 'manga' || p.type === 'ranobe' ? 'manga' : 'series'].unit;
  const category = partCategory(p, show);
  const total = about?.total ?? p.node?.total;
  const facts = [partKind(p), total ? `${total} ${unit}` : null, p.type !== 'movie' && p.node?.duration ? `по ${p.node.duration} мин` : null].filter(Boolean).join(' · ');
  const original = about?.originalTitle ?? p.node?.originalTitle;

  return (
    <Modal
      title="Нет в библиотеке"
      onClose={onClose}
      footer={!skipped && <button type="button" onClick={onSkip} className={`${btnGhost} btn-white inline-flex items-center gap-1.5`}><X size={15} />Не интересно</button>}
    >
      <TitleHead poster={{ id: p.key, title: p.title, category, posterUrl: p.posterUrl ?? about?.posterUrl }}>
        <div>
          <div className="text-[17px] font-semibold leading-snug">{p.title}</div>
          {original && original !== p.title && <div className="mt-0.5 text-[13px] text-muted">{original}</div>}
        </div>
        <div className="tnum text-[13px]">{facts}</div>
        <div className="text-[13px] text-accent">{partWhen(p)}</div>
        <Chips {...tx} />
        <AddSlot category={category} title={p.title} busy={adding} onPick={(s) => void add(s)} />
      </TitleHead>
      {!about && !failed && <div role="status" className="flex items-center gap-2 text-[13px] text-muted"><Loader2 size={15} className="animate-spin" />Загружаю описание.</div>}
      {failed && <div role="alert" className="flex items-center gap-3 text-[13px] text-muted">Каталог не ответил, описания пока нет.<button type="button" onClick={() => setAttempt((n) => n + 1)} className="text-accent">Повторить</button></div>}
      {about && <p className="whitespace-pre-line text-[14px] leading-relaxed">{about.description ?? <span className="text-muted">Описания в каталоге пока нет.</span>}</p>}
      {about?.url && <div><SourceButton link={sourceLink(about.url)} /></div>}
      {api.error && <div role="alert" className="text-[13px]" style={{ color: 'var(--s-dropped)' }}>{api.error}</div>}
    </Modal>
  );
}
