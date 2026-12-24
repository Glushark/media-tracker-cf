import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, Loader2, Plus } from 'lucide-react';
import type { Category, Status } from '@/types/media';
import { STATUSES } from '@/lib/constants';

const ORDER: Status[] = ['planned', 'in_progress', 'completed', 'on_hold', 'dropped'];
export const statusWord = (s: Status, c: Category) => (s === 'planned' ? 'В планы' : s === 'in_progress' ? (c === 'manga' ? 'Читаю' : 'Смотрю') : STATUSES[s].label);

interface Props { category: Category; title: string; busy: boolean; onPick: (s: Status) => void; onOpenChange?: (open: boolean) => void }

/** «Добавить в…»: список падает вниз, а если внизу экрана нет места, раскрывается вверх. */
export function AddMenu({ category, title, busy, onPick, onOpenChange }: Props) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => { onOpenChange?.(open); }, [open, onOpenChange]);
  useLayoutEffect(() => {
    if (!open || !root.current || !list.current) return;
    const box = root.current.getBoundingClientRect();
    const need = list.current.offsetHeight + 12;
    const nav = document.querySelector('nav.fixed')?.getBoundingClientRect();
    const floor = nav && nav.height ? nav.top : window.innerHeight;
    setUp(box.bottom + need > floor && box.top > need);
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

  return (
    <div ref={root} className="relative" onClick={(e) => e.stopPropagation()} onKeyDown={onKey}>
      <button type="button" disabled={busy} aria-haspopup="menu" aria-expanded={open} aria-label={`Добавить «${title}» в…`} onClick={() => setOpen((v) => !v)} className="neon neon-sm neon-btn press flex h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-2 text-[13px] font-semibold">
        {busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} strokeWidth={2.6} />}
        {busy ? 'Добавляю…' : 'Добавить в'}
        {!busy && <ChevronDown size={14} className={open ? 'rotate-180' : ''} />}
      </button>
      {open && (
        <div ref={list} role="menu" aria-label="Куда добавить" className={`add-menu absolute inset-x-0 z-10 rounded-xl border p-1 ${up ? 'bottom-full mb-1.5' : 'top-full mt-1.5'}`}>
          {ORDER.map((s) => (
            <button key={s} type="button" role="menuitem" onClick={() => { setOpen(false); onPick(s); }} className="flex h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-[13px] font-medium">
              <span className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: STATUSES[s].color, boxShadow: `0 0 6px ${STATUSES[s].color}` }} />{statusWord(s, category)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
