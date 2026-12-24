import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { BookOpen, Clock, Film, Star } from 'lucide-react';
import type { Category, MediaItem } from '@/types/media';
import { CATEGORIES, CATEGORY_KEYS, STATUSES, STATUS_KEYS } from '@/lib/constants';
import { fmtHours, progressText } from '@/lib/progress';
import { computeStats } from '@/lib/stats';
import type { NewsApi } from '@/hooks/useNews';
import { News } from './News';
import { Habits } from './Habits';
import { ActionLink } from '../title/ActionLink';
import { Poster } from '../title/Poster';
import { ProgressBar } from '../title/ProgressBar';
import { Score } from '../title/Score';
import { StepButtons } from '../title/StepButtons';

function Stat({ label, value, sub, icon }: { label: string; value: ReactNode; sub?: string; icon: ReactNode }) {
  return (
    <div className="neon min-w-0 rounded-xl border p-4">
      <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-muted">{icon}{label}</div>
      <div className="tnum mt-2 font-display text-[26px] leading-none">{value}</div>
      {sub && <div className="mt-1.5 text-[12px] text-muted">{sub}</div>}
    </div>
  );
}

function BarRow({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  return (
    <div className="flex items-center gap-3 text-[13px]">
      <div className="w-[116px] shrink-0 truncate text-muted">{label}</div>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full" style={{ background: 'color-mix(in srgb, var(--fg) 8%, transparent)' }}>
        <div className="bar h-full rounded-full" style={{ width: `${max ? (value / max) * 100 : 0}%`, background: color }} />
      </div>
      <div className="tnum w-10 text-right">{value}</div>
    </div>
  );
}

const neon = (hue: number, l = 62) => `hsl(${hue} 100% ${l}%)`;
const TAB_KEY = 'mediatracker.dashTab';
type Tab = Category | 'all';

function loadTab(): Tab {
  try {
    const v = localStorage.getItem(TAB_KEY);
    if (v && (v === 'all' || v in CATEGORIES)) return v as Tab;
  } catch { /* хранилище недоступно */ }
  return 'all';
}

const CONTINUE_LIMIT = 4;

/** Блок по одной категории: всего тайтлов и разбивка по статусам, цвет неона свой у каждой категории. */
function CategoryBlock({ cat, items, active, onPick }: { cat: Category; items: MediaItem[]; active: boolean; onPick: () => void }) {
  const count = (f: (i: MediaItem) => boolean) => items.filter(f).length;
  const rows: [string, number, string][] = [
    ['В процессе', count((i) => i.status === 'in_progress'), STATUSES.in_progress.color],
    [STATUSES.planned.label, count((i) => i.status === 'planned'), STATUSES.planned.color],
    ['Заброшено', count((i) => i.status === 'dropped'), STATUSES.dropped.color],
    ['Завершено', count((i) => i.status === 'completed'), STATUSES.completed.color],
    ['Избранных', count((i) => !!i.favorite), 'var(--s-dropped)'],
  ];
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={active}
      className={`neon press flex min-w-0 flex-col gap-3 rounded-xl border p-4 text-left ${active ? 'neon-on' : ''}`}
    >
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="glow-text truncate font-display text-[30px] uppercase leading-none tracking-wide">{CATEGORIES[cat].label}</div>
        </div>
        <div className="glow-text tnum font-display text-[30px] leading-none">{items.length}</div>
      </div>
      <ul className="flex flex-col gap-1.5">
        {rows.map(([label, n, color]) => (
          <li key={label} className="flex items-center gap-2 text-[13px]">
            <span className="led h-1.5 w-1.5 shrink-0 rounded-full" style={{ '--led': color } as CSSProperties} />
            <span className="flex-1 truncate text-muted">{label}</span>
            <span className="tnum font-semibold">{n}</span>
          </li>
        ))}
      </ul>
    </button>
  );
}

interface Props {
  items: MediaItem[];
  news: NewsApi;
  onStep: (id: string, dir: 1 | -1) => void;
  onBegin: (id: string) => void;
  onOpenLibrary: () => void;
  onOpen: (item: MediaItem) => void;
}

