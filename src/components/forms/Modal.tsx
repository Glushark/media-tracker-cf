import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export const inputCls =
  'neon-field h-10 w-full min-w-0 rounded-lg border px-3 text-fg outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-60';
export const btnGhost = 'neon neon-sm press h-10 rounded-lg border px-4 text-[14px] font-semibold';
export const btnMain = 'neon neon-sm neon-btn press h-10 rounded-lg border px-5 text-[14px] font-semibold disabled:opacity-40';

export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[12px] font-semibold uppercase tracking-wider text-muted">{label}</label>
      {children}
      {hint && <div className="text-[12px] text-muted">{hint}</div>}
    </div>
  );
}

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}

/** Открытые окна: Esc закрывает только верхнее */
const stack: symbol[] = [];

/** На телефоне выезжает снизу шторкой, на десктопе по центру. Закрывается по Esc и клику на фон.
 * Живёт в body: внутри страницы с анимацией встало бы относительно неё, а не экрана. Открытое позже лежит выше. */
export function Modal({ title, onClose, children, footer }: Props) {
  useEffect(() => {
    const me = Symbol();
    stack.push(me);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && stack[stack.length - 1] === me) onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(me), 1);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div
        className="modal-in relative flex max-h-[92vh] w-full flex-col glass-neon rounded-t-2xl shadow-2xl sm:max-w-[600px] sm:rounded-2xl"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="flex items-center justify-between px-5 pb-1 pt-4">
          <h2 className="font-display text-[16px]">{title}</h2>
          <button onClick={onClose} aria-label="Закрыть" className="press grid h-9 w-9 place-items-center rounded-md text-muted"><X size={18} /></button>
        </div>
        <div className="modal-scroll flex flex-col gap-4 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex items-center gap-2 px-5 pb-4 pt-2">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
