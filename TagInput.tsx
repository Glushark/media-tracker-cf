import { useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { mergeTags, POPULAR_TAGS } from '@/lib/taxonomy';
import { inputCls } from './Modal';

interface Props {
  id: string;
  value: string[];
  onChange: (v: string[]) => void;
  /** теги, которые уже есть в библиотеке */
  known: string[];
}

/** Выбранные теги чипами, ввод своего тега по Enter или запятой, ниже подсказки из популярных и уже использованных. */
export function TagInput({ id, value, onChange, known }: Props) {
  const [text, setText] = useState('');
  const has = (t: string) => value.some((v) => v.toLowerCase() === t.toLowerCase());

  const suggestions = useMemo(() => {
    const q = text.trim().toLowerCase();
    return mergeTags(known, POPULAR_TAGS)
      .filter((t) => !has(t) && (!q || t.toLowerCase().includes(q)))
      .slice(0, 14);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, known, value]);

  const add = (raw: string) => {
    const t = raw.trim().replace(/^#+/, '');
    if (t && !has(t)) onChange([...value, t]);
    setText('');
  };

  return (
    <div className="flex flex-col gap-2">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((t) => (
            <span key={t} className="inline-flex h-8 items-center gap-1 rounded-full border border-accent bg-surface2 pl-3 pr-1 text-[13px]">
              #{t}
              <button type="button" onClick={() => onChange(value.filter((x) => x !== t))} aria-label={`Убрать тег ${t}`} className="grid h-6 w-6 place-items-center rounded-full text-muted">
                <X size={13} />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <input
          id={id}
          className={inputCls}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(text); }
            else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
          }}
          placeholder="#свой тег, Enter чтобы добавить"
        />
        <button type="button" onClick={() => add(text)} disabled={!text.trim()} aria-label="Добавить тег" className="press grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line bg-surface2 disabled:opacity-40">
          <Plus size={16} />
        </button>
      </div>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {suggestions.map((t) => (
            <button key={t} type="button" onClick={() => add(t)} className="press h-7 rounded-full border border-line bg-surface px-2.5 text-[12px] text-muted hover:text-fg">
              + #{t}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
