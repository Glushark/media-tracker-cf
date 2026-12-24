import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, CheckSquare, Eye, EyeOff, LayoutGrid, List, Orbit, Plus, Search, Trash2, X } from 'lucide-react';
import type { Category, Release, MediaItem, SortKey } from '@/types/media';
import { useFilters } from '@/hooks/useFilters';
import { CATEGORIES, CATEGORY_KEYS, RELEASES, RELEASE_KEYS, SORTS, STATUSES, STATUS_KEYS } from '@/lib/constants';
import { listUniverses, readUniverseSort, saveUniverseSort, type UniverseSort } from '@/lib/universe';
import { similarTitles } from '@/lib/similar';
import type { NewsApi } from '@/hooks/useNews';
import type { MissingPart } from '@/hooks/useRelated';
import { Universes } from './Universes';
import { UniverseView } from './UniverseView';
import { GridCard } from '../title/GridCard';
import { LIST_COLS, ListRow } from '../title/ListRow';

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`neon neon-sm press h-8 shrink-0 whitespace-nowrap rounded-full border px-3 text-[13px] font-medium ${
        active ? 'neon-on' : 'text-muted'
      }`}
    >
      {children}
    </button>
  );
}

/** Сколько карточек рисуется сразу; остальные подгружаются при прокрутке (1000+ карточек разом тормозили страницу). */
const PAGE = 60;

const select = 'neon-field h-9 rounded-md border px-2 text-[13px] text-fg';

/** Куда привести в библиотеке: ко вселенной или к тайтлу. */
export interface Jump { universe?: string; title?: string; at: number }

interface Props {
  items: MediaItem[];
  onStep: (id: string, dir: 1 | -1) => void;
  onBegin: (id: string) => void;
  onFavorite: (id: string) => void;
  onOpen: (item: MediaItem) => void;
  /** Форма нового тайтла с готовым названием */
  onAdd: (title: string, category?: Category) => void;
  onDeleteMany: (ids: string[]) => void;
  onUniverse: (ids: string[], name: string) => void;
  news: NewsApi;
  /** Открыть эту вселенную или найти этот тайтл (переход из другого места). at отличает повторные переходы */
  jump: Jump | null;
}

