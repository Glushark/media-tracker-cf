import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MediaItem } from '@/types/media';
import { useTitles } from '@/hooks/useTitles';
import { enrichShikimori, type EnrichState } from '@/lib/enrich';
import { useNews } from '@/hooks/useNews';
import { enrichTmdb } from '@/lib/tmdbEnrich';
import { Shell, type Route } from '@/components/layout/Shell';
import { EnrichBanner } from '@/components/layout/EnrichBanner';
import { Dashboard } from '@/components/dashboard/Dashboard';
import { Library } from '@/components/library/Library';
import { TitleModal } from '@/components/forms/TitleModal';
import { DataModal } from '@/components/forms/DataModal';
import { ThemeModal } from '@/components/forms/ThemeModal';
import { loadTheme } from '@/lib/theme';

type ModalState = { kind: 'title'; item?: MediaItem } | { kind: 'data' } | { kind: 'theme' } | null;

const routeFromHash = (): Route => (window.location.hash === '#library' ? 'library' : 'dashboard');

export default function App() {
  const { items, ready, getItems, step, begin, favorite, save, remove, removeMany, transform, replaceAll } = useTitles();
  const news = useNews({ items, ready, getItems, transform, save });
  const [route, setRoute] = useState<Route>(routeFromHash);
  const [modal, setModal] = useState<ModalState>(null);
  const [theme, setTheme] = useState(loadTheme);
  const [openUniverse, setOpenUniverse] = useState<{ name: string; at: number } | null>(null);
  const [job, setJob] = useState<EnrichState | null>(null);
  const [jobSource, setJobSource] = useState<'Shikimori' | 'TMDB'>('Shikimori');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const onHash = () => setRoute(routeFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const knownTags = useMemo(() => [...new Set(items.flatMap((i) => i.tags))], [items]);

  const knownUniverses = useMemo(() => [...new Set(items.map((i) => i.universe).filter((u): u is string => !!u))].sort((a, b) => a.localeCompare(b, 'ru')), [items]);

  const navigate = (r: Route) => {
    window.location.hash = r === 'library' ? 'library' : '';
    setRoute(r);
    window.scrollTo({ top: 0 });
  };
  const closeModal = useCallback(() => setModal(null), []);
  const openTitle = useCallback((item: MediaItem) => setModal({ kind: 'title', item }), []);

  const startEnrich = (opts: { genres: boolean; seasons: boolean }) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setJobSource('Shikimori');
    setJob({ state: 'running', phase: 'brief', done: 0, total: 0 });
    void enrichShikimori({ getItems, transform, onProgress: setJob, signal: ctrl.signal, withGenres: opts.genres, withSeasons: opts.seasons }).then(setJob);
  };

  const startTmdb = () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setJobSource('TMDB');
    setJob({ state: 'running', phase: 'tmdb', done: 0, total: 0 });
    void enrichTmdb({ getItems, transform, onProgress: setJob, signal: ctrl.signal }).then(setJob);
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
    <Shell route={route} news={news} onNavigate={navigate} onAdd={() => setModal({ kind: 'title' })} onData={() => setModal({ kind: 'data' })} onTheme={() => setModal({ kind: 'theme' })}>
      {route === 'dashboard' ? (
        <Dashboard items={items} news={news} onStep={step} onBegin={begin} onOpenLibrary={() => navigate('library')} onOpen={openTitle} />
      ) : (
        <Library items={items} onFavorite={favorite} onStep={step} onBegin={begin} onDeleteMany={removeMany} onUniverse={setUniverse} news={news} openUniverse={openUniverse} onOpen={openTitle} />
      )}

      {modal?.kind === 'title' && (
        <TitleModal
          key={modal.item?.id ?? 'new'}
          item={modal.item}
          knownTags={knownTags}
          knownUniverses={knownUniverses}
          items={items}
          onOpenItem={openTitle}
          onOpenUniverse={(name) => { closeModal(); setOpenUniverse({ name, at: Date.now() }); navigate('library'); }}
          onSave={(i) => { save(i); closeModal(); }}
          onDelete={(id) => { remove(id); closeModal(); }}
          onClose={closeModal}
        />
      )}
      {modal?.kind === 'data' && (
        <DataModal items={items} onApply={replaceAll} onEnrich={(opts) => { startEnrich(opts); closeModal(); }} onTmdb={() => { startTmdb(); closeModal(); }} onClose={closeModal} />
      )}

      {modal?.kind === 'theme' && <ThemeModal theme={theme} onChange={setTheme} onClose={closeModal} />}

      <EnrichBanner job={job} source={jobSource} onStop={() => abortRef.current?.abort()} onClose={() => setJob(null)} />
    </Shell>
  );
}
