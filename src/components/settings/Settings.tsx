import { useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, Download, ImagePlus, Upload } from 'lucide-react';
import type { MediaItem } from '@/types/media';
import { pendingBrief, pendingDetail, pendingSeasons } from '@/lib/enrich';
import { pendingTmdb, type TmdbPart } from '@/lib/tmdbEnrich';
import { ACCENTS, applyTheme, saveTheme, type Theme } from '@/lib/theme';
import { btnGhost } from '@/components/forms/Modal';
import { DataModal } from '@/components/forms/DataModal';
import { ThemeModal } from '@/components/forms/ThemeModal';
import { SyncBlock } from './Sync';

interface Props {
  items: MediaItem[];
  theme: Theme;
  /** Идёт фоновое дозаполнение: второе одновременно не запускаем */
  busy: boolean;
  onTheme: (t: Theme) => void;
  onApply: (items: MediaItem[]) => void;
  onEnrich: (opts: { genres: boolean; seasons: boolean }) => void;
  onTmdb: (part: TmdbPart) => void;
  onAdd: (title: string) => void;
}

/** На телефоне блок сворачивается по нажатию на заголовок, на ПК открыт всегда. */
function Block({ title, hint, start = false, className = '', children }: { title: string; hint: string; start?: boolean; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(start);
  return (
    <section className={`glass rounded-xl border p-4 lg:p-5 ${className}`}>
      <h2 className="hidden font-display text-[16px] lg:block">{title}</h2>
      <h2 className="lg:hidden">
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 text-left">
          <span className="min-w-0 flex-1">
            <span className="block font-display text-[15px]">{title}</span>
            {!open && <span className="block text-[13px] text-muted">{hint}</span>}
          </span>
          <ChevronDown size={18} className={`shrink-0 text-muted ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      <div className={`mt-4 flex-col gap-3 lg:flex ${open ? 'flex' : 'hidden'}`}>{children}</div>
    </section>
  );
}

/** Строка «Порядка в библиотеке»: что сделает кнопка и сколько осталось. Когда делать нечего, кнопки нет. */
function Row({ title, left, text, done = 'Всё в порядке.', action, busy, onRun }: { title: string; left: number; text: string; done?: string; action: string; busy: boolean; onRun: () => void }) {
  return (
    <div className="flex items-center gap-4 border-t border-line pt-3 first:border-0 first:pt-0">
      <div className="min-w-0 flex-1">
        <h3 className="text-[14px] font-semibold">{title}</h3>
        <p className="text-[13px] text-muted">{left > 0 ? text : done}</p>
      </div>
      {left > 0 && <button className={`${btnGhost} shrink-0 disabled:opacity-40`} disabled={busy} onClick={onRun}>{action}</button>}
    </div>
  );
}

export function Settings({ items, theme, busy, onTheme, onApply, onEnrich, onTmdb, onAdd }: Props) {
  const [win, setWin] = useState<'export' | 'import' | 'theme' | null>(null);
  const [themeErr, setThemeErr] = useState(false);
  const left = useMemo(() => ({ brief: pendingBrief(items), detail: pendingDetail(items), anime: pendingSeasons(items), shows: pendingTmdb(items, 'shows'), movies: pendingTmdb(items, 'movies') }), [items]);
  const minutes = Math.max(1, Math.ceil((left.detail * 0.75) / 60));

  const setAccent = (accent: string) => {
    const next = { ...theme, accent, accent2: '' };
    applyTheme(next);
    setThemeErr(!saveTheme(next));
    onTheme(next);
  };

  return (
    <div className="fade-in grid gap-3 lg:grid-cols-2 lg:gap-4">
      <Block title="Синхронизации" hint="Облако и сайты" start className="lg:col-span-2">
        <SyncBlock localCount={items.length} onAdd={onAdd} />
      </Block>

      <Block title="Порядок в библиотеке" hint="Сезоны, вселенные, жанры" className="lg:col-span-2">
        {left.brief > 0 && (
          <Row title="Названия и постеры" left={left.brief} text={`Без русского названия, постера или числа серий: ${left.brief}.`} action="Дополнить" busy={busy} onRun={() => onEnrich({ genres: false, seasons: false })} />
        )}
        <Row title="Сезоны сериалов" left={left.shows} text={`Не разобрано: ${left.shows}. Просмотренные серии разложатся по сезонам по порядку.`} action="Разобрать" busy={busy} onRun={() => onTmdb('shows')} />
        <Row title="Вселенные фильмов" left={left.movies} text={`Проверить: ${left.movies}. Фильмы одной серии соберутся вместе.`} action="Собрать" busy={busy} onRun={() => onTmdb('movies')} />
        <Row title="Жанры и описания" left={left.detail} text={`Проверить: ${left.detail}, около ${minutes} мин. Идёт в фоне, можно остановить и продолжить.`} done="Жанры дополняет «Обновить», а описание подгрузится, когда откроешь карточку." action="Дополнить" busy={busy} onRun={() => onEnrich({ genres: true, seasons: false })} />
        {left.anime > 0 && (
          <Row
            title="Сезоны аниме в одной карточке"
            left={left.anime}
            text="По желанию: сезоны, которые сейчас стоят отдельно, сольются в одну карточку, а недостающие добавятся «В планах»."
            action="Объединить"
            busy={busy}
            onRun={() => { if (window.confirm(`Объединить сезоны аниме в общие карточки? Проверить нужно ${left.anime}. Отменить это одной кнопкой нельзя, сначала лучше сделать экспорт.`)) onEnrich({ genres: false, seasons: true }); }}
          />
        )}
      </Block>

      <Block title="Данные" hint="Экспорт и импорт">
        <p className="text-[13px] text-muted">Тайтлов: {items.length}. Копия списка в файл или загрузка из файла.</p>
        <div className="mt-auto flex flex-wrap gap-2">
          <button className={`${btnGhost} inline-flex items-center gap-2`} onClick={() => setWin('export')}><Download size={16} />Экспорт</button>
          <button className={`${btnGhost} inline-flex items-center gap-2`} onClick={() => setWin('import')}><Upload size={16} />Импорт</button>
        </div>
      </Block>

      <Block title="Оформление" hint="Фон и цвет неона">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Цвет неона">
          {ACCENTS.map((a) => (
            <button key={a.id} type="button" title={a.label} aria-label={a.label} aria-pressed={theme.accent === a.color} onClick={() => setAccent(a.color)} className="press grid h-10 w-10 place-items-center rounded-full border-2" style={{ borderColor: theme.accent === a.color ? 'var(--fg)' : 'transparent' }}>
              <span className="h-7 w-7 rounded-full" style={{ background: a.color }} />
            </button>
          ))}
        </div>
        {themeErr && <div role="alert" className="text-[13px]" style={{ color: 'var(--s-dropped)' }}>Не удалось сохранить: в хранилище браузера не хватает места.</div>}
        <div><button className={`${btnGhost} inline-flex items-center gap-2`} onClick={() => setWin('theme')}><ImagePlus size={16} />Фон и свой цвет</button></div>
      </Block>

      {(win === 'export' || win === 'import') && <DataModal tab={win} items={items} onApply={onApply} onClose={() => setWin(null)} />}
      {win === 'theme' && <ThemeModal theme={theme} onChange={onTheme} onClose={() => setWin(null)} />}
    </div>
  );
}
