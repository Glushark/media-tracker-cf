import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { checkHbo } from '@/lib/hbo';
import type { Category, MediaItem } from '@/types/media';
import { useTitles } from '@/hooks/useTitles';
import { enrichShikimori, type EnrichState } from '@/lib/enrich';
import { useNews } from '@/hooks/useNews';
import { enrichTmdb, type TmdbPart } from '@/lib/tmdbEnrich';
import { Shell, type Route } from '@/components/layout/Shell';
import { EnrichBanner } from '@/components/layout/EnrichBanner';
import { Dashboard } from '@/components/dashboard/Dashboard';
import { Library, type Jump } from '@/components/library/Library';
import { TitleModal } from '@/components/forms/TitleModal';
import { Catalog } from '@/components/catalog/Catalog';
import { Settings } from '@/components/settings/Settings';
import { loadTheme } from '@/lib/theme';

type ModalState = { item?: MediaItem; draft?: { title: string; category?: Category } } | null;

const routeFromHash = (): Route => (['library', 'catalog', 'settings'] as const).find((r) => window.location.hash === `#${r}`) ?? 'dashboard';

export default function App() {
  const { items, ready, getItems, step, begin, favorite, save, remove, removeMany, transform, replaceAll } = useTitles();
  const news = useNews({ items, ready, getItems, transform, save });
  const [route, setRoute] = useState<Route>(routeFromHash);
  const [modal, setModal] = useState<ModalState>(null);
  const [theme, setTheme] = useState(loadTheme);
  const [jump, setJump] = useState<Jump | null>(null);
  const [job, setJob] = useState<EnrichState | null>(null);
  const [jobSource, setJobSource] = useState<'Shikimori' | 'TMDB'>('Shikimori');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const onHash = () => setRoute(routeFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => { if (ready) void checkHbo(items); }, [ready, items]);

  const knownTags = useMemo(() => [...new Set(items.flatMap((i) => i.tags))], [items]);

  const knownUniverses = useMemo(() => [...new Set(items.map((i) => i.universe).filter((u): u is string => !!u))].sort((a, b) => a.localeCompare(b, 'ru')), [items]);

  const navigate = (r: Route) => {
    window.location.hash = r === 'dashboard' ? '' : r;
    setRoute(r);
    setJump(null);
    window.scrollTo({ top: 0 });
  };
  const closeModal = useCallback(() => setModal(null), []);
  const goLibrary = (to: Omit<Jump, 'at'>) => { setModal(null); navigate('library'); setJump({ ...to, at: Date.now() }); };
  const openTitle = useCallback((item: MediaItem) => setModal({ item }), []);
  const addTitle = useCallback((title: string, category?: Category) => setModal({ draft: { title, category } }), []);

  const startEnrich = (opts: { genres: boolean; seasons: boolean }) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setJobSource('Shikimori');
    setJob({ state: 'running', phase: 'brief', done: 0, total: 0 });
    void enrichShikimori({ getItems, transform, onProgress: setJob, signal: ctrl.signal, withGenres: opts.genres, withSeasons: opts.seasons }).then(setJob);
  };

  const startTmdb = (part: TmdbPart) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setJobSource('TMDB');
    setJob({ state: 'running', phase: 'tmdb', done: 0, total: 0 });
    void enrichTmdb({ getItems, transform, onProgress: setJob, signal: ctrl.signal, part }).then(setJob);
  };

  /** Собрать отмеченные тайтлы во вселенную; пустое название убирает их из неё. */
  const setUniverse = useCallback(
    (ids: string[], name: string) => {
      const set = new Set(ids);
      transform((all) => all.map((i) => (set.has(i.id) ? { ...i, universe: name.trim() || undefined, universeOff: name.trim() ? undefined : true, universeOrder: i.universe === name.trim() ? i.universeOrder : undefined, updatedAt: i.updatedAt + 1 } : i)));
    },
    [transform],
  );

  if (!ready) return null;

  return (
    <Shell route={route} news={news} onNavigate={navigate} onAdd={() => setModal({})}>
      {route === 'dashboard' ? (
        <Dashboard items={items} news={news} onStep={step} onBegin={begin} onOpenLibrary={() => navigate('library')} onOpen={openTitle} />
      ) : route === 'catalog' ? (
        <Catalog items={items} onSave={save} onRemove={remove} onOpen={openTitle} onBegin={begin} onShow={(i) => goLibrary({ title: i.title })} api={news} />
      ) : route === 'settings' ? (
        <Settings items={items} theme={theme} busy={job?.state === 'running'} onTheme={setTheme} onApply={replaceAll} onEnrich={startEnrich} onTmdb={startTmdb} onAdd={(title) => addTitle(title, 'anime')} />
      ) : (
        <Library items={items} onFavorite={favorite} onStep={step} onBegin={begin} onDeleteMany={removeMany} onUniverse={setUniverse} news={news} jump={jump} onOpen={openTitle} onAdd={addTitle} />
      )}

      {modal && (
        <TitleModal
          key={modal.item?.id ?? 'new'}
          item={modal.item}
          draft={modal.draft}
          knownTags={knownTags}
          knownUniverses={knownUniverses}
          items={items}
          onOpenItem={openTitle}
          onOpenUniverse={(universe) => goLibrary({ universe })}
          onBegin={begin}
          onChange={save}
          api={news}
          onSave={(i) => { save(i); closeModal(); }}
          onDelete={(id) => { remove(id); closeModal(); }}
          onClose={closeModal}
        />
      )}

      <EnrichBanner job={job} source={jobSource} onStop={() => abortRef.current?.abort()} onClose={() => setJob(null)} />
    </Shell>
  );
}
