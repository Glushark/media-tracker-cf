import { useState, type ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import type { MediaItem, Status } from '@/types/media';
import type { SourceLink } from '@/lib/sourceLink';
import { STATUSES } from '@/lib/constants';
import { percent, possibleStatuses, progressText, setItemStatus } from '@/lib/progress';
import { AddMenu } from '../catalog/AddMenu';
import { ActionLink } from './ActionLink';
import { Poster } from './Poster';

/** Небольшая кнопка под сведениями: источник, франшиза, библиотека. */
export const headBtn = 'neon neon-sm btn-white press inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-[13px] font-semibold';

export function SourceButton({ link }: { link: SourceLink | null }) {
  return link && <a href={link.url} target="_blank" rel="noopener noreferrer" className={headBtn}><ExternalLink size={14} />{link.label}</a>;
}

/** Своё состояние тайтла, как на карточке библиотеки. Нажатие на статус меняет его сразу, без формы, и это можно вернуть. */
export function TitleState({ item, onBegin, onChange }: { item: MediaItem; onBegin: (id: string) => void; onChange: (next: MediaItem) => void }) {
  const p = percent(item);
  const [last, setLast] = useState<{ was: MediaItem; at: number } | null>(null);
  const pick = (s: Status) => {
    const next = setItemStatus(item, s);
    setLast({ was: item, at: next.updatedAt });
    onChange(next);
  };
  const undo = (was: MediaItem) => {
    const now = Date.now();
    // Серий стало меньше: иначе MAZKODI снова отметил бы их по своей истории
    onChange({ ...was, updatedAt: now, ...(was.progress.current < item.progress.current ? { watchedAfter: now } : {}) });
    setLast(null);
  };
  return (
    <div className="flex w-full max-w-[260px] flex-col gap-1.5">
      <div className="tnum flex items-center justify-between gap-2 text-[12px]">
        <span className="truncate">{progressText(item)}{item.year ? ` · ${item.year}` : ''}</span>
        <span>{p != null ? `${p}%` : ''}</span>
      </div>
      <AddMenu look="pill" category={item.category} title={item.title} current={item.status} options={possibleStatuses(item)} onPick={pick} />
      <ActionLink item={item} onBegin={onBegin} />
      {/* Пока карточку не поменяло что-то ещё */}
      {last && last.at === item.updatedAt && <div className="text-[12px] text-muted">Было: {STATUSES[last.was.status].label.toLowerCase()}. <button type="button" onClick={() => undo(last.was)} className="font-semibold text-accent">Вернуть</button></div>}
    </div>
  );
}

/** Место под «Добавить в» в окне: там же, где у своих тайтлов статус. */
export function AddSlot(props: { category: MediaItem['category']; title: string; busy: boolean; onPick: (s: Status) => void }) {
  return <div className="w-full max-w-[260px]"><AddMenu look="pill" {...props} /></div>;
}

/** Верх любого окна тайтла: постер слева, остальное справа. Одинаково в каталоге, новинках и карточке. */
export function TitleHead({ poster, children }: { poster: Pick<MediaItem, 'id' | 'title' | 'category' | 'posterUrl'>; children: ReactNode }) {
  return (
    <div className="flex gap-4">
      <div className="w-[120px] shrink-0 self-start sm:w-[180px]"><Poster key={poster.posterUrl} bare item={poster} /></div>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2.5">{children}</div>
    </div>
  );
}

const chip = 'rounded-full border px-2.5 py-0.5 text-[12px]';
export function Chips({ genres, tags }: { genres: string[]; tags: string[] }) {
  if (!genres.length && !tags.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {genres.map((g) => <span key={g} className={`${chip} border-accent`}>{g}</span>)}
      {tags.map((t) => <span key={t} className={`${chip} border-line text-muted`}>{t}</span>)}
    </div>
  );
}
