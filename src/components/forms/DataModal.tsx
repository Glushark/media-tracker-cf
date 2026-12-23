import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { Copy, Download, Sparkles } from 'lucide-react';
import type { Category, MediaItem } from '@/types/media';
import { CATEGORIES, CATEGORY_KEYS } from '@/lib/constants';
import { buildExport, downloadText, mergeImport, parseImport, type ImportMode } from '@/lib/io';
import { pendingBrief, pendingDetail, pendingSeasons } from '@/lib/enrich';
import { pendingTmdb } from '@/lib/tmdbEnrich';
import { btnMain, Field, inputCls, Modal } from './Modal';
import { SyncPanel } from './SyncPanel';

interface Props {
  items: MediaItem[];
  onApply: (items: MediaItem[]) => void;
  /** Запустить фоновое дозаполнение данных из Shikimori */
  onEnrich: (opts: { genres: boolean; seasons: boolean }) => void;
  /** Разбить сериалы на сезоны и собрать серии фильмов во вселенные по данным TMDB */
  onTmdb: () => void;
  onClose: () => void;
}

function CategoryRow({ cat, count, checked, onChange }: { cat: Category; count: number; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex h-10 cursor-pointer items-center gap-3 rounded-lg border border-line bg-surface2 px-3">
      <input type="checkbox" checked={checked} onChange={onChange} className="h-4 w-4 accent-[var(--accent)]" />
      <span className="min-w-0 flex-1 truncate">{CATEGORIES[cat].label}</span>
      <span className="tnum text-[13px] text-muted">{count}</span>
    </label>
  );
}

