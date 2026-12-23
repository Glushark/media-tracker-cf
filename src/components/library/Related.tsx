import { useEffect, useRef, useState } from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import type { MediaItem } from '@/types/media';
import type { NewsApi } from '@/hooks/useNews';
import { loadRelated, missingParts, partWhen, type Part } from '@/lib/news';

const TYPE: Record<Part['type'], string> = { anime: 'Аниме', manga: 'Манга', ranobe: 'Ранобэ', movie: 'Фильм', season: 'Сезон' };

/** Части вселенной, которых нет в списке: полупрозрачные карточки с кнопками, как в «Новинках». */
export function Related({ name, members, items, api, open }: { name: string; members: MediaItem[]; items: MediaItem[]; api: NewsApi; open: boolean }) {
  const box = useRef<HTMLElement>(null);
  const [parts, setParts] = useState<Part[] | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open || parts) return;
    const ctrl = new AbortController();
    setError('');
    loadRelated(members, ctrl.signal).then(setParts, (e: unknown) => { if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : 'Не удалось загрузить.'); });
    return () => ctrl.abort();
    // Состав вселенной меняется при добавлении, но каталог от этого другим не станет: перечитывать не нужно
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, attempt]);

  // Блок внизу, а кнопка наверху: показываем, где он появился
  useEffect(() => { if (open) box.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [open, parts]);

  if (!open) return null;
  const missing = parts ? missingParts(parts, items) : [];
  return (
    <section ref={box} className="flex flex-col gap-3">
      {!parts && !error && <div role="status" className="flex items-center gap-2 text-[13px] text-muted"><Loader2 size={15} className="animate-spin" />Ищу всё, что связано с «{name}».</div>}
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-[13px]" style={{ color: 'var(--s-dropped)' }}>
          {error}<button type="button" onClick={() => setAttempt((n) => n + 1)} className="text-accent">Повторить</button>
        </div>
      )}
      {api.error && <div role="alert" className="text-[13px]" style={{ color: 'var(--s-dropped)' }}>{api.error}</div>}
      {parts && (missing.length === 0 ? (
        <div className="text-[13px] text-muted">Больше ничего не нашлось: всё, что знают каталоги, уже в списке.</div>
      ) : (
        <>
          <h3 className="font-display text-[15px]">Нет в списке <span className="tnum font-sans text-[13px] font-normal text-muted">· {missing.length}</span></h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
            {missing.map((p) => (
              <article key={p.key} aria-label={`Нет в списке: ${p.title}`} className="flex flex-col gap-2 rounded-xl border border-dashed border-line bg-surface p-2">
                <div className="relative aspect-[2/3] overflow-hidden rounded-lg bg-surface2 opacity-50">
                  {p.posterUrl && <img src={p.posterUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
                  <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wider text-white">{TYPE[p.type]}{p.main ? '' : ' · доп.'}</span>
                </div>
                <div className="flex flex-col gap-1 px-1 opacity-80">
                  <h4 className="line-clamp-2 text-[14px] font-semibold leading-snug">{p.title}</h4>
                  <div className="text-[12px] text-muted">{partWhen(p)}</div>
                </div>
                <div className="mt-auto flex flex-col gap-1.5 px-1 pb-1">
                  <button type="button" disabled={api.busy.has(p.key)} onClick={() => void api.accept(p, undefined, name)} className="neon neon-sm neon-btn press inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap rounded-md border px-2 text-[13px] font-semibold disabled:opacity-50">
                    <Plus size={14} />{api.busy.has(p.key) ? 'Добавляю…' : 'В планы'}
                  </button>
                  {p.skipped ? (
                    <div className="grid h-9 place-items-center text-[12px] text-muted">Не интересно</div>
                  ) : (
                    <button type="button" onClick={() => api.skip(p, members[0].id)} aria-label={`Не интересно: ${p.title}`} className="neon neon-sm btn-white press inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap rounded-md border px-2 text-[13px]"><X size={14} />Не интересно</button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </>
      ))}
    </section>
  );
}
