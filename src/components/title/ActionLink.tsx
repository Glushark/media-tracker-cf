import { BookOpen, ExternalLink, Play } from 'lucide-react';
import type { MediaItem } from '@/types/media';
import { activeUrl } from '@/lib/seasons';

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
 * Если у тайтла есть ссылка, кнопка открывает её в новой вкладке. Без ссылки показывается только «Начать».
 */
export function ActionLink({ item, onBegin, compact, wide }: Props) {
  const reading = item.category === 'manga' || item.category === 'book';
  const finished = item.status === 'completed' || item.status === 'dropped';
  const started = item.progress.current > 0 || item.status === 'in_progress';
  const begin = !finished && !started;
  const href = activeUrl(item);

  const label = finished ? (reading ? 'Перечитать' : 'Пересмотреть') : started ? (reading ? 'Продолжить чтение' : 'Продолжить просмотр') : reading ? 'Начать читать' : 'Начать смотреть';
  // В узкой карточке остаётся одно «Продолжить», целиком надпись туда не влезает
  const [head, tail] = !finished && started ? [label.slice(0, 10), label.slice(10)] : [label, ''];
  const Icon = finished ? ExternalLink : reading ? BookOpen : Play;

  const cls = compact
    ? 'neon neon-sm btn-white press grid h-9 w-9 shrink-0 place-items-center rounded-md border'
    : `action-link neon neon-sm press inline-flex btn-white ${wide ? 'rounded-lg' : 'rounded-md'} h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap border px-1.5 text-[13px] font-semibold`;
  const content = (
    <>
      <Icon size={compact ? 16 : 15} className="shrink-0" />
      {!compact && (wide ? <span className="min-w-0 truncate">{label}</span> : <span className="whitespace-pre">{head}{tail && <span className="action-tail">{tail}</span>}</span>)}
    </>
  );

  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        title={label}
        aria-label={label}
        className={cls}
        onClick={(e) => { e.stopPropagation(); if (begin) onBegin(item.id); }}
      >
        {content}
      </a>
    );
  }
  if (begin) {
    return (
      <button type="button" title={label} aria-label={label} className={cls} onClick={(e) => { e.stopPropagation(); onBegin(item.id); }}>
        {content}
      </button>
    );
  }
  return null;
}