export function Dashboard({ items, news, onStep, onBegin, onOpenLibrary, onOpen }: Props) {
  const [tab, setTabState] = useState<Tab>(loadTab);
  const setTab = (t: Tab) => {
    setTabState(t);
    try { localStorage.setItem(TAB_KEY, t); } catch { /* не критично */ }
  };

  const scope = useMemo(() => (tab === 'all' ? items : items.filter((i) => i.category === tab)), [items, tab]);
  const byCat = useMemo(() => Object.fromEntries(CATEGORY_KEYS.map((k) => [k, items.filter((i) => i.category === k)])) as Record<Category, MediaItem[]>, [items]);
  const st = useMemo(() => computeStats(scope), [scope]);
  const inProgress = useMemo(() => scope.filter((i) => i.status === 'in_progress').sort((a, b) => b.updatedAt - a.updatedAt), [scope]);
  const maxCat = Math.max(1, ...Object.values(st.byCategory));
  const maxStatus = Math.max(1, ...Object.values(st.byStatus));
  const maxHist = Math.max(1, ...st.histogram);
  const scopeLabel = tab === 'all' ? 'Все категории' : CATEGORIES[tab].label;

  const tabCls = (active: boolean) =>
    `neon neon-sm press h-9 shrink-0 rounded-full border px-4 text-[13px] font-semibold ${active ? 'neon-on' : 'text-muted'}`;

  return (
    <div className="fade-in flex flex-col gap-6">
      <div className="noscroll -mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Категория">
        <button role="tab" aria-selected={tab === 'all'} className={tabCls(tab === 'all')} onClick={() => setTab('all')}>Все</button>
        {CATEGORY_KEYS.map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tabCls(tab === k)} onClick={() => setTab(k)}>
            {CATEGORIES[k].label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Тайтлов" value={scope.length} sub={`${st.byStatus.completed} завершено`} icon={<Film size={14} />} />
        <Stat label="В процессе" value={st.byStatus.in_progress} sub={`${st.byStatus.planned} запланировано`} icon={<BookOpen size={14} />} />
        <Stat label="Средний балл" value={st.average ? st.average.toFixed(2) : '—'} sub={`по ${st.scored} оценкам`} icon={<Star size={14} />} />
        <Stat label="Потрачено" value={fmtHours(st.minutes)} sub="оценка по длительности" icon={<Clock size={14} />} />
      </div>

      <News api={news} items={items} tab={tab} onOpen={onOpen} />

      <section>
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-display text-[15px]">Разделы</h2>
          {tab !== 'all' && <button className="text-[13px] text-accent" onClick={() => setTab('all')}>Показать все</button>}
        </div>
        <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2 xl:grid-cols-3">
          {CATEGORY_KEYS.map((k) => <CategoryBlock key={k} cat={k} items={byCat[k]} active={tab === k} onPick={() => setTab(tab === k ? 'all' : k)} />)}
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="font-display text-[15px]">Продолжить <span className="font-sans text-[13px] font-normal text-muted">· {scopeLabel}</span></h2>
          <button className="shrink-0 text-[13px] text-accent" onClick={onOpenLibrary}>
            {inProgress.length > CONTINUE_LIMIT ? `Ещё ${inProgress.length - CONTINUE_LIMIT} в библиотеке →` : 'Вся библиотека →'}
          </button>
        </div>
        {inProgress.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line p-8 text-center text-muted">Пока ничего не идёт. Добавьте тайтл или переведите его в «В процессе».</div>
        ) : (
          <div className="grid items-stretch gap-4 sm:grid-cols-2">
            {inProgress.slice(0, CONTINUE_LIMIT).map((i) => (
              <div key={i.id} className="neon flex min-w-0 items-stretch gap-[14px] rounded-2xl border p-[14px]">
                <div className="w-[112px] shrink-0"><Poster item={i} fill /></div>
                <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
                  <div className="relative">
                    <div className="glow-text line-clamp-2 pr-12 font-semibold leading-[1.3]">{i.title}</div>
                    <div className="mt-1.5 truncate text-[12px] text-muted">{CATEGORIES[i.category].short} • {progressText(i)}</div>
                    <div className="absolute right-0 top-0"><Score value={i.score} size="sm" /></div>
                  </div>
                  <div className="flex flex-col">
                    <ProgressBar item={i} h={4} />
                    <div className="mt-[10px] flex flex-col gap-2">
                      <ActionLink item={i} onBegin={onBegin} wide />
                      <StepButtons item={i} onStep={onStep} labeled />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <Habits items={scope} />

      <div className={`grid gap-3 ${tab === 'all' ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}>
        {tab === 'all' && (
          <section className="neon flex flex-col gap-3 rounded-xl border p-4">
            <h2 className="font-display text-[15px]">По категориям</h2>
            {CATEGORY_KEYS.map((k) => (
              <BarRow key={k} label={CATEGORIES[k].short} value={st.byCategory[k]} max={maxCat} color={neon(CATEGORIES[k].hue)} />
            ))}
          </section>
        )}
        <section className="neon flex flex-col gap-3 rounded-xl border p-4">
          <h2 className="font-display text-[15px]">По статусам</h2>
          {STATUS_KEYS.map((k) => (
            <BarRow key={k} label={STATUSES[k].label} value={st.byStatus[k]} max={maxStatus} color={STATUSES[k].color} />
          ))}
        </section>
        <section className="neon flex flex-col gap-3 rounded-xl border p-4">
          <h2 className="font-display text-[15px]">Распределение оценок</h2>
          <div className="flex h-32 items-end gap-1.5">
            {st.histogram.map((v, k) => (
              <div key={k} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="tnum text-[11px] text-muted">{v || ''}</span>
                <div className="bar w-full rounded-t" style={{ height: `${(v / maxHist) * 100}%`, minHeight: v ? 4 : 2, background: v ? 'var(--accent)' : 'var(--line)', boxShadow: v ? '0 0 10px -2px var(--glow)' : undefined }} />
                <span className="tnum text-[11px] text-muted">{k + 1}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
