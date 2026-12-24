import { useCallback, useState } from 'react';
import { X } from 'lucide-react';
import type { MediaItem } from '@/types/media';
import type { NewsApi } from '@/hooks/useNews';
import { partCategory, type FamilyRow, type NewsItem, type Part } from '@/lib/news';
import { btnGhost, Modal } from '../forms/Modal';
import { AddSlot, TitleHead } from '../title/TitleHead';
import { FamilyList, FamilyStats } from './FamilyList';
import { PartCard } from './PartCard';

/** Откуда взялась рекомендация: вся франшиза по порядку выхода, с вашими статусами и оценками. */
export function Franchise({ news: n, rows, items, api, onOpen, onClose }: { news: NewsItem; rows: FamilyRow[]; items: MediaItem[]; api: NewsApi; onOpen: (item: MediaItem) => void; onClose: () => void }) {
  const [part, setPart] = useState<Part | null>(null);
  const closePart = useCallback(() => setPart(null), []);
  // Своё открываем обычной карточкой, а для того, чего в списке нет, показываем сведения из каталога
  const show = (r: FamilyRow) => {
    const own = items.find((i) => i.id === r.itemId);
    if (own) onOpen(own);
    else if (r.part) setPart(r.part);
  };
  const category = partCategory(n, items.find((i) => i.id === n.itemId));
  const busy = api.busy.has(n.key);
  const canAdd = rows.some((r) => !r.status && r.part && r.key !== n.key);
  return (
    <Modal
      title="Откуда рекомендация"
      onClose={onClose}
      footer={<button type="button" onClick={() => { api.skip(n, n.sourceId); onClose(); }} className={`${btnGhost} btn-white inline-flex items-center gap-1.5`}><X size={15} />Не интересно</button>}
    >
      <TitleHead poster={{ id: n.key, title: n.title, category, posterUrl: n.posterUrl }}>
        <div className="text-[17px] font-semibold leading-snug">{n.title}</div>
        <div className="text-[13px] text-muted">{n.type === 'season' ? 'Следующий сезон того, что вы смотрели' : `Вы досмотрели «${n.sourceTitle}»`}</div>
        <FamilyStats rows={rows} />
        <AddSlot category={category} title={n.title} busy={busy} onPick={(s) => void api.accept(n, n.sourceId, undefined, s).then(onClose)} />
        {canAdd && <div className="text-[12px] text-muted">Пропустили что-то раньше? Добавьте прямо из списка.</div>}
      </TitleHead>
      {api.error && <div role="alert" className="text-[13px]" style={{ color: 'var(--s-dropped)' }}>{api.error}</div>}
      <FamilyList rows={rows} api={api} here={n.key} hereLabel="Предлагаю" onAdd={(p, s) => void api.accept(p, n.sourceId, undefined, s)} onShow={show} />
      {part && <PartCard part={part} show={items.find((i) => i.id === part.itemId)} skipped={rows.some((r) => r.key === part.key && r.skipped)} sourceId={n.sourceId} api={api} onAdded={() => { closePart(); if (part.key === n.key) onClose(); }} onSkip={() => { api.skip(part, part.itemId ?? n.sourceId); closePart(); if (part.key === n.key) onClose(); }} onClose={closePart} />}
    </Modal>
  );
}
