import { Plus, X } from 'lucide-react';
import type { NewsApi } from '@/hooks/useNews';
import { STATUSES } from '@/lib/constants';
import { partWhen, type FamilyRow, type NewsItem, type Part } from '@/lib/news';
import { btnGhost, btnMain, Modal } from '../forms/Modal';
import { Score } from '../title/Score';

const status = (r: FamilyRow) => (r.status ? { label: r.status === 'completed' && !r.text ? 'Просмотрено' : r.status === 'completed' ? 'Прочитано' : STATUSES[r.status].label, color: STATUSES[r.status].color }
  : { label: r.skipped ? 'Не интересно' : 'Нет в списке', color: 'var(--muted)' });

/** Откуда взялась рекомендация: вся франшиза по порядку выхода, с вашими статусами и оценками. */
export function Franchise({ news: n, rows, api, onClose }: { news: NewsItem; rows: FamilyRow[]; api: NewsApi; onClose: () => void }) {
  const story = rows.filter((r) => !r.text);
  const done = story.filter((r) => r.status === 'completed').length;
  // Одна карточка может закрывать несколько сезонов: её общую оценку считаем один раз
  const scores = [...new Map(rows.filter((r) => r.score != null).map((r) => [r.scoreKey, r.score as number])).values()];
  const average = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
  const busy = api.busy.has(n.key);
  const canAdd = rows.some((r) => !r.status && r.part && r.key !== n.key);
  return (
    <Modal
      title="Откуда рекомендация"
      onClose={onClose}
      footer={<>
        <button type="button" disabled={busy} onClick={() => void api.accept(n, n.sourceId).then(onClose)} className={`${btnMain} inline-flex items-center gap-1.5`}><Plus size={15} />{busy ? 'Добавляю…' : 'В планы'}</button>
        <button type="button" onClick={() => { api.skip(n, n.sourceId); onClose(); }} className={`${btnGhost} btn-white inline-flex items-center gap-1.5`}><X size={15} />Не интересно</button>
      </>}
    >
      <div className="flex flex-col gap-1">
        <div className="text-[15px] font-semibold leading-snug">{n.title}</div>
        <div className="text-[13px] text-muted">{n.type === 'season' ? 'Следующий сезон того, что вы смотрели' : `Вы досмотрели «${n.sourceTitle}»`}</div>
        <div className="tnum flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
          <span>Просмотрено {done} из {story.length}</span>
          {average != null && <span className="inline-flex items-center gap-1.5">Ваша средняя оценка <Score value={average} size="sm" /></span>}
        </div>
      </div>
      {api.error && <div role="alert" className="text-[13px]" style={{ color: 'var(--s-dropped)' }}>{api.error}</div>}
      {canAdd && <div className="text-[12px] text-muted">Пропустили что-то раньше? Добавьте кнопкой справа.</div>}
      <ul className="flex flex-col gap-1">
        {rows.map((r) => {
          const s = status(r);
          const here = r.key === n.key;
          return (
            <li key={r.key} aria-current={here || undefined} className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${here ? 'border-accent bg-surface2' : 'border-line'} `}>
              <div className={`min-w-0 flex-1 ${r.status || here ? '' : 'opacity-60'}`}>
                <div className="text-[14px] font-semibold leading-snug">{r.title}</div>
                <div className="tnum text-[12px] text-muted">{[r.kind, r.part ? partWhen(r.part) : r.year].filter(Boolean).join(' · ')}</div>
              </div>
              {r.score != null && <Score value={r.score} size="sm" />}
              {!r.status && !here && r.part ? (
                <button type="button" disabled={api.busy.has(r.key)} onClick={() => void api.accept(r.part as Part, n.sourceId)} title={r.skipped ? 'Отмечено «Не интересно»' : undefined} aria-label={`В планы: ${r.title}`} className="neon neon-sm btn-white press inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2.5 text-[12px] font-semibold disabled:opacity-50">
                  <Plus size={14} />{api.busy.has(r.key) ? 'Добавляю…' : 'В планы'}
                </button>
              ) : <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[12px] font-semibold" style={{ color: s.color }}>
                <span className="h-1.5 w-1.5 rounded-full bg-current" />{here ? 'Предлагаю' : s.label}
              </span>}
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
