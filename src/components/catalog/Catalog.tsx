import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Shuffle } from 'lucide-react';
import type { MediaItem, Status } from '@/types/media';
import type { NewsApi } from '@/hooks/useNews';
import { CATALOG_SORTS, CATALOG_TYPES, catalogDetail, catalogPage, genresFor, itemFromCatalog, ownedIndex, surprise, YEAR_OPTIONS, type CatalogEntry, type CatalogQuery, type CatalogSort, type CatalogType } from '@/lib/catalog';
import { CATEGORIES, STATUSES } from '@/lib/constants';
import { isAbort } from '@/providers/types';
import { Chronology } from '../dashboard/Chronology';
import { readAdult } from '../forms/TitleModal';
import { restoreItem, setItemStatus } from '@/lib/progress';
import { statusWord } from './AddMenu';
import { CatalogCard } from './CatalogCard';
import { CatalogModal } from './CatalogModal';
import { ChainDefs } from './Chains';

const KEY = 'mediatracker.catalog';
const START: CatalogQuery & { hide: boolean } = { type: 'anime', genre: 'all', years: '2020-', sort: 'popular', hide: false };
type View = typeof START;

function readView(): View {
  try {
    const v = { ...START, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<View>) };
    if (CATALOG_TYPES.includes(v.type) && v.sort in CATALOG_SORTS && YEAR_OPTIONS.some(([k]) => k === v.years)) return v;
  } catch { /* испорчено: начинаем с начала */ }
  return START;
}

interface Feed { of: string; entries: CatalogEntry[]; page: number; more: boolean }
/** Лента живёт до закрытия вкладки: вернулись из библиотеки — каталог на том же месте. */
let kept: Feed | null = null;
const idOf = (v: View, adult: boolean) => [v.type, v.genre, v.years, v.sort, adult].join('|');
/** Пауза между страницами: у Shikimori лимит запросов в минуту */
const GAP = 700;
/** За сколько пикселей до конца ленты брать следующую страницу */
const AHEAD = 1200;

const select = 'neon-field h-10 min-w-0 rounded-lg border px-2.5 text-[13px] text-fg';

interface Props {
  items: MediaItem[];
  onSave: (item: MediaItem) => void;
  onRemove: (id: string) => void;
  onOpen: (item: MediaItem) => void;
  onBegin: (id: string) => void;
  /** Перейти в библиотеку к этому тайтлу */
  onShow: (item: MediaItem) => void;
  api: NewsApi;
}

