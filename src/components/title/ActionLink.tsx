import { BookOpen, Clapperboard, ExternalLink, Info, Play, Search } from 'lucide-react';
import type { MediaItem } from '@/types/media';
import { useHbo } from '@/lib/hbo';
import { useTrailer } from '@/lib/trailers';
import { whereToWatch } from '@/lib/whereToWatch';

interface Props {
  item: MediaItem;
  /** Вызывается при нажатии «Начать»: тайтл переходит в «В процессе» */
  onBegin: (id: string) => void;
  /** Только иконка (для строки списка) */
  compact?: boolean;
  /** Высота 36px и текст в одну строку для карточек «Продолжить» */
  wide?: boolean;
}

/**
 * Кнопка, текст которой зависит от ситуации:
 * не начато: «Начать смотреть» (фильмы, сериалы, аниме, дорамы) или «Начать читать» (книги, манга);
 * начато: «Продолжить просмотр» или «Продолжить чтение»;
 * завершено или брошено: «Пересмотреть» или «Перечитать».
 * Если у тайтла есть ссылка, кнопка открывает её в новой вкладке. Без ссылки на ней лупа, и она ищет в Google, где посмотреть:
 * статус при этом не меняется, ведь ещё неизвестно, нашлось ли. У анонсов — «Трейлер», а если его ещё нет, «Подробнее»: страница тайтла в каталоге.
 */
export function ActionLink({ item, onBegin, compact, wide }: Props) {
  const reading = item.category === 'manga' || item.category === 'book';
  const finished = item.status === 'completed' || item.status === 'dropped';
  const started = item.progress.current > 0 || item.status === 'in_progress';
  const begin = !finished && !started;
  useHbo(); // каталог загружается позже карточек
  const place = whereToWatch(item);
  const { search } = place;
  const soon = !!place.soon && !finished;
  const trailer = useTrailer(item, soon);

  const label = soon ? (trailer ? 'Трейлер' : 'Подробнее') : search && begin ? (reading ? 'Где почитать' : 'Где посмотреть') : finished ? (reading ? 'Перечитать' : 'Пересмотреть') : started ? (reading ? 'Продолжить чтение' : 'Продолжить просмотр') : reading ? 'Начать читать' : 'Начать смотреть';
  // В узкой карточке остаётся одно «Продолжить», целиком надпись туда не влезает
  const [head, tail] = !finished && started && !soon ? [label.slice(0, 10), label.slice(10)] : [label, ''];
  const hint = search ? `${label}: поиск в Google` : place.on ? `${label} на ${place.on}` : label;
  const Icon = soon ? (trailer ? Clapperboard : Info) : search ? Search : finished ? ExternalLink : reading ? BookOpen : Play;

  const cls = compact
    ? 'neon neon-sm btn-white press grid h-9 w-9 shrink-0 place-items-center rounded-md border'
    : `action-link neon neon-sm press inline-flex btn-white ${wide ? 'rounded-lg' : 'rounded-md'} h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap border px-1.5 text-[13px] font-semibold`;
  const content = (
    <>
      <Icon size={compact ? 16 : 15} className="shrink-0" />
      {!compact && (wide ? <span className="min-w-0 truncate">{label}</span> : <span className="whitespace-pre">{head}{tail && <span className="action-tail">{tail}</span>}</span>)}
    </>
  );

  return (
    <a
      href={(soon && trailer) || place.url}
      target="_blank"
      rel="noopener noreferrer"
      title={hint}
      aria-label={hint}
      className={cls}
      onClick={(e) => { e.stopPropagation(); if (begin && !search && !soon) onBegin(item.id); }}
    >
      {content}
    </a>
  );
}
