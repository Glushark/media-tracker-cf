/** Русские названия жанров MyAnimeList: Jikan отдаёт их по-английски. Незнакомые остаются как есть. */
const RU: Record<string, string> = {
  Action: 'Экшен', Adventure: 'Приключения', Comedy: 'Комедия', Drama: 'Драма', Fantasy: 'Фэнтези', Horror: 'Ужасы',
  Mystery: 'Детектив', Romance: 'Романтика', 'Sci-Fi': 'Научная фантастика', 'Slice of Life': 'Повседневность',
  Sports: 'Спорт', Supernatural: 'Сверхъестественное', Suspense: 'Триллер', Ecchi: 'Этти', Hentai: 'Хентай', Erotica: 'Эротика',
  Gourmet: 'Кулинария', 'Award Winning': 'Награждённое', 'Boys Love': 'BL', 'Girls Love': 'GL', 'Avant Garde': 'Авангард',
  Isekai: 'Исэкай', Mecha: 'Меха', Music: 'Музыка', School: 'Школа', Historical: 'Исторический', Military: 'Военное',
  Psychological: 'Психология', Seinen: 'Сэйнэн', Shounen: 'Сёнэн', Shoujo: 'Сёдзё', Josei: 'Дзёсэй', Kids: 'Детское',
  'Martial Arts': 'Боевые искусства', 'Super Power': 'Суперсила', Magic: 'Магия', Harem: 'Гарем', 'Reverse Harem': 'Обратный гарем',
  Reincarnation: 'Реинкарнация', 'Time Travel': 'Путешествия во времени', Vampire: 'Вампиры', Samurai: 'Самураи', Gore: 'Жестокость',
  Survival: 'Выживание', Mythology: 'Мифология', 'Idols (Female)': 'Идолы', 'Idols (Male)': 'Идолы', Iyashikei: 'Иясикэй',
  Parody: 'Пародия', Detective: 'Детектив', Anthropomorphic: 'Антропоморфизм', 'Team Sports': 'Командный спорт',
  'Combat Sports': 'Боевые виды спорта', 'Video Game': 'Видеоигры', Workplace: 'Работа', Villainess: 'Злодейка',
  'Love Polygon': 'Любовный многоугольник', 'Organized Crime': 'Организованная преступность', 'Otaku Culture': 'Культура отаку',
  'Performing Arts': 'Исполнительское искусство', Pets: 'Питомцы', 'Romantic Subtext': 'Романтический подтекст',
  Showbiz: 'Шоу-бизнес', 'Strategy Game': 'Стратегия', CGDCT: 'Милые девочки', 'Adult Cast': 'Взрослые герои',
  Delinquents: 'Хулиганы', Educational: 'Образовательное', 'Gag Humor': 'Юмор', 'High Stakes Game': 'Игра на высокие ставки',
  Medical: 'Медицина', 'Mahou Shoujo': 'Махо-сёдзё', Space: 'Космос', Racing: 'Гонки', Crossdressing: 'Переодевание',
  Childcare: 'Воспитание детей', 'Visual Arts': 'Изобразительное искусство', Anthology: 'Антология', 'Gender Bender': 'Смена пола',
  Thriller: 'Триллер', Cars: 'Машины', Demons: 'Демоны', Game: 'Игры', Police: 'Полиция', Dementia: 'Безумие', Yaoi: 'Яой', Yuri: 'Юри',
};

export const ruGenre = (name: string): string => RU[name] ?? name;