export function Catalog({ items, onSave, onRemove, onOpen, onBegin, onShow, api }: Props) {
  const [view, setView] = useState<View>(readView);
  const [adult] = useState(readAdult);
  const of = idOf(view, adult);
  const [feed, setFeed] = useState<Feed>(() => (kept?.of === of ? kept : { of, entries: [], page: 0, more: true }));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<{ entry: CatalogEntry; again: boolean } | null>(null);
  const [franchise, setFranchise] = useState<MediaItem | null>(null);
  const [rolling, setRolling] = useState(false);
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [note, setNote] = useState<{ text: string; undo?: () => void } | null>(null);

  const set = (patch: Partial<View>) => {
    const next = { ...view, ...patch };
    // Жанр есть не у каждого вида: «Вампиры» остаются у аниме и манги, но не у фильмов
    if (patch.type) { const g = genresFor(next.type); if (![...g.genres, ...g.themes].includes(next.genre)) next.genre = 'all'; }
    setView(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* не критично */ }
  };

  // Смена фильтров начинает ленту заново
  useEffect(() => {
    setError('');
    setFeed((f) => (f.of === of ? f : { of, entries: [], page: 0, more: true }));
  }, [of]);
  useEffect(() => { if (feed.page > 0) kept = feed; }, [feed]);

  const last = useRef(0);
  const query = useRef(view);
  query.current = view;
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), [of]);

  const load = useCallback(async (from: Feed) => {
    const mine = new AbortController();
    ctrl.current?.abort();
    ctrl.current = mine;
    setLoading(true);
    setError('');
    try {
      const pause = last.current + GAP - Date.now();
      if (pause > 0) await new Promise((r) => setTimeout(r, pause));
      if (mine.signal.aborted) return;
      const page = await catalogPage(query.current, from.page + 1, adult, mine.signal);
      if (mine.signal.aborted) return;
      setFeed((f) => {
        if (f.of !== from.of || f.page !== from.page) return f;
        // Пока листали, порядок в каталоге мог сдвинуться: повторы пропускаем
        const seen = new Set(f.entries.map((e) => e.key));
        return { of: f.of, page: f.page + 1, more: page.more, entries: [...f.entries, ...page.entries.filter((e) => !seen.has(e.key))] };
      });
    } catch (e) {
      if (!isAbort(e) && !mine.signal.aborted) setError(e instanceof Error ? e.message : 'Каталог не ответил.');
    } finally {
      last.current = Date.now();
      if (ctrl.current === mine) setLoading(false);
    }
  }, [adult]);

  const owned = useMemo(() => ownedIndex(items), [items]);
  const rows = useMemo(() => feed.entries.map((entry) => ({ entry, item: owned(entry) })), [feed.entries, owned]);
  const shown = view.hide ? rows.filter((r) => !r.item || fresh.has(r.entry.key)) : rows;

  const sentinel = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(0);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(([x]) => { if (x.isIntersecting) setNear((n) => n + 1); }, { rootMargin: `${AHEAD}px` });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  // Конец ленты рядом — берём следующую страницу. Если всё на странице скрыто, сразу идём дальше
  useEffect(() => {
    if (feed.of !== of || !feed.more || loading || error) return;
    // Меряем сами: сигнал наблюдателя опаздывает, а в свёрнутом окне не приходит, и лента листала бы себя без конца
    const top = sentinel.current?.getBoundingClientRect().top ?? Infinity;
    if (top < window.innerHeight + AHEAD) void load(feed);
  }, [near, feed, of, loading, error, load]);

  const add = useCallback(async (e: CatalogEntry, status: Status) => {
    setBusy((b) => new Set(b).add(e.key));
    setNote(null);
    try {
      // Описание и жанры желательны, но без них карточка тоже полезна. Сезоны сериала нужны точно
      const full = await catalogDetail(e).catch((err: unknown) => { if (e.category === 'series' || e.category === 'drama') throw err; return e; });
      const item = itemFromCatalog(e, full, status);
      setFresh((f) => new Set(f).add(e.key));
      onSave(item);
      setNote({ text: `«${e.title}» · ${statusWord(status, e.category).toLowerCase()}`, undo: () => onRemove(item.id) });
    } catch {
      setNote({ text: `Не получилось добавить «${e.title}»: каталог не ответил. Попробуй ещё раз.` });
    } finally {
      setBusy((b) => { const x = new Set(b); x.delete(e.key); return x; });
    }
  }, [onSave, onRemove]);

  /** Статус своего тайтла, сменённый прямо на карточке. */
  const change = useCallback((was: MediaItem, status: Status) => {
    const next = setItemStatus(was, status);
    onSave(next);
    setNote({ text: `«${was.title}» · ${STATUSES[status].label.toLowerCase()}`, undo: () => onSave(restoreItem(was, next)) });
  }, [onSave]);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 7000); return () => clearTimeout(t); }, [note]);

  const ownedRef = useRef(owned);
  ownedRef.current = owned;
  const openEntry = useCallback((entry: CatalogEntry) => setOpen({ entry, again: false }), []);
  const closeFranchise = useCallback(() => setFranchise(null), []);

  const roll = async () => {
    setRolling(true);
    setNote(null);
    try {
      const entry = await surprise(view, adult, (e) => !!ownedRef.current(e) || e.key === open?.entry.key);
      if (entry) setOpen({ entry, again: true });
      else setNote({ text: 'С такими фильтрами удивить нечем: попробуй другой год или жанр.' });
    } catch (e) {
      setNote({ text: e instanceof Error ? e.message : 'Каталог не ответил.' });
    } finally {
      setRolling(false);
    }
  };
  const close = useCallback(() => setOpen(null), []);

  const g = genresFor(view.type);
  return (
    <div className="flex flex-col gap-3" data-no-comet>
      <ChainDefs />
      <div className="noscroll -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5" role="group" aria-label="Вид">
        {CATALOG_TYPES.map((t: CatalogType) => (
          <button key={t} aria-pressed={view.type === t} onClick={() => set({ type: t })} className={`neon neon-sm press h-9 shrink-0 whitespace-nowrap rounded-full border px-4 text-[13px] font-medium ${view.type === t ? 'neon-on' : 'text-muted'}`}>{CATEGORIES[t].label}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
        <select id="c-genre" aria-label="Жанр" className={select} value={view.genre} onChange={(e) => set({ genre: e.target.value })}>
          <option value="all">Все жанры</option>
          {g.genres.map((x) => <option key={x}>{x}</option>)}
          {g.themes.length > 0 && <optgroup label="Темы">{g.themes.map((x) => <option key={x}>{x}</option>)}</optgroup>}
        </select>
        <select id="c-years" aria-label="Год" className={select} value={view.years} onChange={(e) => set({ years: e.target.value })}>
          {YEAR_OPTIONS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <select id="c-sort" aria-label="Порядок" className={select} value={view.sort} disabled={view.years === 'soon'} onChange={(e) => set({ sort: e.target.value as CatalogSort })}>
          {Object.entries(CATALOG_SORTS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <label className="order-last col-span-2 flex h-8 sm:order-none sm:h-10 cursor-pointer items-center gap-2 px-1 text-[13px]">
          <input type="checkbox" checked={view.hide} onChange={(e) => { setFresh(new Set()); set({ hide: e.target.checked }); }} className="h-4 w-4 accent-[var(--accent)]" />Скрыть добавленные
        </label>
        <button type="button" disabled={rolling} onClick={() => void roll()} className="neon neon-sm neon-btn press inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border px-4 text-[14px] font-semibold sm:order-last sm:ml-auto">
          {rolling && !open ? <Loader2 size={16} className="animate-spin" /> : <Shuffle size={16} />}Удиви меня
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
        {shown.map(({ entry, item }) => <CatalogCard key={entry.key} entry={entry} owned={item} busy={busy.has(entry.key)} fresh={fresh.has(entry.key)} onAdd={add} onStatus={change} onOpen={openEntry} />)}
      </div>

      <div ref={sentinel} className="flex min-h-16 items-center justify-center gap-3 text-[13px] text-muted">
        {error ? <span role="alert">{error} <button type="button" className="ml-1 text-accent" onClick={() => setError('')}>Повторить</button></span>
          : loading ? <span role="status" className="inline-flex items-center gap-2"><Loader2 size={16} className="animate-spin" />{shown.length ? 'Листаю дальше.' : 'Открываю каталог.'}</span>
            : !feed.more && (shown.length ? 'Это всё, что нашлось.' : view.hide && rows.length ? 'Всё из этого списка у тебя уже есть.' : 'Ничего не нашлось. Попробуй другой год или жанр.')}
      </div>

      {open && <CatalogModal entry={open.entry} owned={owned(open.entry)} onBegin={onBegin} onChange={onSave} onShow={onShow} onFranchise={setFranchise} busy={busy.has(open.entry.key)} onAgain={open.again ? () => void roll() : undefined} onAdd={add} onClose={close} />}
      {franchise && <Chronology seed={franchise} items={items} api={api} onOpen={onOpen} onClose={closeFranchise} />}
      {note && (
        <div role="status" className="neon fixed inset-x-4 bottom-24 z-[70] mx-auto flex w-fit max-w-[560px] items-center gap-4 rounded-xl border bg-panel px-4 py-2.5 text-[13px] shadow-lg lg:bottom-6">
          <span className="min-w-0">{note.text}</span>
          {note.undo && <button type="button" className="h-8 shrink-0 font-semibold text-accent" onClick={() => { note.undo?.(); setNote(null); }}>Отменить</button>}
        </div>
      )}
    </div>
  );
}
