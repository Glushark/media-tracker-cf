import { useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import type { MediaItem } from '@/types/media';
import type { NewsApi } from '@/hooks/useNews';
import { useRelated, type MissingPart } from '@/hooks/useRelated';
import { mergeMissing, type Universe, type UniverseSort } from '@/lib/universe';
import type { TitleViewProps } from '../title/GridCard';
import { ListRow } from '../title/ListRow';
import { MissingCard } from './Related';
import { ShelfCard } from './ShelfCard';

interface Props {
  universe: Universe;
  /** Все тайтлы: по ним видно, чего в списке нет */
  items: MediaItem[];
  /** Тайтлы вселенной, прошедшие фильтры, в порядке показа */
  visible: MediaItem[];
  /** Порядок показа; null, если выбрана другая сортировка: тогда недостающее встаёт в конец блока */
  order: UniverseSort | null;
  view: 'grid' | 'list';
  related: boolean;
  /** Подходит ли недостающая часть под фильтры и поиск */
  accepts: (p: MissingPart) => boolean;
  api: NewsApi;
  selected: Set<string>;
  cardProps: Omit<TitleViewProps, 'item' | 'place' | 'selected'>;
}

const blockOf = (p: MissingPart) => (p.type === 'manga' || p.type === 'ranobe' ? 'sources' : p.main ? 'main' : 'side');

/** Открытая вселенная: порядок просмотра, первоисточник и дополнительное. Недостающее встаёт на своё место в этих же блоках. */
export function UniverseView({ universe: u, items, visible, order, view, related, accepts, api, selected, cardProps }: Props) {
  const { missing, loading, loaded, error, retry } = useRelated(u.items, items, related);
  // Номер считается по всей вселенной, поэтому фильтры и поиск его не сбивают
  const places = useMemo(() => new Map(u.main.map((i, n) => [i.id, n + 1])), [u]);
  const shownMissing = cardProps.selectable ? [] : missing.filter(accepts);
  const blocks = ([['main', ''], ['sources', 'Первоисточник'], ['side', 'Дополнительно']] as const).map(([key, title]) => {
    const ids = new Set(u[key].map((i) => i.id));
    const own = visible.filter((i) => ids.has(i.id));
    const extra = shownMissing.filter((p) => blockOf(p) === key);
    return { key, title, own, extra };
  }).filter((b) => b.own.length || b.extra.length);

  const missingCard = (p: MissingPart) => <MissingCard key={p.key} part={p} api={api} universe={u.name} holderId={p.itemId ?? u.items[0].id} />;
  return (
    <div className="flex flex-col gap-4">
      {loading && <div role="status" className="flex items-center gap-2 text-[13px] text-muted"><Loader2 size={15} className="animate-spin" />Ищу, чего не хватает во вселенной «{u.name}».</div>}
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-[13px]" style={{ color: 'var(--s-dropped)' }}>
          {error}<button type="button" onClick={retry} className="text-accent">Повторить</button>
        </div>
      )}
      {related && api.error && <div role="alert" className="text-[13px]" style={{ color: 'var(--s-dropped)' }}>{api.error}</div>}
      {loaded && !cardProps.selectable && (missing.length === 0
        ? <div className="text-[13px] text-muted">Больше ничего не нашлось: всё, что знают каталоги, уже в списке.</div>
        : <div className="text-[13px] text-muted">Нет в списке: {missing.length}. Они полупрозрачные и стоят на своих местах.</div>)}
      {/* Короткие блоки встают рядом, длинные занимают всю ширину */}
      <div className="flex flex-wrap items-start gap-x-8 gap-y-5">
        {blocks.map(({ key, title, own, extra }) => (
          <section key={key} className={`flex min-w-0 max-w-full flex-col gap-2.5 ${key === 'main' || view === 'list' ? 'w-full' : ''}`}>
            {title && <h3 className="font-display text-[15px]">{title}</h3>}
            {view === 'list' && own.length > 0 && (
              <div className="glass overflow-hidden rounded-xl border">
                {own.map((i) => <ListRow key={i.id} item={i} place={places.get(i.id)} selected={selected.has(i.id)} {...cardProps} />)}
              </div>
            )}
            {(view === 'grid' || extra.length > 0) && (
              <div className="flex flex-wrap gap-3">
                {view === 'list' ? extra.map(missingCard) : mergeMissing(own, extra, order).map((x) => ('key' in x ? missingCard(x) : (
                  <ShelfCard key={x.id} item={x} place={places.get(x.id)} isNext={x.id === u.next?.id} selected={selected.has(x.id)} {...cardProps} />
                )))}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
