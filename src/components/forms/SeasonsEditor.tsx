import { ArrowDown, ArrowUp, Check, Plus, Trash2 } from 'lucide-react';
import type { Season, Status } from '@/types/media';
import { STATUSES, STATUS_KEYS } from '@/lib/constants';
import { newId } from '@/lib/progress';
import { inputCls } from './Modal';

interface Props {
  seasons: Season[];
  onChange: (seasons: Season[]) => void;
  unit: string;
}

const small = `${inputCls} h-9 px-2 text-[13px]`;

/** Сезоны тайтла: у каждого свои статус и серии, общий прогресс считается по ним. */
export function SeasonsEditor({ seasons, onChange, unit }: Props) {
  const update = (i: number, patch: Partial<Season>) => onChange(seasons.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= seasons.length) return;
    const next = [...seasons];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  /** Смена статуса сезона тянет за собой серии. Даты не ставятся: в форме чаще отмечают давно просмотренное. */
  const setStatus = (i: number, status: Status) => {
    const s = seasons[i];
    const patch: Partial<Season> = { status };
    if (status === 'completed') {
      if (s.progress.total != null) patch.progress = { ...s.progress, current: s.progress.total };
    } else {
      patch.finishedAt = null;
      if (status === 'planned') patch.progress = { ...s.progress, current: 0 };
    }
    update(i, patch);
  };

  const num = (v: string) => (v === '' ? null : Math.max(0, Number(v) || 0));

  const add = () =>
    onChange([
      ...seasons,
      { id: newId(), title: `Сезон ${seasons.length + 1}`, status: 'planned', progress: { current: 0, total: null }, score: null, year: null, startedAt: null, finishedAt: null },
    ]);

  return (
    <div className="flex flex-col gap-2">
      {seasons.map((s, i) => (
        <div key={s.id} className="flex flex-col gap-2 neon rounded-lg border border-line bg-surface2 p-3">
          <div className="flex items-center gap-2">
            <span className="shrink-0 text-[12px] font-semibold uppercase tracking-wider text-muted">Сезон {i + 1}</span>
            <span className="flex-1" />
            <button
              type="button"
              onClick={() => setStatus(i, s.status === 'completed' ? 'planned' : 'completed')}
              aria-pressed={s.status === 'completed'}
              className={`press inline-flex h-8 items-center gap-1 rounded-md border px-2 text-[12px] font-semibold ${s.status === 'completed' ? 'border-accent text-accent' : 'border-line text-muted'}`}
            >
              <Check size={14} />{s.status === 'completed' ? 'Завершён' : 'Завершить'}
            </button>
            <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Поднять сезон" className="press grid h-8 w-8 place-items-center rounded-md text-muted disabled:opacity-30"><ArrowUp size={15} /></button>
            <button type="button" onClick={() => move(i, 1)} disabled={i === seasons.length - 1} aria-label="Опустить сезон" className="press grid h-8 w-8 place-items-center rounded-md text-muted disabled:opacity-30"><ArrowDown size={15} /></button>
            <button type="button" onClick={() => onChange(seasons.filter((_, k) => k !== i))} aria-label="Удалить сезон" className="press grid h-8 w-8 place-items-center rounded-md text-muted"><Trash2 size={15} /></button>
          </div>
          <input className={small} value={s.title} onChange={(e) => update(i, { title: e.target.value })} aria-label={`Название сезона ${i + 1}`} placeholder="Название сезона" />
          <div className="grid grid-cols-[1fr_72px_72px] gap-2">
            <select className={small} value={s.status} onChange={(e) => setStatus(i, e.target.value as Status)} aria-label={`Статус сезона ${i + 1}`}>
              {STATUS_KEYS.map((k) => <option key={k} value={k}>{STATUSES[k].label}</option>)}
            </select>
            <input className={`${small} tnum`} type="number" min="0" value={s.progress.current} onChange={(e) => update(i, { progress: { ...s.progress, current: num(e.target.value) ?? 0 } })} aria-label={`Просмотрено в сезоне ${i + 1}, ${unit}`} />
            <input className={`${small} tnum`} type="number" min="0" value={s.progress.total ?? ''} onChange={(e) => update(i, { progress: { ...s.progress, total: num(e.target.value) } })} aria-label={`Всего в сезоне ${i + 1}, ${unit}`} placeholder="всего" />
          </div>
        </div>
      ))}
      <div className="flex items-center gap-3">
        <button type="button" onClick={add} className="press inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface2 px-3 text-[13px] font-semibold"><Plus size={15} />Добавить сезон</button>
        <span className="text-[12px] text-muted">В полях справа: просмотрено и всего, {unit}</span>
      </div>
    </div>
  );
}
