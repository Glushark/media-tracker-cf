import { BookOpen, ExternalLink, Play } from 'lucide-react';
import type { MediaItem } from '@/types/media';
import { MAZKODI } from '@/lib/mazkodi';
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
 * завершено или брошено: «Открыть источник», а аниме на MAZKODI — «Пересмотреть».
 * Если у тайтла есть ссылка, кнопка открывает её в новой вкладке. Без ссылки показывается только «Начать».
 */
export function ActionLink({ item, onBegin, compact, wide }: Props) {
  const reading = item.category === 'manga' || item.category === 'book';
  const finished = item.status === 'completed' || item.status === 'dropped';
  const started = item.progress.current > 0 || item.status === 'in_progress';
  const begin = !finished && !started;
  const href = activeUrl(item);

  const label = finished ? (href?.startsWith(MAZKODI) ? 'Пересмотреть' : 'Открыть источник') : started ? (reading ? 'Продолжить чтение' : 'Продолжить просмотр') : reading ? 'Начать читать' : 'Начать смотреть';
  const Icon = finished ? ExternalLink : reading ? BookOpen : Play;

  const cls = compact
    ? 'neon neon-sm btn-white press grid h-9 w-9 shrink-0 place-items-center rounded-md border'
    : `neon neon-sm press inline-flex btn-white ${wide ? 'rounded-lg' : 'rounded-md'} h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap border px-1.5 text-[13px] font-semibold`;
  const content = (
    <>
      <Icon size={compact ? 16 : 15} className="shrink-0" />
      {!compact && (wide ? <span className="min-w-0 truncate">{label}</span> : label)}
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
