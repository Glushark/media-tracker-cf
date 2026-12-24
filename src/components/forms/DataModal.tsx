import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { Copy, Download } from 'lucide-react';
import type { Category, MediaItem } from '@/types/media';
import { CATEGORIES, CATEGORY_KEYS } from '@/lib/constants';
import { buildExport, downloadText, mergeImport, parseImport, type ImportMode } from '@/lib/io';
import { btnMain, Field, inputCls, Modal } from './Modal';

interface Props {
  tab: 'export' | 'import';
  items: MediaItem[];
  onApply: (items: MediaItem[]) => void;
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

/** Экспорт списка в файл или импорт из файла. */
export function DataModal({ tab, items, onApply, onClose }: Props) {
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
    setDone(`Готово: добавлено ${plan.added}, обновлено ${plan.updated}${mode === 'replace' ? `, удалено ${plan.removed}` : ''}.${parsedOk?.source === 'shikimori' ? ' Русские названия и постеры: «Порядок в библиотеке».' : ''}`);
    setText('');
  };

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
    <Modal title={tab === 'export' ? 'Экспорт' : 'Импорт'} onClose={onClose} footer={footer}>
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
