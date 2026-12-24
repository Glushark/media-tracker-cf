import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Check, ChevronDown, Loader2, Plus } from 'lucide-react';
import type { Category, Status } from '@/types/media';
import { STATUSES } from '@/lib/constants';

const ORDER: Status[] = ['planned', 'in_progress', 'completed', 'on_hold', 'dropped'];
export const statusWord = (s: Status, c: Category) => (s === 'planned' ? STATUSES.planned.label : s === 'in_progress' ? (c === 'manga' || c === 'book' ? 'Читаю' : 'Смотрю') : STATUSES[s].label);

/** card — кнопка на карточке каталога, pill — пилюля как статус в окне тайтла, row — она же поменьше, для строк и новинок */
type Look = 'card' | 'pill' | 'row';
const LOOK: Record<Look, string> = {
  card: 'neon neon-sm neon-btn h-10 gap-1.5 rounded-lg border text-[13px]',
  pill: 'led-pill led-press h-9 gap-1.5 rounded-full text-[13px]',
  row: 'led-pill led-press h-8 gap-1 rounded-full text-[12px]',
};

interface Props {
  category: Category;
  title: string;
  busy?: boolean;
  look?: Look;
  /** Текущий статус: кнопка показывает его, а список его меняет. Без него это «Добавить в» */
  current?: Status;
  options?: Status[];
  onPick: (s: Status) => void;
  onOpenChange?: (open: boolean) => void;
}

/** Где список обрежется: край прокрутки, внутри которой он лежит, или нижнее меню телефона. */
function bounds(el: HTMLElement): [number, number] {
  let [top, bottom] = [0, window.innerHeight];
  const nav = document.querySelector('nav.fixed')?.getBoundingClientRect();
  if (nav?.height && !el.closest('[role=dialog]')) bottom = nav.top;
  const scroll = el.closest('.modal-scroll')?.getBoundingClientRect();
  return scroll ? [Math.max(top, scroll.top), Math.min(bottom, scroll.bottom)] : [top, bottom];
}

/** «Добавить в…» и смена статуса: список падает вниз, а если внизу нет места, раскрывается вверх. */
export function AddMenu({ category, title, busy, look = 'card', current, options = ORDER, onPick, onOpenChange }: Props) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => { onOpenChange?.(open); }, [open, onOpenChange]);
  useLayoutEffect(() => {
    if (!open || !root.current || !list.current) return;
    const box = root.current.getBoundingClientRect();
    const need = list.current.offsetHeight + 12;
    const [top, bottom] = bounds(root.current);
    const goUp = box.bottom + need > bottom && box.top - need > top;
    setUp(goUp);
    // Не влезает никуда: окно само прокрутится к списку
    if (!goUp && box.bottom + need > bottom) list.current.scrollIntoView({ block: 'nearest' });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    list.current?.querySelector('button')?.focus({ preventScroll: true });
    const out = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', out);
    return () => document.removeEventListener('pointerdown', out);
  }, [open]);

  const close = () => { setOpen(false); root.current?.querySelector('button')?.focus({ preventScroll: true }); };
  const onKey = (e: React.KeyboardEvent) => {
    if (!open) return;
    // Esc закрывает только список, а не окно под ним
    if (e.key === 'Escape') { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); close(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = [...(list.current?.querySelectorAll('button') ?? [])];
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    all[(at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus();
  };

  const led = (s: Status | undefined) => ({ '--led': s ? STATUSES[s].color : 'var(--accent)' }) as CSSProperties;
  const dot = <span className="led h-[7px] w-[7px] shrink-0 rounded-full" />;
  const pill = look !== 'card';
  return (
    <div ref={root} className={`relative ${open ? 'z-30' : ''}`} onClick={(e) => e.stopPropagation()} onKeyDown={onKey}>
      <button type="button" disabled={busy} aria-haspopup="menu" aria-expanded={open} aria-label={current ? `Статус «${title}»: ${STATUSES[current].label}. Изменить` : `Добавить «${title}» в…`} onClick={() => setOpen((v) => !v)} style={led(current)} className={`press flex w-full items-center justify-center whitespace-nowrap px-2 font-semibold ${LOOK[look]}`}>
        {busy ? <Loader2 size={14} className="animate-spin" /> : current ? dot : <Plus size={14} strokeWidth={2.6} />}
        {busy ? 'Добавляю…' : current ? STATUSES[current].label : 'Добавить в'}
        {!busy && <ChevronDown size={14} className={open ? 'rotate-180' : ''} />}
      </button>
      {open && (
        <div ref={list} role="menu" aria-label={current ? 'Сменить статус' : 'Куда добавить'} className={`add-menu absolute z-10 min-w-full border ${look === 'row' ? 'right-0 w-[168px]' : 'inset-x-0'} ${pill ? 'flex flex-col gap-1.5 rounded-2xl p-2' : 'rounded-xl p-1'} ${up ? 'bottom-full mb-1.5' : 'top-full mt-1.5'}`}>
          {options.map((s) => (
            <button key={s} type="button" role={current ? 'menuitemradio' : 'menuitem'} aria-checked={current ? s === current : undefined} onClick={() => { close(); if (s !== current) onPick(s); }} style={led(s)} className={pill ? `led-pill led-press flex h-8 w-full items-center justify-center gap-1.5 rounded-full text-[12px] font-semibold ${s === current ? 'is-on' : ''}` : 'flex h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-[13px] font-medium'}>
              {s === current ? <Check size={13} strokeWidth={3} /> : dot}{current ? STATUSES[s].label : statusWord(s, category)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
