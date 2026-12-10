import type { Category, MediaItem, Status } from '@/types/media';

const DAY = 864e5;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);

interface Seed {
  id: string;
  title: string;
  category: Category;
  status: Status;
  year: number;
  genres: string[];
  current: number;
  total: number | null;
  score?: number;
  notes?: string;
  started?: number;
  finished?: number;
  updated: number;
}

const seeds: Seed[] = [
  { id: '1', title: 'Дюна: Часть вторая', category: 'movie', status: 'completed', year: 2024, genres: ['Фантастика', 'Драма'], current: 166, total: 166, score: 9, notes: 'Визуал и саундтрек на высоте.', started: 40, finished: 40, updated: 40 },
  { id: '2', title: 'Разделение', category: 'series', status: 'in_progress', year: 2022, genres: ['Триллер', 'Фантастика'], current: 14, total: 19, score: 9.5, notes: 'Смотрю по серии в неделю.', started: 30, updated: 0 },
  { id: '3', title: 'Провожающая в последний путь Фрирен', category: 'anime', status: 'in_progress', year: 2023, genres: ['Фэнтези', 'Драма'], current: 21, total: 28, score: 9, started: 12, updated: 1 },
  { id: '4', title: 'Сага о Винланде', category: 'manga', status: 'in_progress', year: 2005, genres: ['Исторический', 'Экшен'], current: 142, total: 210, score: 8.5, started: 60, updated: 2 },
  { id: '5', title: 'Берсерк', category: 'manga', status: 'on_hold', year: 1989, genres: ['Тёмное фэнтези', 'Экшен'], current: 364, total: 380, score: 10, notes: 'Жду продолжения.', started: 200, updated: 30 },
  { id: '6', title: 'Игра в кальмара', category: 'series', status: 'completed', year: 2021, genres: ['Триллер', 'Драма'], current: 9, total: 9, score: 7.5, started: 90, finished: 85, updated: 85 },
  { id: '7', title: 'Крушение любви', category: 'drama', status: 'in_progress', year: 2019, genres: ['Романтика', 'Комедия'], current: 9, total: 16, score: 8, started: 6, updated: 0 },
  { id: '8', title: 'Поднятие уровня в одиночку', category: 'manga', status: 'completed', year: 2018, genres: ['Экшен', 'Фэнтези'], current: 179, total: 179, score: 8, started: 120, finished: 70, updated: 70 },
  { id: '9', title: 'Унесённые призраками', category: 'movie', status: 'completed', year: 2001, genres: ['Фэнтези', 'Семейный'], current: 125, total: 125, score: 10, finished: 150, updated: 150 },
  { id: '10', title: 'Тетрадь смерти', category: 'anime', status: 'completed', year: 2006, genres: ['Триллер', 'Детектив'], current: 37, total: 37, score: 9, started: 160, finished: 140, updated: 140 },
  { id: '11', title: 'Пачинко', category: 'series', status: 'planned', year: 2022, genres: ['Драма', 'Исторический'], current: 0, total: 16, updated: 8 },
  { id: '12', title: 'Неоновое евангелие', category: 'anime', status: 'dropped', year: 1995, genres: ['Фантастика', 'Меха'], current: 9, total: 26, score: 6, notes: 'Не зашло по настроению, вернусь позже.', started: 100, updated: 95 },
  { id: '13', title: 'Дюна', category: 'book', status: 'in_progress', year: 1965, genres: ['Фантастика'], current: 312, total: 704, started: 20, updated: 3 },
  { id: '14', title: 'Добро пожаловать в Бесконечный Город', category: 'drama', status: 'planned', year: 2024, genres: ['Мелодрама'], current: 0, total: 12, updated: 2 },
  { id: '15', title: 'Бегущий по лезвию 2049', category: 'movie', status: 'in_progress', year: 2017, genres: ['Фантастика', 'Нуар'], current: 70, total: 164, started: 1, updated: 1 },
  { id: '16', title: 'Ван-Пис', category: 'manga', status: 'on_hold', year: 1997, genres: ['Приключения', 'Экшен'], current: 1050, total: null, score: 8.5, updated: 45 },
];

export const MOCK_ITEMS: MediaItem[] = seeds.map((s) => {
  const updatedAt = Date.now() - s.updated * DAY;
  return {
    id: s.id,
    title: s.title,
    category: s.category,
    status: s.status,
    year: s.year,
    genres: s.genres,
    tags: [],
    progress: { current: s.current, total: s.total },
    score: s.score ?? null,
    notes: s.notes ?? '',
    startedAt: s.started != null ? daysAgo(s.started) : null,
    finishedAt: s.finished != null ? daysAgo(s.finished) : null,
    createdAt: updatedAt,
    updatedAt,
    external: { source: 'manual' },
  };
});
