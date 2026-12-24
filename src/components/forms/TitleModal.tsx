import { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, ListOrdered, Minus, Plus, Search, Trash2 } from 'lucide-react';
import type { Category, MediaItem, Release, Season, Status } from '@/types/media';
import { CATEGORIES, CATEGORY_KEYS, RELEASES, RELEASE_KEYS, STATUSES, STATUS_KEYS } from '@/lib/constants';
import { beginItem, newId, today } from '@/lib/progress';
import type { NewsApi } from '@/hooks/useNews';
import { maybeLinked } from '@/lib/news';
import { itemSource } from '@/lib/sourceLink';
import { itemAbout } from '@/lib/about';
import { aggregate, recalc } from '@/lib/seasons';
import { mergeTags, normalizeTaxonomy } from '@/lib/taxonomy';
import { plannedSeasons, splitBySeasons, tmdbId } from '@/lib/tmdbEnrich';
import { tmdbDetail } from '@/providers/tmdb';
import { ProviderError, resolveResult, searchCatalog, type MetadataResult } from '@/providers';
import { btnGhost, btnMain, Field, inputCls, Modal } from './Modal';
import { byStory, splitUniverse, textsAfterScreen } from '@/lib/universe';
import { Chronology } from '../dashboard/Chronology';
import { headBtn, SourceButton, TitleHead, TitleState } from '../title/TitleHead';
import { GenrePicker } from './GenrePicker';
import { SeasonsEditor } from './SeasonsEditor';
import { TagInput } from './TagInput';

interface Form {
  title: string;
  originalTitle: string;
  category: Category;
  status: Status;
  release: Release | '';
  favorite: boolean;
  year: string;
  current: string;
  total: string;
  score: number | null;
  genres: string[];
  tags: string[];
  seasons: Season[];
  universe: string;
  universeOrder: string;
  universeSide: boolean;
  url: string;
  buyUrl: string;
  notes: string;
  description: string;
  posterUrl: string;
  startedAt: string;
  finishedAt: string;
  external: MediaItem['external'];
}

const EMPTY: Form = {
  title: '', originalTitle: '', category: 'anime', status: 'planned', release: '', favorite: false, year: '', current: '0', total: '', score: null,
  genres: [], tags: [], seasons: [], universe: '', universeOrder: '', universeSide: false, url: '', buyUrl: '', notes: '', description: '', posterUrl: '', startedAt: '', finishedAt: '', external: { source: 'manual' },
};

const fromItem = (i: MediaItem): Form => ({
  title: i.title,
  originalTitle: i.originalTitle ?? '',
  category: i.category,
  status: i.status,
  release: i.release ?? '',
  favorite: !!i.favorite,
  year: i.year != null ? String(i.year) : '',
  current: String(i.progress.current),
  total: i.progress.total != null ? String(i.progress.total) : '',
  score: i.score,
  genres: i.genres,
  tags: i.tags,
  seasons: i.seasons ?? [],
  universe: i.universe ?? '',
  universeOrder: i.universeOrder != null ? String(i.universeOrder) : '',
  universeSide: !!i.universeSide,
  url: i.url ?? '',
  buyUrl: i.buyUrl ?? '',
  notes: i.notes,
  description: i.description ?? '',
  posterUrl: i.posterUrl ?? '',
  startedAt: i.startedAt ?? '',
  finishedAt: i.finishedAt ?? '',
  external: i.external,
});

const ADULT_KEY = 'mediatracker.adult';
export const readAdult = (): boolean => {
  try { return localStorage.getItem(ADULT_KEY) === '1'; } catch { return false; }
};

