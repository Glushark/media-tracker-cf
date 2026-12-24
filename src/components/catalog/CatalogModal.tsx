import { useEffect, useMemo, useState } from 'react';
import { Library, ListOrdered, Loader2, Shuffle } from 'lucide-react';
import type { MediaItem, Status } from '@/types/media';
import type { MetadataResult } from '@/providers/types';
import { catalogDetail, itemFromCatalog, type CatalogEntry } from '@/lib/catalog';
import { CATEGORIES } from '@/lib/constants';
import { itemSource, sourceLink } from '@/lib/sourceLink';
import { normalizeTaxonomy } from '@/lib/taxonomy';
import { btnGhost, Modal } from '../forms/Modal';
import { AddSlot, Chips, headBtn, SourceButton, TitleHead, TitleState } from '../title/TitleHead';

interface Props {
  entry: CatalogEntry;
  /** Карточка, если тайтл уже в библиотеке */
  owned?: MediaItem;
  busy: boolean;
  /** Открыли через «Удиви меня»: можно крутить дальше */
  onAgain?: () => void;
  onAdd: (e: CatalogEntry, s: Status) => void;
  onBegin: (id: string) => void;
  onChange: (next: MediaItem) => void;
  onShow: (item: MediaItem) => void;
  onFranchise: (seed: MediaItem) => void;
  onClose: () => void;
}

/** Тайтл каталога: описание, а рядом — своё состояние или «Добавить в». Само ничего не сохраняет. */
export function CatalogModal({ entry: e, owned, busy, onAgain, onAdd, onBegin, onChange, onShow, onFranchise, onClose }: Props) {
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
  // У сериалов все сезоны и так внутри карточки, у остальных кнопка нужна, только если есть с чем связать
  const linked = !!e.franchise || !!full?.universe;
  return (
    <Modal
      title={CATEGORIES[e.category].label}
      onClose={onClose}
      footer={onAgain && <button type="button" onClick={onAgain} className={`${btnGhost} btn-white inline-flex items-center gap-1.5`}><Shuffle size={15} />Удиви ещё раз</button>}
    >
      <TitleHead poster={{ id: e.key, title: e.title, category: e.category, posterUrl: e.posterUrl }}>
        <div>
          <div className="text-[17px] font-semibold leading-snug">{e.title}</div>
          {e.originalTitle && e.originalTitle !== e.title && <div className="mt-0.5 text-[13px] text-muted">{e.originalTitle}</div>}
        </div>
        <div className="tnum text-[13px]">{facts}</div>
        <Chips {...tx} />
        {owned ? <TitleState item={owned} onBegin={onBegin} onChange={onChange} /> : <AddSlot category={e.category} title={e.title} busy={busy} onPick={(s) => onAdd(e, s)} />}
      </TitleHead>
      {!full && !failed && <div role="status" className="flex items-center gap-2 text-[13px] text-muted"><Loader2 size={15} className="animate-spin" />Загружаю описание.</div>}
      {failed && <div role="alert" className="flex items-center gap-3 text-[13px] text-muted">Каталог не ответил, описания пока нет.<button type="button" onClick={() => setAttempt((n) => n + 1)} className="text-accent">Повторить</button></div>}
      {full && <p className="whitespace-pre-line text-[14px] leading-relaxed">{full.description ?? <span className="text-muted">Описания в каталоге пока нет.</span>}</p>}
      <div className="flex flex-wrap gap-2">
        {owned && <button type="button" onClick={() => onShow(owned)} className={headBtn}><Library size={14} />Показать в библиотеке</button>}
        {linked && <button type="button" onClick={() => onFranchise(owned ?? itemFromCatalog(e, full ?? e, 'planned'))} className={headBtn}><ListOrdered size={14} />Вся франшиза</button>}
        <SourceButton link={owned ? itemSource(owned) : sourceLink(e.url)} />
      </div>
    </Modal>
  );
}
