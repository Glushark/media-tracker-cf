import type { CSSProperties } from 'react';
import { ChevronRight } from 'lucide-react';
import type { Status } from '@/types/media';
import type { NewsApi } from '@/hooks/useNews';
import { STATUSES } from '@/lib/constants';
import { partCategory, partWhen, type FamilyRow, type Part } from '@/lib/news';
import { AddMenu } from '../catalog/AddMenu';
import { Score } from '../title/Score';

const status = (r: FamilyRow) => (r.status ? { label: r.status === 'completed' && !r.text ? 'Просмотрено' : r.status === 'completed' ? 'Прочитано' : STATUSES[r.status].label, color: STATUSES[r.status].color }
  : { label: r.skipped ? 'Не интересно' : 'Нет в списке', color: 'var(--muted)' });

/** Коротко, чтобы строка не росла: «1 января 2024» вместо «Вышло 1 января 2024 г.» */
const when = (p: Part) => partWhen(p).replace(/^Вышло /, '').replace(/ г\.$/, '');

/** Сколько просмотрено и какая у вас средняя оценка. */
export function FamilyStats({ rows }: { rows: FamilyRow[] }) {
  const story = rows.filter((r) => !r.text);
  const done = story.filter((r) => r.status === 'completed').length;
  // Одна карточка может закрывать несколько сезонов: её общую оценку считаем один раз
  const scores = [...new Map(rows.filter((r) => r.score != null).map((r) => [r.scoreKey, r.score as number])).values()];
  const average = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
  return (
    <div className="tnum flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
      <span>Просмотрено {done} из {story.length}</span>
      {average != null && <span className="inline-flex items-center gap-1.5">Ваша средняя оценка <Score value={average} size="sm" /></span>}
    </div>
  );
}

interface Props {
  rows: FamilyRow[];
  api: NewsApi;
  /** Строка, с которой пришли, и что про неё написать, если её нет в списке */
  here: string;
  hereLabel?: string;
  onAdd: (p: Part, s: Status) => void;
  onShow: (r: FamilyRow) => void;
}

/** Франшиза по порядку выхода с вашими статусами и оценками. Строки и пилюли справа одного размера при любом статусе. */
export function FamilyList({ rows, api, here: hereKey, hereLabel, onAdd, onShow }: Props) {
  return (
    <ul className="flex flex-col gap-1">
      {rows.map((r) => {
        const s = status(r);
        const here = r.key === hereKey;
        const label = here && !r.status && hereLabel ? hereLabel : s.label;
        return (
          <li key={r.key} aria-current={here || undefined} className={`relative flex h-[66px] items-center gap-2.5 rounded-lg border px-3 transition-colors hover:border-accent ${here ? 'border-accent bg-surface2' : 'border-line'}`}>
            <div className={`min-w-0 flex-1 ${r.status || here ? '' : 'opacity-60'}`}>
              <button type="button" aria-haspopup="dialog" title={r.title} onClick={() => onShow(r)} className="block w-full text-left text-[13.5px] font-semibold leading-[17px]"><span className="absolute inset-0 z-[1]" aria-hidden="true" /><span className="line-clamp-2">{r.title}</span></button>
              <div className="tnum truncate text-[12px] text-muted">{[r.kind, r.part ? when(r.part) : r.year].filter(Boolean).join(' · ')}</div>
            </div>
            {r.score != null && <Score value={r.score} size="sm" />}
            <div className="relative z-[2] w-[124px] shrink-0 has-[[role=menu]]:z-30 sm:w-[140px]">
              {!r.status && !(here && hereLabel) && r.part
                ? <AddMenu look="row" category={partCategory(r.part)} title={r.title} busy={api.busy.has(r.key)} onPick={(x) => onAdd(r.part as Part, x)} />
                : <div className="led-pill pointer-events-none flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-[12px] font-semibold" style={{ '--led': s.color } as CSSProperties}><span className="led h-1.5 w-1.5 rounded-full" />{label}</div>}
            </div>
            <ChevronRight size={16} className="hidden shrink-0 text-muted sm:block" aria-hidden="true" />
          </li>
        );
      })}
    </ul>
  );
}