export function Library({ items, onStep, onBegin, onFavorite, onOpen, onAdd, onDeleteMany, onUniverse, news, jump }: Props) {
  const [universeSort, setUniverseSort] = useState<UniverseSort>(readUniverseSort);
  const { filters, set, reset, genres, tags, shown, dirty } = useFilters(items, universeSort);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [related, setRelated] = useState(false);
  const [byUniverse, setByUniverse] = useState(false);
  /** Категория для плиток вселенных: показываем те, где есть такие тайтлы */
  const [tileCat, setTileCat] = useState<Category | 'all'>('all');
  const [universeName, setUniverseName] = useState('');
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState(false);

  // Удаляются только те отмеченные тайтлы, которые видны сейчас: скрытые фильтром не пострадают.
  const picked = useMemo(() => shown.filter((i) => selected.has(i.id)), [shown, selected]);

  useEffect(() => setConfirm(false), [picked.length, selectMode]);

  const toggle = useCallback(
    (id: string) =>
      setSelected((s) => {
        const n = new Set(s);
        if (n.has(id)) n.delete(id); else n.add(id);
        return n;
      }),
    [],
  );

  // Окно отрисовки: сбрасывается только при смене фильтров или вида, но не при +1 серия
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => setLimit(PAGE), [filters, view]);
  const sentinel = useRef<HTMLDivElement>(null);
  const visible = shown.length > limit ? shown.slice(0, limit) : shown;
  const hasMore = shown.length > limit;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore) return;
    const io = new IntersectionObserver((entries) => { if (entries[0].isIntersecting) setLimit((n) => n + PAGE); }, { rootMargin: '900px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, limit, view]);
  const universes = useMemo(() => listUniverses(items, universeSort), [items, universeSort]);
  useEffect(() => {
    if (!jump) return;
    setByUniverse(!!jump.universe);
    setSelectMode(false);
    reset();
    if (jump.universe) set('universe', jump.universe);
    else if (jump.title) set('q', jump.title);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump]);
  const current = universes.find((x) => x.name === filters.universe) ?? null;
  // У недостающих частей нет ни статуса, ни оценки, ни тегов: при таких фильтрах их не показываем
  const acceptsMissing = (p: MissingPart) => {
    const cat = p.type === 'ranobe' ? 'book' : p.type === 'season' ? items.find((i) => i.id === p.itemId)?.category : p.type;
    return (filters.category === 'all' || filters.category === cat) && p.title.toLowerCase().includes(filters.q.trim().toLowerCase())
      && filters.status === 'all' && filters.release === 'all' && !filters.favorite && !filters.minScore && filters.genre === 'all' && filters.tag === 'all';
  };
  // Плитки вселенных показываем, пока не выбрана одна из них и не идёт отбор тайтлов
  const tiles = byUniverse && filters.universe === 'all' && !selectMode;
  const tileList = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    const list = tileCat === 'all' ? universes : universes.filter((u) => u.items.some((i) => i.category === tileCat));
    return q ? list.filter((u) => u.name.toLowerCase().includes(q) || u.items.some((i) => i.title.toLowerCase().includes(q))) : list;
  }, [universes, filters.q, tileCat]);
  // Фильтр из чипов относится к тайтлам, поэтому с плиток вселенных он возвращает к списку
  // В каждую вселенную заходим со скрытыми недостающими: иначе каталог опрашивался бы без просьбы
  useEffect(() => setRelated(false), [filters.universe]);
  const pick: typeof set = (key, value) => { if (tiles) setByUniverse(false); set(key, value); };
  const applyUniverse = (name: string) => {
    onUniverse(picked.map((i) => i.id), name);
    setSelected(new Set());
    setUniverseName('');
  };
  const exitSelect = () => { setSelectMode(false); setSelected(new Set()); };
  const doDelete = () => {
    onDeleteMany(picked.map((i) => i.id));
    setSelected(new Set());
    setConfirm(false);
  };

  // Поиск ничего не дал: предлагаем добавить, но сперва показываем то, что скрыли фильтры или названо похоже
  const query = filters.q.trim();
  const nothing = !tiles && shown.length === 0 && query.length > 1;
  const near = useMemo(() => {
    if (!nothing) return null;
    const q = query.toLowerCase();
    const hidden = items.filter((i) => i.title.toLowerCase().includes(q) || (i.originalTitle ?? '').toLowerCase().includes(q));
    return { hidden: hidden.length, list: (hidden.length ? hidden : similarTitles(items, query)).slice(0, 6) };
  }, [nothing, query, items]);

  const cardProps = { onStep, onBegin, onFavorite, onOpen, selectable: selectMode, onToggle: toggle };

  return (
    <div className="fade-in flex flex-col gap-4" data-no-comet>
      <div className="flex gap-2">
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 neon neon-sm rounded-lg border px-3 text-muted focus-within:border-accent">
          <Search size={16} />
          <input
            id="search"
            value={filters.q}
            onChange={(e) => set('q', e.target.value)}
            placeholder="Поиск по названию"
            className="min-w-0 flex-1 bg-transparent text-fg outline-none placeholder:text-muted"
          />
          {filters.q && (
            <button onClick={() => set('q', '')} aria-label="Очистить поиск" className="text-muted"><X size={14} /></button>
          )}
        </label>
        <button
          onClick={() => (selectMode ? exitSelect() : setSelectMode(true))}
          aria-pressed={selectMode}
          aria-label="Выбрать несколько"
          title="Выбрать несколько"
          className={`neon neon-sm press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-[14px] font-semibold ${selectMode ? 'neon-on' : 'btn-white'}`}
        >
          <CheckSquare size={16} />
          <span className="hidden sm:inline">Выбрать</span>
        </button>
        <div className="glass-sm flex shrink-0 gap-1 rounded-lg border p-1" role="group" aria-label="Вид">
          {([['grid', LayoutGrid, 'Сетка'], ['list', List, 'Список']] as const).map(([k, Icon, label]) => (
            <button
              key={k}
              onClick={() => setView(k)}
              aria-label={label}
              aria-pressed={view === k}
              className={`neon neon-sm press grid h-8 w-9 place-items-center rounded-md ${view === k ? 'neon-on border' : 'border text-muted'}`}
            >
              <Icon size={17} />
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="noscroll -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5">
          <Chip active={(tiles ? tileCat : filters.category) === 'all'} onClick={() => (tiles ? setTileCat('all') : set('category', 'all'))}>Все</Chip>
          {CATEGORY_KEYS.map((k) => <Chip key={k} active={(tiles ? tileCat : filters.category) === k} onClick={() => (tiles ? setTileCat(k) : set('category', k))}>{CATEGORIES[k].label}</Chip>)}
        </div>
        <div className="noscroll -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5">
          <Chip active={byUniverse} onClick={() => { setByUniverse((v) => !v); setTileCat(filters.category); set('category', 'all'); set('universe', 'all'); }}><span className="inline-flex items-center gap-1.5"><Orbit size={14} />Вселенные</span></Chip>
          <Chip active={filters.favorite} onClick={() => pick('favorite', !filters.favorite)}>♥ Избранное</Chip>
          <Chip active={filters.status === 'all'} onClick={() => pick('status', 'all')}>Все</Chip>
          {STATUS_KEYS.map((k) => <Chip key={k} active={filters.status === k} onClick={() => pick('status', k)}>{STATUSES[k].label}</Chip>)}
        </div>
      </div>

      {(tiles || filters.universe !== 'all') && (
        <div className="flex flex-wrap items-center gap-3">
          {filters.universe !== 'all' && (<>
          <button onClick={() => set('universe', 'all')} className="neon neon-sm btn-white press inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold"><ArrowLeft size={15} />Назад</button>
          <h2 className="min-w-0 truncate font-display text-[18px]">{filters.universe}</h2>
          <button type="button" onClick={() => setRelated((v) => !v)} aria-expanded={related} className={`neon neon-sm press inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-[13px] font-semibold ${related ? 'neon-on' : 'btn-white'}`}>
            {related ? <EyeOff size={15} /> : <Eye size={15} />}{related ? 'Скрыть недостающие' : 'Показать недостающие'}
          </button>
          </>)}
          <div className="glass-sm flex gap-1 rounded-lg border p-1 sm:ml-auto" role="group" aria-label="Порядок во вселенной">
            {([['story', 'По событиям'], ['release', 'По выходу']] as const).map(([k, label]) => (
              <button
                key={k}
                onClick={() => { setUniverseSort(k); saveUniverseSort(k); set('sort', 'updated'); }}
                aria-pressed={universeSort === k}
                className={`neon neon-sm press h-8 whitespace-nowrap rounded-md border px-3 text-[13px] font-semibold ${universeSort === k ? 'neon-on' : 'text-muted'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className={tiles ? 'hidden' : 'flex flex-wrap items-center gap-2'}>
        <select id="sort" className={select} value={filters.sort} onChange={(e) => set('sort', e.target.value as SortKey)} aria-label="Сортировка">
          {(Object.keys(SORTS) as SortKey[]).map((k) => <option key={k} value={k}>{SORTS[k]}</option>)}
        </select>
        <select id="min-score" className={select} value={filters.minScore} onChange={(e) => set('minScore', Number(e.target.value))} aria-label="Минимальная оценка">
          {[0, 6, 7, 8, 9].map((v) => <option key={v} value={v}>{v ? `Оценка ≥ ${v}` : 'Любая оценка'}</option>)}
        </select>
        <select id="release" className={select} value={filters.release} onChange={(e) => set('release', e.target.value as Release | 'all')} aria-label="Выход">
          <option value="all">Все статусы выхода</option>
          {RELEASE_KEYS.map((k) => <option key={k} value={k}>{RELEASES[k].label}</option>)}
        </select>
        <select id="genre" className={select} value={filters.genre} onChange={(e) => set('genre', e.target.value)} aria-label="Жанр">
          <option value="all">Все жанры</option>
          {genres.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
        <select id="tag" className={select} value={filters.tag} onChange={(e) => set('tag', e.target.value)} aria-label="Тег">
          <option value="all">Все теги</option>
          {tags.map((t) => <option key={t} value={t}>#{t}</option>)}
        </select>
        {dirty && <button onClick={reset} className="px-1 text-[13px] text-accent">Сбросить</button>}
        <span className="tnum ml-auto text-[12px] text-muted">{shown.length} из {items.length}</span>
      </div>

      {selectMode && (
        <div className="sticky top-0 z-30 flex flex-wrap items-center gap-2 rounded-xl border border-accent bg-surface p-2.5" role="region" aria-label="Выбор тайтлов">
          <span className="tnum mr-auto px-1 text-[14px] font-semibold">Выбрано: {picked.length}</span>
          <button className="neon neon-sm btn-white press h-9 rounded-md border px-3 text-[13px] font-semibold" onClick={() => setSelected(new Set(shown.map((i) => i.id)))}>
            Выбрать все ({shown.length})
          </button>
          <button className="neon neon-sm btn-white press h-9 rounded-md border px-3 text-[13px] font-semibold disabled:opacity-40" onClick={() => setSelected(new Set())} disabled={!picked.length}>
            Снять
          </button>
          <form className="flex min-w-0 gap-2" onSubmit={(e) => { e.preventDefault(); if (universeName.trim() && picked.length) applyUniverse(universeName); }}>
            <input id="to-universe" list="universe-names" value={universeName} onChange={(e) => setUniverseName(e.target.value)} placeholder="Название вселенной" aria-label="Название вселенной" className="neon-field h-9 w-44 min-w-0 rounded-md border px-2 text-[13px] text-fg" />
            <datalist id="universe-names">{universes.map((u) => <option key={u.name} value={u.name} />)}</datalist>
            <button type="submit" disabled={!picked.length || !universeName.trim()} className="neon neon-sm neon-btn press inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-[13px] font-semibold disabled:opacity-40"><Orbit size={15} />Во вселенную</button>
          </form>
          {picked.some((i) => i.universe) && (
            <button className="neon neon-sm btn-white press h-9 rounded-md border px-3 text-[13px] font-semibold" onClick={() => applyUniverse('')}>Убрать из вселенной</button>
          )}
          <button
            className="press inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-[13px] font-semibold text-white disabled:opacity-40"
            style={{ background: 'var(--s-dropped)' }}
            onClick={() => (confirm ? doDelete() : setConfirm(true))}
            disabled={!picked.length}
          >
            <Trash2 size={15} />
            {confirm ? `Точно удалить ${picked.length}?` : 'Удалить'}
          </button>
          <button className="neon neon-sm btn-white press h-9 rounded-md border px-3 text-[13px] font-semibold" onClick={exitSelect}>Готово</button>
        </div>
      )}

      {tiles ? (
        <Universes list={tileList} onOpen={(name) => { set('q', ''); set('category', 'all'); set('universe', name); }} />
      ) : current && (shown.length > 0 || related) ? (
        <UniverseView key={current.name} universe={current} items={items} visible={visible} order={filters.sort === 'updated' ? universeSort : null} view={view} related={related} accepts={acceptsMissing} api={news} selected={selected} cardProps={cardProps} />
      ) : near ? (
        <div className="flex flex-col gap-4">
          <div className="glass flex flex-wrap items-center gap-3 rounded-xl border p-4">
            <div className="min-w-0 flex-1 basis-52">
              <h2 className="break-words text-[15px] font-semibold">{near.hidden ? `«${query}» есть, но скрыто фильтрами` : `«${query}» пока нет в библиотеке`}</h2>
              <p className="text-[13px] text-muted">{near.hidden ? `Нашлось без фильтров: ${near.hidden}.` : 'Название подставится само, останется выбрать из каталога.'}</p>
            </div>
            {near.hidden > 0 && <button className="neon neon-sm neon-btn press h-10 rounded-lg border px-4 text-[14px] font-semibold" onClick={() => { reset(); set('q', filters.q); }}>Сбросить фильтры</button>}
            <button className={`neon neon-sm press inline-flex h-10 items-center gap-1.5 rounded-lg border px-4 text-[14px] font-semibold ${near.hidden ? 'btn-white' : 'neon-btn'}`} onClick={() => onAdd(query, filters.category === 'all' ? undefined : filters.category)}><Plus size={16} />Добавить</button>
          </div>
          {near.list.length > 0 && (
            <>
              <h3 className="text-[13px] font-semibold text-muted">{near.hidden ? 'Вот оно' : 'Похожее, что у тебя уже есть'}</h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
                {near.list.map((i) => <GridCard key={i.id} item={i} selected={false} {...cardProps} selectable={false} />)}
              </div>
            </>
          )}
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-10 text-center text-muted">
          {items.length === 0 ? 'Библиотека пуста. Нажмите «Добавить» или импортируйте данные.' : 'Ничего не найдено. Измените запрос или сбросьте фильтры.'}
        </div>
      ) : view === 'grid' ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {visible.map((i) => <GridCard key={i.id} item={i} selected={selected.has(i.id)} {...cardProps} />)}
        </div>
      ) : (
        <div className="glass overflow-hidden rounded-xl border">
          <div className={`hidden gap-3 border-b border-white/10 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted md:grid ${LIST_COLS}`}>
            <div>Название</div><div>Тип</div><div>Статус</div><div>Прогресс</div><div>Оценка</div><div />
          </div>
          {visible.map((i) => <ListRow key={i.id} item={i} selected={selected.has(i.id)} {...cardProps} />)}
        </div>
      )}
      {hasMore && !tiles && <div ref={sentinel} className="h-10" aria-hidden="true" />}
    </div>
  );
}
