import type { ReactNode } from 'react';
import type { NewsApi } from '@/hooks/useNews';
import { Compass, LayoutDashboard, Library, Plus, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { RefreshButton } from './RefreshButton';
import { ToTop } from './ToTop';

export type Route = 'dashboard' | 'library' | 'catalog' | 'settings';

const TITLES: Record<Route, string> = { dashboard: 'Дашборд', library: 'Библиотека', catalog: 'Каталог', settings: 'Настройки' };

const NAV: { key: Route; label: string; Icon: LucideIcon }[] = [
  { key: 'dashboard', label: 'Дашборд', Icon: LayoutDashboard },
  { key: 'library', label: 'Библиотека', Icon: Library },
  { key: 'catalog', label: 'Каталог', Icon: Compass },
];

interface Props {
  route: Route;
  /** Проверка каталогов: кнопка «Обновить» и число новинок у «Дашборда» */
  news: NewsApi;
  onNavigate: (r: Route) => void;
  onAdd: () => void;
  children: ReactNode;
}

const NewsBadge = ({ n }: { n: number }) => (
  <span aria-label={`Новинок: ${n}`} className="tnum inline-grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-accentfg">{n > 99 ? '99+' : n}</span>
);

/** Сайдбар на десктопе, нижняя навигация на телефоне. */
export function Shell({ route, news, onNavigate, onAdd, children }: Props) {
  const newsCount = news.news.length;
  return (
    <div className="mx-auto min-h-screen max-w-[1500px] px-4 lg:grid lg:grid-cols-[220px_1fr] lg:gap-8">
      <aside className="sticky top-0 hidden h-screen flex-col gap-6 py-6 lg:flex">
        <div className="glow-text flex items-center gap-2 font-display text-[17px]">
          <span className="neon neon-sm neon-btn grid h-7 w-7 place-items-center rounded-md border text-sm">М</span>
          Медиатрекер
        </div>
        <nav className="flex flex-col gap-1">
          {NAV.map(({ key, label, Icon }) => (
            <button
              key={key}
              onClick={() => onNavigate(key)}
              className={`neon neon-sm press flex h-10 items-center gap-3 rounded-lg px-3 text-left font-medium ${route === key ? 'neon-on border' : 'border text-muted'}`}
            >
              <Icon size={18} />
              <span className="flex-1">{label}</span>
              {key === 'dashboard' && newsCount > 0 && <NewsBadge n={newsCount} />}
            </button>
          ))}
          <button onClick={onAdd} className="neon neon-sm press flex h-10 items-center gap-3 rounded-lg border px-3 text-left font-medium text-muted">
            <Plus size={18} />Добавить
          </button>
        </nav>
        <ToTop className="mt-auto flex h-10 px-3 text-left" />
      </aside>

      <main className="min-w-0 pb-28 pt-4 lg:py-6">
        <header className="mb-5 flex items-end justify-between gap-3">
          <div>
            <div className="glow-text mb-1 font-display text-[13px] lg:hidden">Медиатрекер</div>
            <h1 className="font-display text-[22px] leading-tight sm:text-[26px]">{TITLES[route]}</h1>
          </div>
          <div className="flex shrink-0 gap-2">
            <RefreshButton api={news} />
            <button
              className={`neon neon-sm neon-btn press inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg border px-2 text-[14px] font-semibold sm:px-4 ${route === 'settings' ? 'neon-on' : ''}`}
              onClick={() => onNavigate('settings')}
              aria-label="Настройки"
              aria-current={route === 'settings' ? 'page' : undefined}
            >
              <SlidersHorizontal size={16} />
              <span className="hidden sm:inline">Настройки</span>
            </button>
          </div>
        </header>
        {news.checkError && <div role="alert" className="mb-4 text-[13px]" style={{ color: 'var(--s-dropped)' }}>Обновилось не всё. {news.checkError}</div>}
        {children}
      </main>

      <ToTop className="fixed bottom-24 left-4 z-30 inline-flex h-10 bg-panel px-3 text-[13px] lg:hidden" />
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 px-1 border-t bg-panel/90 backdrop-blur-md lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)', borderColor: 'var(--accent)', boxShadow: '0 -1px 3px var(--accent), 0 -4px 16px -2px var(--glow), 0 -10px 30px -8px var(--glow2)' }}
      >
        {NAV.map(({ key, label, Icon }) => (
          <button
            key={key}
            onClick={() => onNavigate(key)}
            className={`neon neon-sm press m-1.5 mx-1 flex flex-col items-center gap-1 rounded-lg border py-2 text-[11px] font-semibold ${route === key ? 'neon-on' : 'text-muted'}`}
          >
            <span className="relative">
              <Icon size={20} />
              {key === 'dashboard' && newsCount > 0 && <span className="absolute -right-4 -top-1.5"><NewsBadge n={newsCount} /></span>}
            </span>
            {label}
          </button>
        ))}
        <button onClick={onAdd} className="neon neon-sm press m-1.5 mx-1 flex flex-col items-center gap-1 rounded-lg border py-2 text-[11px] font-semibold text-muted">
          <Plus size={20} />Добавить
        </button>
      </nav>
    </div>
  );
}
