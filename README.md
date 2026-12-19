# Медиатрекер

Трекер фильмов, сериалов, аниме, дорам, манги и книг. React, TypeScript, Tailwind CSS, Lucide.
Данные хранятся в `localStorage`, экспорт и импорт работают через JSON.

## Запуск

```bash
npm install
cp .env.example .env     # по желанию: добавьте ключ TMDB
npm run dev
```

Сборка: `npm run build`, предпросмотр сборки: `npm run preview`.

## Автозаполнение через внешние API

Поиск идёт по цепочке: если первый источник недоступен или ничего не нашёл, берётся следующий.

| Категории | Источники | Ключ |
|---|---|---|
| Фильмы, сериалы, дорамы | TMDB (названия и описания по-русски) | нужен `VITE_TMDB_API_KEY` ([получить](https://www.themoviedb.org/settings/api)) |
| Аниме, манга/манхва | Shikimori (русские названия, жанры), запасной Jikan (MyAnimeList) | не нужен |
| Книги | Google Books (русские издания), запасной Open Library | не нужен |

В форме нужно ввести название и нажать «Найти». Выбранный результат заполняет постер, описание, год, жанры и общее количество (минуты, серии, главы или страницы). У аниме и манги жанры подтягиваются все, включая темы и демографию (исэкай, сэйнэн и так далее).

Контент 18+ по умолчанию скрыт. Чтобы он находился, отметьте «Показывать контент 18+ в результатах поиска» под строкой названия (настройка запоминается в браузере).

Ключ TMDB, заданный через `VITE_*`, вшивается в код при `npm run build`. Для личного использования это нормально, для публичного сайта проксируйте запросы через свой сервер.

### Shikimori через прокси

Shikimori открывается не из всех сетей. Поэтому запросы к нему сначала идут через адрес `/shiki` вашего же сайта:
на Netlify это правило из `public/_redirects` (работает и при загрузке готовой папки `dist` перетаскиванием), а при `npm run dev` его заменяет прокси в `vite.config.ts`.
Если прокси недоступен, приложение пробует обратиться к shikimori.one напрямую. Если Shikimori не отвечает совсем, поиск идёт через MyAnimeList и AniList.
Для найденных там тайтлов русское название, жанры и описание подтягиваются из Shikimori по id MyAnimeList, как только он снова доступен.

## Жанры, теги, ссылки, выбор

- **Жанры** выбираются только из фиксированного списка (`src/lib/taxonomy.ts`, константа `GENRES`). Жанры из TMDB, Shikimori, MyAnimeList и AniList приводятся к нему автоматически: «НФ и Фэнтези» превращается в «Научная фантастика» и «Фэнтези», «боевик» в «Экшен».
- **Теги** для всего остального: темы, демография, свои пометки (Исэкай, Школа, Сэйнэн, «Пересмотреть»). Неизвестные слова из источников попадают в теги, а не в жанры. В форме есть подсказки, в библиотеке можно фильтровать и по жанру, и по тегу.
- **Миграция:** при загрузке уже сохранённые тайтлы приводятся к этой схеме (повторный запуск ничего не меняет).
- **Ссылка** у тайтла открывается кнопкой на карточке: «Начать смотреть» или «Начать читать» (пока не начато, нажатие переводит в «В процессе»), «Продолжить просмотр» или «Продолжить чтение» (если начато), «Открыть источник» (завершено или брошено). При выборе результата поиска ссылка подставляется сама.
- **Выбор нескольких:** кнопка «Выбрать» в библиотеке, затем отметить тайтлы и «Удалить» (с подтверждением). Удаляются только отмеченные тайтлы, которые видны при текущих фильтрах.

## Импорт списка из Shikimori

В «Данные» → «Импорт» можно загрузить экспорт своего списка с Shikimori (JSON с полями `target_id`, `target_type`, `status`, `score`). Статусы, оценки, избранное и прогресс переносятся, повторный импорт не затирает уже внесённые правки.
В экспорте нет русских названий, постеров и количества серий, поэтому после импорта появляется кнопка «Дополнить данные»: она в фоне запрашивает их у Shikimori (до 50 тайтлов за запрос) и при желании жанры и описания (по одному запросу на тайтл, около 750 мс на каждый). Процесс можно остановить и продолжить позже, прогресс сохраняется. Для работы нужен доступ к Shikimori (на Netlify через прокси `/shiki`, см. выше).

## Структура

```
src/
├─ types/media.ts           типы: MediaItem, Status, Category, Filters
├─ lib/
│  ├─ constants.ts          категории (единицы прогресса, шаг «+»), статусы
│  ├─ progress.ts           applyDelta: +1 серия, авто-статус и даты
│  ├─ stats.ts              статистика для дашборда
│  ├─ enrich.ts             фоновое дозаполнение тайтлов из Shikimori
│  ├─ taxonomy.ts           список жанров, приведение жанров из источников к канону, миграция
│  └─ io.ts                 экспорт и импорт JSON (все данные или выбранные категории)
├─ data/
│  ├─ repository.ts         интерфейс TitleRepository
│  ├─ local.repository.ts   реализация на localStorage
│  └─ mock.ts               демо-данные первого запуска
├─ providers/               TMDB, Shikimori, Jikan, Google Books, Open Library за общим интерфейсом MetadataProvider
├─ hooks/                   useTitles (состояние + репозиторий), useFilters
└─ components/              layout, dashboard, library, title (карточки), forms (модальные окна)
```

## Подключение Supabase

Весь доступ к данным идёт через `TitleRepository`, UI о хранилище ничего не знает.

1. Таблица:

```sql
create table titles (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users,
  data jsonb not null,            -- весь MediaItem
  updated_at bigint not null
);
alter table titles enable row level security;
create policy "own rows" on titles for all using (user_id = auth.uid()) with check (user_id = auth.uid());
```

2. `npm i @supabase/supabase-js`, затем `src/data/supabase.repository.ts`:

```ts
import { createClient } from '@supabase/supabase-js';
import type { MediaItem } from '@/types/media';
import type { TitleRepository } from './repository';

const sb = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);

export const supabaseRepository: TitleRepository = {
  async list() {
    const { data, error } = await sb.from('titles').select('data');
    if (error) throw error;
    return data.map((r) => r.data as MediaItem);
  },
  async upsert(item) {
    const { error } = await sb.from('titles').upsert({ id: item.id, data: item, updated_at: item.updatedAt });
    if (error) throw error;
  },
  async remove(id) {
    const { error } = await sb.from('titles').delete().eq('id', id);
    if (error) throw error;
  },
  async removeMany(ids) {
    const { error } = await sb.from('titles').delete().in('id', ids);
    if (error) throw error;
  },
  async replaceAll(items) {
    await sb.from('titles').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    const { error } = await sb.from('titles').upsert(items.map((i) => ({ id: i.id, data: i, updated_at: i.updatedAt })));
    if (error) throw error;
  },
};
```

3. В `App.tsx` передайте репозиторий: `useTitles(supabaseRepository)`. Идентификаторы должны быть UUID (`newId()` уже их генерирует, а демо-данные с id `1`, `2` … в Supabase не загружайте). Для входа понадобится экран авторизации (`sb.auth`).

Firebase подключается так же: достаточно реализовать те же четыре метода.

## Формат экспорта

```json
{
  "schema": "mediatracker.export",
  "version": 1,
  "exportedAt": "2026-12-09T07:00:00.000Z",
  "categories": ["anime", "manga"],
  "count": 12,
  "items": [ { "id": "…", "title": "…", "category": "anime", "progress": { "current": 3, "total": 12 } } ]
}
```

Импорт принимает и этот формат, и обычный массив тайтлов, а также плоские поля `current` и `total` из веб-прототипа.

## Установка как приложения (PWA)

Приложение собрано как PWA: работает офлайн и ставится на ПК, iPhone и Android. Для установки его нужно разместить на HTTPS-адресе (на `localhost` ставится только на ПК).

```bash
npm run build      # результат в папке dist
```

Хостинг статики (бесплатно): Cloudflare Pages, Netlify, Vercel или GitHub Pages. Папка публикации `dist`, команда сборки `npm run build`. Ключ TMDB задайте в настройках хостинга как переменную `VITE_TMDB_API_KEY`. На GitHub Pages с адресом вида `user.github.io/repo/` в `vite.config.ts` добавьте `base: '/repo/'` и поменяйте `start_url` и `scope` на тот же путь.

Установка: ПК (Chrome, Edge) — значок установки в адресной строке; iPhone (Safari) — «Поделиться» → «На экран Домой»; Android (Chrome) — меню → «Установить приложение».

Списки хранятся отдельно на каждом устройстве. Для общего списка подключите Supabase (раздел выше), а пока переносите данные через «Данные» → экспорт и импорт.

## Сезоны

У тайтла может быть несколько сезонов (карточка «Редактировать» → «Сезоны» → «Разбить на сезоны»). У каждого сезона свои статус, серии и всего. Общие статус, прогресс и даты считаются по сезонам, а «+1 серия» и «Начать» применяются к текущему сезону. На карточке видно «Сезон 2 из 3», а кнопка «Продолжить» открывает ссылку текущего сезона.

Для списка из Shikimori: «Данные» → «Дополнить данные» → «Объединить сезоны». Приложение запрашивает франшизу каждого аниме (`/api/animes/:id/franchise`), объединяет связанные ТВ-сезоны в одну карточку, а сезоны, которых нет в вашем списке, добавляет как «В планах». Фильмы, OVA и спешлы остаются отдельными карточками. Повторный импорт того же списка не создаёт сезоны заново.

## Статус выхода

Отдельно от вашего статуса просмотра у каждого тайтла есть статус выхода: «Вышло», «Онгоинг», «Анонс» (поле `release`, для любой категории). Он подтягивается при автозаполнении (TMDB, Shikimori, MyAnimeList, AniList) и при дополнении данных из Shikimori, а в окне тайтла его можно задать вручную. В библиотеке есть фильтр «Выход», на карточках показываются метки «Онгоинг» и «Анонс». У тайтла с сезонами выход считается по сезонам.

## Публикация на Cloudflare Pages

Бесплатно, без ограничений по трафику. Папка `functions/` содержит прокси для Shikimori (аналог `/shiki/*` из `public/_redirects` на Netlify).

1. Залей проект в репозиторий GitHub (файл `.env` не заливать).
2. На dash.cloudflare.com открой Workers & Pages, затем Create, Pages, Connect to Git и выбери репозиторий.
3. Build command: `npm run build`, Build output directory: `dist`.
4. Необязательно: в Environment variables добавь `VITE_TMDB_API_KEY` и `NODE_VERSION` = `20`.
5. Save and Deploy. Сайт откроется по адресу `https://имя-проекта.pages.dev`.

## Синхронизация между устройствами (Cloudflare D1)

Список хранится в localStorage на каждом устройстве **и** в общей базе D1 у Worker. Изменения уходят на сервер через пару секунд,
устройства сверяются при открытии, при появлении сети и раз в минуту. При конфликте побеждает более свежий `updatedAt`.

- Код: `worker/index.ts` (API `/api/items`, `/api/stats`), `src/data/sync.ts` (синхронизация), `src/components/forms/SyncPanel.tsx` (ключ в окне «Экспорт и импорт»).
- Настройка один раз: база D1 `media-tracker` (её `database_id` — в `wrangler.jsonc`) и секрет Worker `SYNC_KEY`.
- Первое устройство с пустой базой загружает туда свой список; остальные при подключении забирают список из базы.
- Мия читает и правит список тем же ключом (переменная `MIA_TRACKER_KEY` на её сервере).
