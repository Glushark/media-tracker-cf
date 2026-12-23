import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Plus, RefreshCw, X } from 'lucide-react';
import type { Category, MediaItem } from '@/types/media';
import type { NewsApi } from '@/hooks/useNews';
import { partWhen, type NewsItem } from '@/lib/news';
import { relDate } from '@/lib/progress';
import { Franchise } from './Franchise';

const LIMIT = 4;
const reason = (n: NewsItem) => (n.type === 'season' ? 'Следующий сезон того, что вы досмотрели' : `${n.type === 'movie' ? 'Та же серия' : 'Та же франшиза'}: ${n.sourceTitle}`);

/** Следующие части того, что досмотрено. Ничего не добавляется без кнопки «В планы». */
export function News({ api, items, tab }: { api: NewsApi; items: MediaItem[]; tab: Category | 'all' }) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<NewsItem | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const cat = (n: NewsItem): Category => (n.type === 'season' ? items.find((i) => i.id === n.itemId)?.category ?? 'series' : n.type === 'movie' ? 'movie' : 'anime');
  const list = tab === 'all' ? api.news : api.news.filter((n) => cat(n) === tab);
  const checking = api.progress != null;
  const shown = all ? list : list.slice(0, LIMIT);

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="font-display text-[15px]">Новинки{list.length > 0 && <span className="tnum font-sans text-[13px] font-normal text-muted"> · {list.length}</span>}</h2>
        <span className="ml-auto text-[12px] text-muted">{!checking && api.checkedAt ? `Проверено ${relDate(api.checkedAt)}` : ''}</span>
        <button type="button" disabled={checking} onClick={() => void api.check()} className="neon neon-sm btn-white press inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold disabled:opacity-70">
          <RefreshCw size={13} className={checking ? 'animate-spin' : ''} />
          <span className="tnum" aria-live="polite">{checking ? `Проверяю… ${Math.round((api.progress ?? 0) * 100)}%` : 'Проверить'}</span>
        </button>
      </div>
      {api.error && <div role="alert" className="mb-3 text-[13px]" style={{ color: 'var(--s-dropped)' }}>{api.error}</div>}
      {list.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-line p-4 text-center text-[13px] text-muted">
          {checking ? 'Ищу, что идёт следом за досмотренным.' : api.checkedAt ? <><Check size={15} />Ничего нового.</> : 'Здесь появятся следующие сезоны и части того, что вы досмотрели.'}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {shown.map((n) => (
            <article key={n.key} className="neon relative flex min-w-0 cursor-pointer gap-3 rounded-xl border p-3">
              <div className="h-[104px] w-[70px] shrink-0 overflow-hidden rounded-lg bg-surface2">
                {n.posterUrl && <img src={n.posterUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <h3 className="line-clamp-2 text-[14px] font-semibold leading-snug">
                  {/* Невидимая область кнопки накрывает всю карточку; «В планы» и «Не интересно» лежат выше неё */}
                  <button type="button" aria-haspopup="dialog" onClick={() => setOpen(n)} className="text-left"><span className="absolute inset-0 z-[1]" aria-hidden="true" />{n.title}</button>
                </h3>
                <div className="text-[12px] text-accent">{partWhen(n)}</div>
                <div className="line-clamp-1 text-[12px] text-muted">{reason(n)}</div>
                <div className="relative z-[2] mt-auto flex w-fit gap-2 pt-1.5">
                  <button type="button" disabled={api.busy.has(n.key)} onClick={() => void api.accept(n, n.sourceId)} className="neon neon-sm neon-btn press inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-md border px-3 text-[13px] font-semibold disabled:opacity-50">
                    <Plus size={14} />{api.busy.has(n.key) ? 'Добавляю…' : 'В планы'}
                  </button>
                  <button type="button" onClick={() => api.skip(n, n.sourceId)} aria-label={`Не интересно: ${n.title}`} className="neon neon-sm btn-white press inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-md border px-2.5 text-[13px]">
                    <X size={14} />Не интересно
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      {list.length > LIMIT && (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-3 text-[13px] text-accent">{all ? 'Свернуть' : `Показать ещё ${list.length - LIMIT}`}</button>
      )}
      {/* В body: у страницы есть анимация появления, и внутри неё окно встало бы относительно страницы, а не экрана */}
      {open && createPortal(<Franchise news={open} rows={api.family(open)} api={api} onClose={close} />, document.body)}
    </section>
  );
}