/** Принимает ссылку с http(s) или без схемы. Возвращает нормализованный адрес, '' если поле пустое, null если ссылка некорректна. */
function cleanUrl(raw: string): string | null {
  const v = raw.trim();
  if (!v) return '';
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

interface Props {
  item?: MediaItem;
  /** Новый тайтл с готовым названием: сразу ищем его в каталоге */
  draft?: { title: string; category?: Category };
  /** Теги, которые уже есть в библиотеке (для подсказок) */
  knownTags: string[];
  /** Уже заведённые вселенные (для подсказок) */
  knownUniverses: string[];
  items: MediaItem[];
  onOpenItem: (item: MediaItem) => void;
  onOpenUniverse: (name: string) => void;
  onBegin: (id: string) => void;
  /** Сохранить карточку, не закрывая окно */
  onChange: (next: MediaItem) => void;
  api: NewsApi;
  onSave: (item: MediaItem) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

/** Описание сверху, но коротко: форма под ним должна остаться под рукой. */
function Description({ text }: { text: string }) {
  const [all, setAll] = useState(false);
  const long = text.length > 220;
  return (
    <div className="flex flex-col items-start gap-1.5 text-[14px] leading-relaxed">
      <p className={`whitespace-pre-line ${all || !long ? '' : 'line-clamp-3'}`}>{text}</p>
      {long && <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className="text-accent">{all ? 'Свернуть' : 'Читать полностью'}</button>}
    </div>
  );
}

export function TitleModal({ item, draft, knownTags, knownUniverses, items, onOpenItem, onOpenUniverse, onBegin, onChange, api, onSave, onDelete, onClose }: Props) {
  const editing = !!item;
  const [f, setF] = useState<Form>(() => (item ? fromItem(item) : { ...EMPTY, title: draft?.title ?? '', category: draft?.category ?? EMPTY.category }));
  const [err, setErr] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [results, setResults] = useState<MetadataResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState('');
  const [source, setSource] = useState('');
  const [adult, setAdult] = useState(readAdult);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (draft) void search();
    return () => abort.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // У тайтлов из старого импорта нет описания и жанров: подтягиваем при открытии, в карточку попадут при сохранении
  useEffect(() => {
    if (!item || item.description) return;
    const ctrl = new AbortController();
    itemAbout(item, ctrl.signal).then((a) => {
      if (!a) return;
      const tx = normalizeTaxonomy(a.genres);
      setF((p) => ({ ...p, description: p.description || (a.description ?? ''), ...(p.genres.length ? {} : { genres: tx.genres, tags: mergeTags(p.tags, tx.tags) }) }));
    }).catch(() => { /* каталог недоступен: карточка полезна и без описания */ });
    return () => ctrl.abort();
  }, [item]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));
  const cat = CATEGORIES[f.category];
  const hasSeasons = f.seasons.length > 0;

  const toggleAdult = (v: boolean) => {
    setAdult(v);
    try { localStorage.setItem(ADULT_KEY, v ? '1' : '0'); } catch { /* не критично */ }
  };

  async function search(category = f.category) {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setSearching(true);
    setSearchErr('');
    setResults(null);
    try {
      const out = await searchCatalog(f.title.trim(), category, { signal: ctrl.signal, adult });
      setResults(out.results);
      setSource(out.source);
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      setSearchErr(e instanceof ProviderError ? e.message : 'Не удалось выполнить поиск. Проверьте соединение или заполните поля вручную.');
    } finally {
      if (abort.current === ctrl) setSearching(false);
    }
  }

  async function pick(r: MetadataResult) {
    setResults(null);
    const full = await resolveResult(r, f.category);
    // Жанры из источника приводятся к фиксированному списку, остальное уходит в теги
    const tx = normalizeTaxonomy(full.genres);
    setF((p) => ({
      ...p,
      title: full.title,
      originalTitle: full.originalTitle ?? '',
      year: full.year != null ? String(full.year) : '',
      release: full.release ?? p.release,
      total: full.total != null ? String(full.total) : '',
      genres: tx.genres,
      tags: mergeTags(p.tags, tx.tags),
      url: p.url || full.url || '',
      description: full.description ?? '',
      posterUrl: full.posterUrl ?? '',
      universe: p.universe || full.universe || '',
      external: { source: full.source, id: full.externalId },
    }));
    // Новый сериал сразу делится на сезоны; у существующей карточки для этого есть отдельная кнопка
    if (!editing && full.seasons && full.seasons.length > 1) onSeasons(plannedSeasons(full.externalId, full.seasons));
    else if (!editing) onSeasons([]);
  }

  /** При изменении сезонов общие поля (статус, серии, даты) пересчитываются и блокируются для ручного ввода. */
  const onSeasons = (seasons: Season[]) =>
    setF((p) => {
      if (!seasons.length) return { ...p, seasons };
      const a = aggregate(seasons);
      return {
        ...p,
        seasons,
        status: a.status,
        current: String(a.progress.current),
        total: a.progress.total == null ? '' : String(a.progress.total),
        release: a.release ?? p.release,
        startedAt: a.startedAt ?? p.startedAt,
        finishedAt: a.status === 'completed' ? a.finishedAt ?? p.finishedAt : '',
      };
    });

  const [splitting, setSplitting] = useState(false);
  const showId = item && !hasSeasons && (item.category === 'series' || item.category === 'drama') ? tmdbId(item) : null;

  /** Делит уже заведённый сериал на сезоны и раскладывает по ним просмотренные серии. */
  async function split() {
    if (!item || !showId) return;
    setSplitting(true);
    setErr('');
    try {
      const d = await tmdbDetail(showId, item.category);
      const next = splitBySeasons({ ...item, status: f.status, progress: { ...item.progress, current: Number(f.current) || 0 } }, d.seasons);
      if (next.seasons) onSeasons(next.seasons);
      else setErr('У этого сериала один сезон, делить нечего.');
    } catch (e) {
      setErr(e instanceof ProviderError ? e.message : 'Не удалось получить сезоны из TMDB.');
    } finally {
      setSplitting(false);
    }
  }

  const stepScore = (d: number) => set('score', f.score == null ? 7 : Math.min(10, Math.max(0.5, f.score + d)));

  function submit() {
    const title = f.title.trim();
    if (!title) return setErr('Введите название.');
    let current = Math.max(0, Number(f.current) || 0);
    const total = f.total === '' ? null : Math.max(0, Number(f.total) || 0);
    if (total != null && current > total) return setErr(`Прогресс (${current}) больше общего количества (${total}).`);
    if (f.status === 'completed' && total != null) current = total;
    const url = cleanUrl(f.url);
    const buyUrl = cleanUrl(f.buyUrl);
    if (buyUrl === null) return setErr('Ссылка на покупку записана неправильно.');
    if (url === null) return setErr('Ссылка некорректна. Она должна начинаться с http:// или https://.');

    for (const [i, s] of f.seasons.entries()) {
      if (!s.title.trim()) return setErr(`У сезона ${i + 1} нет названия.`);
      if (s.progress.total != null && s.progress.current > s.progress.total) return setErr(`В сезоне ${i + 1} прогресс больше общего количества.`);
    }

    // Даты в форме только ручные. Сами они ставятся кнопками «Начать» и «+1 серия», когда это правда происходит сейчас.
    const startedAt = f.startedAt || null;
    const finishedAt = f.status === 'completed' ? f.finishedAt || null : null;
    if (startedAt && finishedAt && finishedAt < startedAt) return setErr('Дата завершения раньше даты начала.');

    const now = Date.now();
    const built: MediaItem = {
      id: item?.id ?? newId(),
      seasons: f.seasons.length ? f.seasons.map((s) => ({ ...s, title: s.title.trim() })) : undefined,
      title,
      originalTitle: f.originalTitle.trim() || undefined,
      category: f.category,
      status: f.status,
      release: f.release || undefined,
      favorite: f.favorite || undefined,
      year: Number(f.year) || null,
      posterUrl: f.posterUrl || undefined,
      description: f.description || undefined,
      genres: f.genres,
      tags: f.tags,
      universe: f.universe.trim() || undefined,
      universeOff: f.universe.trim() ? undefined : item?.universe || item?.universeOff ? true : undefined,
      universeOrder: f.universe.trim() && f.universeOrder !== '' && Number.isFinite(Number(f.universeOrder)) ? Number(f.universeOrder) : undefined,
      // false хранится нарочно: иначе проверка снова сочтёт спецвыпуск побочным
      universeSide: f.universe.trim() ? f.universeSide || (item?.universeSide != null ? false : undefined) : undefined,
      newsSkip: live?.newsSkip,
      url: url || undefined,
      buyUrl: buyUrl || undefined,
      progress: { ...(live?.progress ?? {}), current, total },
      score: f.score,
      notes: f.notes.trim(),
      startedAt,
      finishedAt,
      log: live?.log,
      mazkodiId: live?.mazkodiId,
      watchedAfter: live && (f.seasons.length ? aggregate(f.seasons).progress.current : current) < live.progress.current ? now : live?.watchedAfter,
      createdAt: item?.createdAt ?? now,
      updatedAt: now,
      external: f.external,
    };
    onSave(f.seasons.length ? { ...recalc(built), startedAt, finishedAt } : built);
  }

  const [franchise, setFranchise] = useState(false);
  const closeFranchise = useCallback(() => setFranchise(false), []);
  // «Начать» меняет карточку сразу. Форма должна знать об этом, иначе «Сохранить» вернёт прежний статус
  const live = items.find((i) => i.id === item?.id) ?? item;
  const begin = (id: string) => {
    if (live) { const next = beginItem(live); setF((p) => ({ ...p, status: next.status, startedAt: p.startedAt || (next.startedAt ?? ''), seasons: next.seasons ?? p.seasons })); }
    onBegin(id);
  };

  /** Статус сменили пилюлей: карточка уже сохранена, а форма подхватывает только то, что от него зависит. */
  const change = (next: MediaItem) => {
    setF((p) => ({ ...p, status: next.status, current: String(next.progress.current), startedAt: next.startedAt ?? '', finishedAt: next.finishedAt ?? '', seasons: next.seasons ?? p.seasons }));
    onChange(next);
  };

  const openUrl = cleanUrl(f.url);
  const openBuy = cleanUrl(f.buyUrl);
  const reading = f.category === 'book' || f.category === 'manga';
  const family = item?.universe ? items.filter((i) => i.universe === item.universe && i.id !== item.id) : [];
  const { main: screen, sources } = splitUniverse(item?.universe ? [item, ...family].sort(byStory) : []);
  const sourceLinks = sources.filter((i) => i.id !== item?.id);
  const adapted = textsAfterScreen(item?.universe ? [item, ...family] : []);
  const isSource = !adapted && sources.some((i) => i.id === item?.id);

  return (
    <Modal
      title={editing ? 'Редактировать тайтл' : 'Новый тайтл'}
      onClose={onClose}
      footer={
        <>
          {editing &&
            (confirmDelete ? (
              <button onClick={() => item && onDelete(item.id)} className="press h-10 rounded-lg px-4 text-[14px] font-semibold text-white" style={{ background: 'var(--s-dropped)' }}>
                Точно удалить?
              </button>
            ) : (
              <button onClick={() => setConfirmDelete(true)} className="press grid h-10 w-10 place-items-center rounded-lg border border-line text-muted" aria-label="Удалить">
                <Trash2 size={17} />
              </button>
            ))}
          <span className="flex-1" />
          <button className={btnGhost} onClick={onClose}>Отмена</button>
          <button className={btnMain} onClick={submit}>{editing ? 'Сохранить' : 'Добавить'}</button>
        </>
      }
    >
      {(live || f.posterUrl) && (
        <TitleHead poster={{ id: item?.id ?? 'new', title: f.title || '?', category: f.category, posterUrl: f.posterUrl }}>
          <div>
            <div className="text-[17px] font-semibold leading-snug">{f.title}</div>
            {f.originalTitle && f.originalTitle !== f.title && <div className="mt-0.5 text-[13px] text-muted">{f.originalTitle}</div>}
          </div>
          {item?.universe && family.length > 0 && (
        <div className="flex flex-col items-start gap-1.5 text-[13px]">
          {!isSource && !sources.some((i) => i.id === item.id) && sourceLinks.map((s) => (
            <button key={s.id} type="button" onClick={() => onOpenItem(s)} className="max-w-full truncate text-left">
              <span className="text-muted">{adapted ? 'По мотивам: ' : 'Первоисточник: '}</span><span className="font-semibold text-accent">{s.title}</span><span className="text-muted"> · {CATEGORIES[s.category].short}, {STATUSES[s.status].label.toLowerCase()}</span>
            </button>
          ))}
          <button type="button" onClick={() => onOpenUniverse(item.universe as string)} className="max-w-full truncate text-left">
            <span className="text-muted">{isSource ? 'Экранизация: ' : 'Вселенная: '}</span><span className="font-semibold text-accent">{item.universe}</span><span className="tnum text-muted"> · тайтлов: {isSource ? screen.length : family.length + 1}</span>
          </button>
        </div>
      )}
          {live && <TitleState item={live} onBegin={begin} onChange={change} />}
          {live && (
            <div className="flex flex-wrap gap-2">
              {maybeLinked(live) && <button type="button" onClick={() => setFranchise(true)} className={headBtn}><ListOrdered size={14} />Вся франшиза</button>}
              <SourceButton link={itemSource(live)} />
            </div>
          )}
        </TitleHead>
      )}
      {franchise && live && <Chronology seed={live} items={items} api={api} onOpen={(i) => { if (i.id === live.id) closeFranchise(); else onOpenItem(i); }} onClose={closeFranchise} />}
      {f.description && <Description text={f.description} />}
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <Field label="Название" htmlFor="f-title">
            <div className="flex gap-2">
              <input
                id="f-title"
                className={inputCls}
                value={f.title}
                onChange={(e) => set('title', e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (f.title.trim().length >= 2) void search(); } }}
                placeholder="Например, Атака титанов"
                autoFocus={!editing}
              />
              <button
                type="button"
                onClick={() => void search()}
                disabled={searching || f.title.trim().length < 2}
                className="press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface2 px-3 text-[13px] font-semibold disabled:opacity-40"
              >
                <Search size={15} />
                {searching ? 'Ищу…' : 'Найти'}
              </button>
            </div>
          </Field>
        </div>

        {f.category !== 'book' && (
          <label className="col-span-2 flex cursor-pointer items-center gap-2 text-[13px] text-muted">
            <input type="checkbox" checked={adult} onChange={(e) => toggleAdult(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
            Показывать контент 18+ в результатах поиска
          </label>
        )}

        {searchErr && <div role="alert" className="col-span-2 text-[13px] font-medium" style={{ color: 'var(--s-dropped)' }}>{searchErr}</div>}
        {results && (
          <div className="col-span-2 overflow-hidden rounded-lg border border-line">
            {results.length === 0 ? (
              <div className="p-3 text-[13px] text-muted">Ничего не найдено. Заполните поля вручную.</div>
            ) : (
              results.map((r) => (
                <button key={`${r.source}-${r.externalId}`} type="button" onClick={() => void pick(r)} className="flex w-full items-center gap-3 border-b border-line px-3 py-2 text-left last:border-0 hover:bg-surface2">
                  {r.posterUrl ? <img src={r.posterUrl} alt="" referrerPolicy="no-referrer" className="h-14 w-10 shrink-0 rounded object-cover" /> : <div className="h-14 w-10 shrink-0 rounded bg-surface2" />}
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-semibold">{r.title}{r.year ? <span className="font-normal text-muted"> · {r.year}</span> : null}</div>
                    <div className="truncate text-[12px] text-muted">{r.subtitle || r.genres.join(', ') || '—'}</div>
                  </div>
                </button>
              ))
            )}
            <div className="bg-surface2 px-3 py-1.5 text-[11px] text-muted">Источник: {source}</div>
          </div>
        )}

        <Field label="Категория" htmlFor="f-cat">
          <select id="f-cat" className={inputCls} value={f.category} onChange={(e) => {
            const next = e.target.value as Category;
            set('category', next);
            setResults(null);
            // Название пришло готовым, но каталог не тот: ищем в новом, пока ничего не выбрано
            if (draft && f.external?.source === 'manual' && f.title.trim().length > 1) void search(next);
          }}>
            {CATEGORY_KEYS.map((k) => <option key={k} value={k}>{CATEGORIES[k].label}</option>)}
          </select>
        </Field>
        <Field label="Статус" htmlFor="f-status">
          <select id="f-status" disabled={hasSeasons} className={inputCls} value={f.status} onChange={(e) => set('status', e.target.value as Status)}>
            {STATUS_KEYS.map((k) => <option key={k} value={k}>{STATUSES[k].label}</option>)}
          </select>
        </Field>
        <Field label="Выход" htmlFor="f-release">
          <select id="f-release" disabled={hasSeasons} className={inputCls} value={f.release} onChange={(e) => set('release', e.target.value as Release | '')}>
            <option value="">Не указан</option>
            {RELEASE_KEYS.map((k) => <option key={k} value={k}>{RELEASES[k].label}</option>)}
          </select>
        </Field>
        <Field label="Год" htmlFor="f-year">
          <input id="f-year" type="number" className={`${inputCls} tnum`} value={f.year} onChange={(e) => set('year', e.target.value)} placeholder="2024" />
        </Field>
        <Field label={`Прогресс, ${cat.unit}`} htmlFor="f-current">
          <input id="f-current" disabled={hasSeasons} type="number" min="0" className={`${inputCls} tnum`} value={f.current} onChange={(e) => set('current', e.target.value)} />
        </Field>
        <Field label={`Всего, ${cat.unit}`} htmlFor="f-total">
          <input id="f-total" disabled={hasSeasons} type="number" min="0" className={`${inputCls} tnum`} value={f.total} onChange={(e) => set('total', e.target.value)} placeholder="неизвестно" />
        </Field>
        <Field label="Начато" htmlFor="f-start">
          <input id="f-start" disabled={hasSeasons} type="date" className={inputCls} value={f.startedAt} onChange={(e) => set('startedAt', e.target.value)} />
        </Field>
        <Field label="Завершено" htmlFor="f-end">
          <input id="f-end" disabled={hasSeasons} type="date" className={inputCls} value={f.finishedAt} onChange={(e) => set('finishedAt', e.target.value)} />
          {!hasSeasons && f.status === 'completed' && !f.finishedAt && <button type="button" onClick={() => set('finishedAt', today())} className="self-start text-[13px] text-accent">{f.category === 'book' || f.category === 'manga' ? 'Дочитал сегодня' : 'Досмотрел сегодня'}</button>}
        </Field>
      </div>

      {hasSeasons && (
        <Field label="Сезоны" htmlFor="f-seasons" hint="Статус, серии и даты тайтла считаются по сезонам. «+1 серия» на карточке меняет текущий сезон.">
          <SeasonsEditor seasons={f.seasons} onChange={onSeasons} unit={cat.unit} />
        </Field>
      )}

      {!hasSeasons && f.category !== 'movie' && f.category !== 'book' && (
        <div className="flex flex-wrap gap-2">
          {showId && (
            <button type="button" disabled={splitting} onClick={() => void split()} className="press h-9 rounded-lg border border-accent bg-surface2 px-3 text-[13px] font-semibold disabled:opacity-40">
              {splitting ? 'Загружаю…' : 'Разбить на сезоны из TMDB'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onSeasons([{ id: newId(), title: 'Сезон 1', status: f.status, progress: { current: Number(f.current) || 0, total: f.total === '' ? null : Number(f.total) || 0 }, score: null, year: Number(f.year) || null, startedAt: f.startedAt || null, finishedAt: f.finishedAt || null }])}
            className="press h-9 rounded-lg border border-line bg-surface2 px-3 text-[13px] font-semibold"
          >
            Добавить сезоны вручную
          </button>
        </div>
      )}

      <Field label="Вселенная" htmlFor="f-universe" hint="Общее название для связанных фильмов и сериалов, например «Звёздные войны».">
        <input id="f-universe" list="known-universes" className={inputCls} value={f.universe} onChange={(e) => set('universe', e.target.value)} />
        <datalist id="known-universes">{knownUniverses.map((u) => <option key={u} value={u} />)}</datalist>
      </Field>

      {f.universe.trim() && (
        <Field label="Место по событиям" htmlFor="f-universe-order" hint="Число: чем меньше, тем раньше происходит история. У аниме это дата выхода: 6 января 2024 записано как 20240106. Пусто — в конец.">
          <input id="f-universe-order" type="number" step="any" className={`${inputCls} tnum`} value={f.universeOrder} onChange={(e) => set('universeOrder', e.target.value)} />
        </Field>
      )}

      {f.universe.trim() && f.category !== 'manga' && f.category !== 'book' && (
        <label className="flex cursor-pointer items-center gap-2 text-[14px]">
          <input type="checkbox" checked={f.universeSide} onChange={(e) => set('universeSide', e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
          Дополнительно: показывать отдельным блоком, без номера
        </label>
      )}

      <Field label="Жанры" htmlFor="f-genres" hint="Только из списка. Темы и пометки добавляйте тегами.">
        <GenrePicker value={f.genres} onChange={(v) => set('genres', v)} />
      </Field>

      <label className="flex cursor-pointer items-center gap-2 text-[14px]">
        <input type="checkbox" checked={f.favorite} onChange={(e) => set('favorite', e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
        В избранном
      </label>

      <Field label="Теги" htmlFor="f-tags">
        <TagInput id="f-tags" value={f.tags} onChange={(v) => set('tags', v)} known={knownTags} />
      </Field>

      <Field label="Ссылка" htmlFor="f-url" hint="Страница, где вы смотрите или читаете. На карточке появится кнопка «Начать» или «Продолжить». Аниме без своей ссылки открывается на MAZKODI.">
        <div className="flex gap-2">
          <input id="f-url" type="url" inputMode="url" className={inputCls} value={f.url} onChange={(e) => set('url', e.target.value)} placeholder="https://" />
          {openUrl && (
            <a href={openUrl} target="_blank" rel="noopener noreferrer" aria-label="Открыть ссылку" className="press grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line bg-surface2">
              <ExternalLink size={16} />
            </a>
          )}
        </div>
      </Field>
      {reading && (
        <Field label="Где купить" htmlFor="f-buy" hint="Страница в магазине. Пока книга в планах, на карточке будет кнопка «Купить».">
          <div className="flex gap-2">
            <input id="f-buy" type="url" inputMode="url" className={inputCls} value={f.buyUrl} onChange={(e) => set('buyUrl', e.target.value)} placeholder="https://" />
            {openBuy && (
              <a href={openBuy} target="_blank" rel="noopener noreferrer" aria-label="Открыть магазин" className="press grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line bg-surface2">
                <ExternalLink size={16} />
              </a>
            )}
          </div>
        </Field>
      )}

      <Field label="Оценка (шаг 0.5)" htmlFor="f-score">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => stepScore(-0.5)} className="press grid h-10 w-10 place-items-center rounded-lg border border-line bg-surface2" aria-label="Меньше"><Minus size={16} /></button>
          <div className="tnum w-14 text-center font-display text-[20px]">{f.score == null ? '—' : f.score.toFixed(1)}</div>
          <button type="button" onClick={() => stepScore(0.5)} className="press grid h-10 w-10 place-items-center rounded-lg border border-line bg-surface2" aria-label="Больше"><Plus size={16} /></button>
          <input id="f-score" type="range" min="0.5" max="10" step="0.5" value={f.score ?? 5} onChange={(e) => set('score', Number(e.target.value))} className="min-w-0 flex-1 accent-[var(--accent)]" />
          {f.score != null && <button type="button" onClick={() => set('score', null)} className="shrink-0 text-[13px] text-accent">Сбросить</button>}
        </div>
      </Field>

      <Field label="Заметка" htmlFor="f-notes">
        <textarea id="f-notes" rows={3} className={`${inputCls} h-auto resize-y py-2`} value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Личный отзыв, впечатления" />
      </Field>

      {err && <div role="alert" className="text-[13px] font-medium" style={{ color: 'var(--s-dropped)' }}>{err}</div>}
    </Modal>
  );
}
