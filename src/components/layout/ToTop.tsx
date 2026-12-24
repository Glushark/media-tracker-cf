import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

/** «Наверх»: появляется, когда страница пролистана. На ПК стоит внизу боковой панели, на телефоне над нижним меню. */
export function ToTop({ className }: { className: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const update = () => setShown(window.scrollY > 300);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  if (!shown) return null;
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (
    <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' })} className={`neon neon-sm neon-btn press items-center gap-2 rounded-lg border font-medium ${className}`}>
      <ArrowUp size={18} />Наверх
    </button>
  );
}
