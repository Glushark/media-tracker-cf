import { useMemo, useState } from 'react';
import type { MediaItem } from '@/types/media';
import { fmtHours } from '@/lib/progress';
import { genreStats, monthStats, type MonthStat } from '@/lib/stats';
import { Score } from '../title/Score';

const LIMIT = 8;
const date = (m: string) => new Date(`${m}-01T12:00:00`);
const short = (m: string) => date(m).toLocaleDateString('ru', { month: 'short' }).replace('.', '');
const full = (m: string) => date(m).toLocaleDateString('ru', { month: 'long', year: 'numeric' }).replace(/ г\.$/, '');

function Months({ list }: { list: MonthStat[] }) {
  const max = Math.max(1, ...list.map((m) => m.minutes));
  const best = list.reduce((a, b) => (b.minutes > a.minutes ? b : a));
  return (
    <>
      <div className="text-[13px] text-muted">Лучший месяц: <span className="font-semibold text-fg">{full(best.month)}</span>, <span className="tnum">{fmtHours(best.minutes)}</span></div>
      <div className="flex h-40 items-end gap-1.5">
        {list.map((m) => (
          <div key={m.month} title={`${full(m.month)}: ${fmtHours(m.minutes)}`} className="flex h-full min-w-0 max-w-[72px] flex-1 flex-col items-center justify-end gap-1">
            <span className="tnum whitespace-nowrap text-[11px] text-muted">{m.minutes ? fmtHours(m.minutes) : ''}</span>
            <div className="bar w-full rounded-t" style={{ height: `${(m.minutes / max) * 100}%`, minHeight: m.minutes ? 4 : 2, background: m.minutes ? (m === best ? 'var(--accent)' : 'color-mix(in srgb, var(--accent) 45%, transparent)') : 'var(--line)' }} />
            <span className="text-[11px] text-muted">{short(m.month)}</span>
          </div>
        ))}
      </div>
    </>
  );
}

/** Привычки: часы по месяцам и жанры, которые вы смотрите чаще всего. */
export function Habits({ items }: { items: MediaItem[] }) {
  const months = useMemo(() => monthStats(items), [items]);
  const { genres, without } = useMemo(() => genreStats(items), [items]);
  const [all, setAll] = useState(false);
  const max = Math.max(1, genres[0]?.titles ?? 0);
  const card = 'neon flex min-w-0 flex-col gap-3 rounded-xl border p-4';
  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      <section className={card}>
        <h2 className="font-display text-[15px]">По месяцам</h2>
        {months.length ? <Months list={months} /> : <div className="text-[13px] text-muted">Отметьте серию кнопкой «+1», и здесь появится первый месяц.</div>}
        <div className="text-[12px] text-muted">Считается то, что отмечено кнопкой «+», и то, что завершено с датой. Старые записи без дат сюда не входят.</div>
      </section>
      <section className={card}>
        <h2 className="font-display text-[15px]">Любимые жанры</h2>
        {genres.length === 0 && <div className="text-[13px] text-muted">У просмотренного пока не указаны жанры.</div>}
        <ul className="flex flex-col gap-2">
          {(all ? genres : genres.slice(0, LIMIT)).map((g) => (
            <li key={g.genre} className="flex items-center gap-3 text-[13px]">
              <span className="w-[124px] shrink-0 truncate text-muted" title={g.genre}>{g.genre}</span>
              <span className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full" style={{ background: 'color-mix(in srgb, var(--fg) 8%, transparent)' }}>
                <span className="bar block h-full rounded-full bg-accent" style={{ width: `${(g.titles / max) * 100}%` }} />
              </span>
              <span className="tnum w-8 text-right">{g.titles}</span>
              <span className="w-10 text-right" title="Средняя оценка">{g.average != null && <Score value={g.average} size="sm" />}</span>
            </li>
          ))}
        </ul>
        {genres.length > LIMIT && <button type="button" onClick={() => setAll((v) => !v)} className="self-start text-[13px] text-accent">{all ? 'Свернуть' : `Показать ещё ${genres.length - LIMIT}`}</button>}
        {without > 0 && <div className="text-[12px] text-muted">Ещё без жанров: {without}. Они подтянутся при следующем обновлении.</div>}
      </section>
    </div>
  );
}
