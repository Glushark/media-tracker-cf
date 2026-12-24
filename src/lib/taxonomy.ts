import type { MediaItem } from '@/types/media';
import { normalizePoster } from './poster';

/**
 * Жанры: фиксированный список. Новые жанры из источников не создаются.
 * Всё, что не вошло в этот список (темы, демография, пометки), становится тегами.
 */
export const GENRES = [
  'Экшен', 'Приключения', 'Комедия', 'Драма', 'Мелодрама', 'Романтика', 'Фэнтези', 'Научная фантастика',
  'Ужасы', 'Мистика', 'Детектив', 'Триллер', 'Криминал', 'Исторический', 'Военный', 'Психологический',
  'Повседневность', 'Спорт', 'Музыка', 'Семейный', 'Биография', 'Документальный', 'Вестерн',
  'Этти', 'Эротика', 'Хентай',
] as const;

/** Частые теги: подсказки в форме. Свои теги тоже можно добавлять. */
export const POPULAR_TAGS = [
  'Сёнэн', 'Сёдзё', 'Сэйнэн', 'Дзёсэй', 'Исэкай', 'Школа', 'Меха', 'Гарем', 'Магия', 'Реинкарнация',
  'Боевые искусства', 'Самураи', 'Вампиры', 'Демоны', 'Космос', 'Киберпанк', 'Постапокалипсис', 'Антиутопия',
  'Путешествия во времени', 'Выживание', 'Мифология', 'Нуар', 'Зомби', 'Супергерои', 'Суперсила', 'Игры',
  'Кулинария', 'BL', 'GL', 'Трагедия', 'Тёмное фэнтези', 'Антигерой', 'Месть', 'Классика', 'Культовое',
  'Манхва', 'Маньхуа', 'Додзинси', 'Ваншот', 'Мультфильм', 'Для семьи', 'Пересмотреть',
];

const key = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/[.,;]+$/, '').replace(/\s+/g, ' ').trim();

interface Rule { g?: string[]; t?: string[] }
const RULES = new Map<string, Rule>();
const add = (names: string[], rule: Rule) => names.forEach((n) => RULES.set(key(n), rule));
const genre = (names: string[], ...g: string[]) => add(names, { g });
const tag = (names: string[], t: string) => add(names, { t: [t] });

GENRES.forEach((g) => genre([g], g));

// жанры: русские и английские названия из TMDB, Shikimori, MyAnimeList, AniList
genre(['боевик', 'action'], 'Экшен');
genre(['приключение', 'adventure'], 'Приключения');
genre(['экшен и приключения', 'боевик и приключения', 'action & adventure'], 'Экшен', 'Приключения');
genre(['юмор', 'gag humor', 'comedy'], 'Комедия');
genre(['drama'], 'Драма');
genre(['romance'], 'Романтика');
genre(['фентези', 'fantasy'], 'Фэнтези');
genre(['нф и фэнтези', 'нф и фентези', 'sci-fi & fantasy'], 'Научная фантастика', 'Фэнтези');
genre(['фантастика', 'нф', 'sci-fi', 'научная-фантастика'], 'Научная фантастика');
genre(['хоррор', 'horror'], 'Ужасы');
genre(['сверхъестественное', 'supernatural', 'мистерия'], 'Мистика');
genre(['mystery', 'тайна'], 'Детектив');
genre(['саспенс', 'suspense', 'thriller'], 'Триллер');
genre(['history', 'история', 'историческое'], 'Исторический');
genre(['военное', 'война и политика', 'war & politics', 'military'], 'Военный');
genre(['психологическое', 'психология', 'psychological'], 'Психологический');
genre(['slice of life'], 'Повседневность');
genre(['sports'], 'Спорт');
genre(['музыкальный', 'music'], 'Музыка');
genre(['биографический'], 'Биография');
genre(['ecchi'], 'Этти');
genre(['erotica'], 'Эротика');
genre(['hentai'], 'Хентай');
add(['тёмное фэнтези', 'dark fantasy'], { g: ['Фэнтези'], t: ['Тёмное фэнтези'] });
add(['трагедия'], { g: ['Драма'], t: ['Трагедия'] });
add(['полиция', 'police'], { g: ['Криминал'], t: ['Полиция'] });
add(['командный спорт', 'team sports'], { g: ['Спорт'], t: ['Командный спорт'] });
add(['боевые виды спорта', 'combat sports'], { g: ['Спорт'], t: ['Боевые виды спорта'] });
add(['детское', 'детский', 'kids'], { g: ['Семейный'], t: ['Детское'] });

