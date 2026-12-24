import { memo, useCallback, useState } from 'react';
import type { MediaItem, Status } from '@/types/media';
import type { CatalogEntry } from '@/lib/catalog';
import { CATEGORIES } from '@/lib/constants';
import { possibleStatuses } from '@/lib/progress';
import { Poster } from '../title/Poster';
import { openOnKey } from '../title/GridCard';
import { AddMenu } from './AddMenu';
import { Chains } from './Chains';

/** На телефоне наводить нечем: кнопка всегда под постером. */
const TOUCH = window.matchMedia('(hover: none)').matches;

interface Props {
  entry: CatalogEntry;
  owned?: MediaItem;
  busy: boolean;
  fresh: boolean;
  onAdd: (e: CatalogEntry, s: Status) => void;
  /** Сменить статус тайтла, который уже в библиотеке */
  onStatus: (item: MediaItem, s: Status) => void;
  onOpen: (e: CatalogEntry) => void;
}

function CatalogCardImpl({ entry: e, owned, busy, fresh, onAdd, onStatus, onOpen }: Props) {
  const [menu, setMenu] = useState(false);
  // Цепи падают один раз; когда мышь ушла и вернулась, они уже только вздрагивают
  const [settled, setSettled] = useState(false);
  const act = () => onOpen(e);
  const pick = useCallback((s: Status) => onAdd(e, s), [e, onAdd]);
  const facts = [e.year, e.total && e.category !== 'movie' ? `${e.total} ${CATEGORIES[e.category].unit}` : null].filter(Boolean).join(' · ');
  const acts = owned
    ? <AddMenu look="pill" category={e.category} title={e.title} current={owned.status} options={possibleStatuses(owned)} onPick={(s) => onStatus(owned, s)} onOpenChange={setMenu} />
    : <AddMenu category={e.category} title={e.title} busy={busy} onPick={pick} onOpenChange={setMenu} />;
  return (
    <article
      role="button"
      tabIndex={0}
      aria-label={`Открыть: ${e.title}${owned ? ', уже в библиотеке' : ''}`}
      onClick={act}
      onKeyDown={openOnKey(act)}
      onMouseLeave={() => { if (owned) setSettled(true); }}
      className={`catalog-card poster-card neon fade-in flex cursor-pointer flex-col gap-2 rounded-xl border border-line bg-surface p-2 ${owned ? 'is-owned' : ''} ${menu ? 'z-30' : ''}`}
    >
      <div className="relative">
        <div className="catalog-poster"><Poster bare item={{ id: e.key, title: e.title, category: e.category, posterUrl: e.posterUrl }} /></div>
        {owned
          ? <div className="absolute inset-0 overflow-hidden rounded-lg"><Chains fresh={fresh && !settled} /></div>
          : e.rating > 0 && <span className="tnum absolute right-2 top-2 rounded-md bg-black/60 px-1.5 py-0.5 text-[12px] font-semibold text-white" title="Оценка в каталоге"><span aria-hidden="true" className="text-[#ffc55a]">★</span> {e.rating.toFixed(1)}</span>}
        {!TOUCH && <div className={`catalog-acts on-poster absolute inset-x-0 bottom-0 rounded-b-lg px-2 pb-2 pt-12 ${menu || busy ? 'is-shown' : ''}`}>{acts}</div>}
      </div>
      <div className="flex flex-1 flex-col gap-1 px-1 pb-1">
        <h3 className={`line-clamp-2 text-[14px] font-semibold leading-snug ${owned ? 'opacity-70' : ''}`} title={e.title}>{e.title}</h3>
        <div className="tnum text-[12px] text-muted">{facts}</div>
      </div>
      {TOUCH && acts}
    </article>
  );
}

export const CatalogCard = memo(CatalogCardImpl);
