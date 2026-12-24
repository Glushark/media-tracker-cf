import type { Category, Release, SortKey, Status } from '@/types/media';

export interface CategoryConfig {
  label: string;
  /** короткое имя для бейджей и подписей */
  short: string;
  /** единица прогресса */
  unit: string;
  /** на сколько единиц увеличивает кнопка «+» */
  step: number;
  stepLabel: string;
  /** минут на одну единицу прогресса (для счётчика потраченного времени) */
  minutesPerUnit: number;
  hue: number;
}

export const CATEGORIES: Record<Category, CategoryConfig> = {
  movie: { label: 'Фильмы', short: 'Фильмы', unit: 'мин', step: 15, stepLabel: '+15 мин', minutesPerUnit: 1, hue: 215 },
  series: { label: 'Сериалы', short: 'Сериалы', unit: 'сер.', step: 1, stepLabel: '+1 серия', minutesPerUnit: 50, hue: 20 },
  anime: { label: 'Аниме', short: 'Аниме', unit: 'сер.', step: 1, stepLabel: '+1 серия', minutesPerUnit: 24, hue: 330 },
  drama: { label: 'Дорамы', short: 'Дорамы', unit: 'сер.', step: 1, stepLabel: '+1 серия', minutesPerUnit: 65, hue: 170 },
  manga: { label: 'Манга', short: 'Манга', unit: 'гл.', step: 1, stepLabel: '+1 глава', minutesPerUnit: 6, hue: 270 },
  book: { label: 'Книги', short: 'Книги', unit: 'стр.', step: 20, stepLabel: '+20 стр.', minutesPerUnit: 2, hue: 45 },
};

export const CATEGORY_KEYS = Object.keys(CATEGORIES) as Category[];

export const STATUSES: Record<Status, { label: string; color: string }> = {
  in_progress: { label: 'В процессе', color: 'var(--s-progress)' },
  planned: { label: 'Запланировано', color: 'var(--s-planned)' },
  completed: { label: 'Завершено', color: 'var(--s-completed)' },
  on_hold: { label: 'Приостановлено', color: 'var(--s-hold)' },
  dropped: { label: 'Брошено', color: 'var(--s-dropped)' },
};

export const RELEASES: Record<Release, { label: string; color: string }> = {
  released: { label: 'Вышло', color: 'var(--s-progress)' },
  ongoing: { label: 'Онгоинг', color: 'var(--s-completed)' },
  announced: { label: 'Анонс', color: 'var(--s-dropped)' },
};

export const RELEASE_KEYS = Object.keys(RELEASES) as Release[];

export const STATUS_KEYS = Object.keys(STATUSES) as Status[];

export const SORTS: Record<SortKey, string> = {
  updated: 'По обновлению',
  score: 'По оценке',
  title: 'По названию',
};