// теги: темы и демография
tag(['сёнэн', 'сёнен', 'shounen', 'shonen'], 'Сёнэн');
tag(['сёдзё', 'shoujo', 'shojo'], 'Сёдзё');
tag(['сэйнэн', 'сэйнен', 'сейнен', 'seinen'], 'Сэйнэн');
tag(['дзёсэй', 'josei'], 'Дзёсэй');
tag(['меха', 'mecha'], 'Меха');
tag(['школа', 'school'], 'Школа');
tag(['исэкай', 'isekai'], 'Исэкай');
tag(['гарем', 'harem'], 'Гарем');
tag(['обратный гарем', 'reverse harem'], 'Обратный гарем');
tag(['магия', 'magic', 'махо-сёдзё', 'mahou shoujo'], 'Магия');
tag(['боевые искусства', 'martial arts'], 'Боевые искусства');
tag(['самураи', 'samurai'], 'Самураи');
tag(['вампиры', 'vampire'], 'Вампиры');
tag(['демоны', 'demons'], 'Демоны');
tag(['космос', 'space'], 'Космос');
tag(['игры', 'видеоигры', 'game', 'video game', 'стратегия', 'strategy game'], 'Игры');
tag(['пародия', 'parody'], 'Пародия');
tag(['суперсила', 'супер сила', 'super power'], 'Суперсила');
tag(['реинкарнация', 'reincarnation'], 'Реинкарнация');
tag(['путешествия во времени', 'time travel'], 'Путешествия во времени');
tag(['выживание', 'survival'], 'Выживание');
tag(['мифология', 'mythology'], 'Мифология');
tag(['кулинария', 'гурман', 'gourmet'], 'Кулинария');
tag(['яой', 'yaoi', 'bl', 'boys love'], 'BL');
tag(['юри', 'yuri', 'gl', 'girls love'], 'GL');
tag(['награждённое', 'award winning'], 'Награждённое');
tag(['анимация', 'мультфильм', 'animation'], 'Мультфильм');
tag(['жестокость', 'gore'], 'Жестокость');
tag(['культура отаку', 'otaku culture'], 'Культура отаку');

const DROP = new Set(['телевизионный фильм', 'tv movie'].map(key));

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export function mergeTags(a: string[], b: string[]): string[] {
  const seen = new Map<string, string>();
  [...a, ...b].forEach((t) => { const k = key(t); if (k && !seen.has(k)) seen.set(k, t.trim()); });
  return [...seen.values()];
}

/**
 * Приводит произвольные названия жанров к каноничным.
 * Известные попадают в genres (в порядке списка GENRES), всё остальное в tags.
 */
export function normalizeTaxonomy(raw: string[]): { genres: string[]; tags: string[] } {
  const g = new Set<string>();
  const tags: string[] = [];
  for (const r of raw) {
    const k = key(r);
    if (!k || DROP.has(k)) continue;
    const rule = RULES.get(k);
    if (rule) {
      rule.g?.forEach((x) => g.add(x));
      if (rule.t) tags.push(...rule.t);
    } else {
      tags.push(cap(r.trim()));
    }
  }
  return { genres: GENRES.filter((x) => g.has(x)), tags: mergeTags([], tags) };
}

const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Миграция сохранённых записей: жанры приводятся к канону, лишнее переезжает в теги. Повторный вызов ничего не меняет. */
export function normalizeItem(item: MediaItem): MediaItem {
  const { genres, tags } = normalizeTaxonomy(item.genres ?? []);
  const all = mergeTags(item.tags ?? [], tags).map((t) => t.replace(/^#+/, '')).filter(Boolean);
  // «Избранное» живёт отдельным флагом, а не тегом
  const isFav = (t: string) => t.trim().toLowerCase() === 'избранное';
  const merged = all.filter((t) => !isFav(t));
  const favorite = item.favorite || all.some(isFav) || undefined;
  const posterUrl = normalizePoster(item.posterUrl);
  if (same(genres, item.genres ?? []) && same(merged, item.tags ?? []) && favorite === item.favorite && posterUrl === item.posterUrl) return item;
  return { ...item, genres, tags: merged, favorite, posterUrl };
}