const toggleIn = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export function DataModal({ items, onApply, onEnrich, onTmdb, onClose }: Props) {
  const [tab, setTab] = useState<'export' | 'import'>('export');

  /* ---------- дозаполнение из Shikimori ---------- */
  const needBrief = useMemo(() => pendingBrief(items), [items]);
  const needDetail = useMemo(() => pendingDetail(items), [items]);
  const needSeasons = useMemo(() => pendingSeasons(items), [items]);
  const needTmdb = useMemo(() => pendingTmdb(items), [items]);
  const [withGenres, setWithGenres] = useState(true);
  const [withSeasons, setWithSeasons] = useState(true);
  const detailMinutes = Math.max(1, Math.ceil((needDetail * 0.75) / 60));

  /* ---------- экспорт ---------- */
  const counts = useMemo(() => {
    const c = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, 0])) as Record<Category, number>;
    items.forEach((i) => { c[i.category]++; });
    return c;
  }, [items]);
  const [selected, setSelected] = useState<Category[]>(() => CATEGORY_KEYS.filter((k) => counts[k] > 0));
  const exportCount = items.filter((i) => selected.includes(i.category)).length;
  const json = useMemo(() => buildExport(items, selected), [items, selected]);
  const [msg, setMsg] = useState('');

  const flash = (text: string) => { setMsg(text); window.setTimeout(() => setMsg(''), 3000); };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(json);
      flash('Скопировано в буфер обмена');
    } catch {
      flash('Не удалось скопировать, используйте «Скачать .json»');
    }
  };
  const download = () => {
    const name = selected.length === CATEGORY_KEYS.length ? 'mediatracker-all' : `mediatracker-${selected.join('-')}`;
    downloadText(`${name}-${new Date().toISOString().slice(0, 10)}.json`, json);
    flash('Файл сохранён');
  };

  /* ---------- импорт ---------- */
  const [text, setText] = useState('');
  const [mode, setMode] = useState<ImportMode>('upsert');
  const [importCats, setImportCats] = useState<Category[]>([]);
  const [done, setDone] = useState('');

  const parsed = useMemo(() => {
    if (!text.trim()) return null;
    try { return { ok: parseImport(text) }; } catch (e) { return { err: (e as Error).message }; }
  }, [text]);
  const parsedOk = parsed && 'ok' in parsed ? parsed.ok : null;
  const parsedErr = parsed && 'err' in parsed ? parsed.err : null;

  useEffect(() => {
    setImportCats(parsedOk ? [...new Set(parsedOk.items.map((i) => i.category))] : []);
  }, [parsedOk]);

  const incomingCounts = useMemo(() => {
    const c: Partial<Record<Category, number>> = {};
    parsedOk?.items.forEach((i) => { c[i.category] = (c[i.category] ?? 0) + 1; });
    return c;
  }, [parsedOk]);

  const plan = parsedOk && importCats.length ? mergeImport(items, parsedOk.items, mode, importCats, parsedOk.source !== 'native') : null;

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { setText(String(reader.result)); setDone(''); };
    reader.onerror = () => setDone('Не удалось прочитать файл.');
    reader.readAsText(file);
    e.target.value = '';
  };

  const apply = () => {
    if (!plan) return;
    onApply(plan.items);
    setDone(`Готово: добавлено ${plan.added}, обновлено ${plan.updated}${mode === 'replace' ? `, удалено ${plan.removed}` : ''}.`);
    setText('');
  };

  const tabBtn = (k: 'export' | 'import', label: string) => (
    <button
      key={k}
      role="tab"
      aria-selected={tab === k}
      onClick={() => { setTab(k); setMsg(''); }}
      className={`neon neon-sm press h-9 flex-1 rounded-md border text-[14px] font-semibold ${tab === k ? 'neon-on' : 'text-muted'}`}
    >
      {label}
    </button>
  );

  const footer =
    tab === 'export' ? (
      <>
        <span className="min-w-0 flex-1 truncate text-[13px] text-muted" role="status">{msg || `К экспорту: ${exportCount}`}</span>
        <button className="press inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-surface2 px-3 text-[14px] font-semibold disabled:opacity-40" onClick={() => void copy()} disabled={!exportCount}>
          <Copy size={16} /><span className="hidden sm:inline">Копировать</span>
        </button>
        <button className={`${btnMain} inline-flex items-center gap-2`} onClick={download} disabled={!exportCount}>
          <Download size={16} />Скачать .json
        </button>
      </>
    ) : (
      <>
        <span className="min-w-0 flex-1 truncate text-[13px] text-muted" role="status">{done}</span>
        <button className={btnMain} onClick={apply} disabled={!plan}>Импортировать</button>
      </>
    );

  return (
    <Modal title="Экспорт и импорт данных" onClose={onClose} footer={footer}>
      <SyncPanel localCount={items.length} />

      <div className="glass-sm flex gap-1 rounded-lg border p-1" role="tablist">
        {tabBtn('export', 'Экспорт')}
        {tabBtn('import', 'Импорт')}
      </div>

      {(needBrief > 0 || needDetail > 0 || needSeasons > 0) && (
        <div className="flex flex-col gap-2.5 rounded-lg border border-accent bg-surface2 p-3">
          <div className="flex items-start gap-2 text-[13px]">
            <Sparkles size={16} className="mt-0.5 shrink-0 text-accent" />
            <span>
              {needBrief > 0
                ? `Из Shikimori импортировано ${needBrief} тайтлов без русских названий, постеров и количества серий. Их можно подтянуть автоматически.`
                : 'Из Shikimori можно подтянуть недостающие данные: сезоны, жанры и описания.'}
            </span>
          </div>
          {(needSeasons > 0 || needBrief > 0) && (
            <label className="flex cursor-pointer items-start gap-2 text-[13px] text-muted">
              <input type="checkbox" checked={withSeasons} onChange={(e) => setWithSeasons(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--accent)]" />
              <span>Объединить сезоны одного аниме в одну карточку и добавить недостающие сезоны как «В планах». Около секунды на тайтл, идёт в фоне.</span>
            </label>
          )}
          {needDetail > 0 && (
            <label className="flex cursor-pointer items-start gap-2 text-[13px] text-muted">
              <input type="checkbox" checked={withGenres} onChange={(e) => setWithGenres(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--accent)]" />
              <span>Подтянуть жанры и описания тоже. Это медленнее (около {detailMinutes} мин), идёт в фоне, можно остановить и продолжить позже.</span>
            </label>
          )}
          <button className={`${btnMain} self-start`} onClick={() => onEnrich({ genres: needDetail > 0 && withGenres, seasons: (needSeasons > 0 || needBrief > 0) && withSeasons })}>Дополнить данные</button>
        </div>
      )}

      {needTmdb > 0 && (
        <div className="flex flex-col gap-2.5 rounded-lg border border-accent bg-surface2 p-3">
          <div className="flex items-start gap-2 text-[13px]">
            <Sparkles size={16} className="mt-0.5 shrink-0 text-accent" />
            <span>Сериалы можно разбить на сезоны, а серии фильмов собрать во вселенные по данным TMDB. Проверить нужно тайтлов: {needTmdb}. Просмотренные серии разложатся по сезонам по порядку.</span>
          </div>
          <button className={`${btnMain} self-start`} onClick={onTmdb}>Разобрать сериалы и фильмы</button>
        </div>
      )}

      {tab === 'export' ? (
        <>
          <div className="flex items-center justify-between">
            <div className="text-[13px] text-muted">Выберите категории для экспорта</div>
            <div className="flex gap-3 text-[13px]">
              <button className="text-accent" onClick={() => setSelected(CATEGORY_KEYS.filter((k) => counts[k] > 0))}>Все</button>
              <button className="text-accent" onClick={() => setSelected([])}>Ничего</button>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {CATEGORY_KEYS.map((k) => (
              <CategoryRow key={k} cat={k} count={counts[k]} checked={selected.includes(k)} onChange={() => setSelected((s) => toggleIn(s, k))} />
            ))}
          </div>
          <Field label="Предпросмотр" htmlFor="export-json">
            <textarea id="export-json" readOnly rows={7} className={`${inputCls} h-auto py-2 font-mono text-[12px] leading-snug`} value={exportCount ? json : ''} placeholder="Отметьте хотя бы одну категорию" onFocus={(e) => e.target.select()} />
          </Field>
        </>
      ) : (
        <>
          <Field label="Файл" htmlFor="import-file">
            <input id="import-file" type="file" accept=".json,application/json" onChange={onFile} className="text-[13px] text-muted file:mr-3 file:h-9 file:rounded-lg file:border file:border-line file:bg-surface2 file:px-4 file:font-semibold file:text-fg" />
          </Field>
          <Field label="Или вставьте JSON" htmlFor="import-text">
            <textarea id="import-text" rows={5} className={`${inputCls} h-auto py-2 font-mono text-[12px] leading-snug`} value={text} onChange={(e) => { setText(e.target.value); setDone(''); }} placeholder='{ "schema": "mediatracker.export", "items": [ … ] }' />
          </Field>

          {parsedErr && <div role="alert" className="text-[13px] font-medium" style={{ color: 'var(--s-dropped)' }}>{parsedErr}</div>}

          {parsedOk && (
            <>
              <div className="text-[13px] text-muted">
                {parsedOk.source === 'shikimori' && 'Распознан экспорт списка Shikimori. '}Найдено тайтлов: {parsedOk.items.length}
                {parsedOk.skipped ? `, пропущено из-за ошибок: ${parsedOk.skipped}` : ''}. Выберите, что загрузить.
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {(Object.keys(incomingCounts) as Category[]).map((k) => (
                  <CategoryRow key={k} cat={k} count={incomingCounts[k] ?? 0} checked={importCats.includes(k)} onChange={() => setImportCats((s) => toggleIn(s, k))} />
                ))}
              </div>
              <div className="flex flex-col gap-2" role="radiogroup" aria-label="Режим импорта">
                {([
                  ['upsert', 'Добавить и заменить совпадающие', 'Новые тайтлы добавятся, а те, что уже есть (по id), заменятся версией из файла. Остальные ваши тайтлы не тронутся.'],
                  ['merge', 'Добавить и обновить новее', 'Новые тайтлы добавятся, существующие обновятся, если в файле версия новее.'],
                  ['replace', 'Заменить выбранные категории', 'Текущие тайтлы этих категорий будут удалены и заменены данными из файла.'],
                ] as const).map(([k, title, desc]) => (
                  <label key={k} className="flex cursor-pointer items-start gap-3 rounded-lg border p-3" style={{ borderColor: mode === k ? 'var(--accent)' : 'var(--line)' }}>
                    <input type="radio" name="import-mode" checked={mode === k} onChange={() => setMode(k)} className="mt-1 accent-[var(--accent)]" />
                    <span>
                      <span className="block text-[14px] font-semibold">{title}</span>
                      <span className="block text-[12px] text-muted">{desc}</span>
                    </span>
                  </label>
                ))}
              </div>
              {plan && (
                <div className="text-[13px]" style={mode === 'replace' ? { color: 'var(--s-hold)' } : undefined}>
                  {mode === 'replace' ? `Будет удалено: ${plan.removed}, загружено: ${plan.added}.` : `Будет добавлено: ${plan.added}, обновлено: ${plan.updated}.`}
                </div>
              )}
            </>
          )}
          {!parsed && done && <div className="text-[13px] font-medium" style={{ color: 'var(--s-progress)' }}>{done}</div>}
        </>
      )}
    </Modal>
  );
}
