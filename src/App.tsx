import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MediaItem } from '@/types/media';
import { useTitles } from '@/hooks/useTitles';
import { enrichShikimori, type EnrichState } from '@/lib/enrich';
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
  const [route, setRoute] = useState<Route>(routeFromHash);
  const [modal, setModal] = useState<ModalState>(null);
  const [theme, setTheme] = useState(loadTheme);
  const [job, setJob] = useState<EnrichState | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const onHash = () => setRoute(routeFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const knownTags = useMemo(() => [...new Set(items.flatMap((i) => i.tags))], [items]);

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
    setJob({ state: 'running', phase: 'brief', done: 0, total: 0 });
    void enrichShikimori({ getItems, transform, onProgress: setJob, signal: ctrl.signal, withGenres: opts.genres, withSeasons: opts.seasons }).then(setJob);
  };

  if (!ready) return null;

  return (
    <Shell route={route} onNavigate={navigate} onAdd={() => setModal({ kind: 'title' })} onData={() => setModal({ kind: 'data' })} onTheme={() => setModal({ kind: 'theme' })}>
      {route === 'dashboard' ? (
        <Dashboard items={items} onStep={step} onBegin={begin} onOpenLibrary={() => navigate('library')} />
      ) : (
        <Library items={items} onFavorite={favorite} onStep={step} onBegin={begin} onDeleteMany={removeMany} onOpen={openTitle} />
      )}

      {modal?.kind === 'title' && (
        <TitleModal
          key={modal.item?.id ?? 'new'}
          item={modal.item}
          knownTags={knownTags}
          onSave={(i) => { save(i); closeModal(); }}
          onDelete={(id) => { remove(id); closeModal(); }}
          onClose={closeModal}
        />
      )}
      {modal?.kind === 'data' && (
        <DataModal items={items} onApply={replaceAll} onEnrich={(opts) => { startEnrich(opts); closeModal(); }} onClose={closeModal} />
      )}

      {modal?.kind === 'theme' && <ThemeModal theme={theme} onChange={setTheme} onClose={closeModal} />}

      <EnrichBanner job={job} onStop={() => abortRef.current?.abort()} onClose={() => setJob(null)} />
    </Shell>
  );
}
