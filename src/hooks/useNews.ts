import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MediaItem } from '@/types/media';
import { addSeasons, checkNews, itemFromNews, loadNews, NEWS_EVERY, saveNews, visibleNews, type NewsItem } from '@/lib/news';

interface Deps {
  items: MediaItem[];
  ready: boolean;
  getItems: () => MediaItem[];
  transform: (fn: (items: MediaItem[]) => MediaItem[]) => void;
  save: (item: MediaItem) => void;
}

/** Проверка новинок: сама раз в сутки, когда открыто приложение, или по кнопке. */
export function useNews({ items, ready, getItems, transform, save }: Deps) {
  const [state, setState] = useState(loadNews);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const running = useRef<AbortController | null>(null);

  const check = useCallback(async () => {
    if (running.current) return;
    const ctrl = new AbortController();
    running.current = ctrl;
    setProgress(0);
    setError('');
    try {
      const res = await checkNews({ getItems, transform, signal: ctrl.signal, onProgress: setProgress }, loadNews().items);
      // При сбое время не запоминаем: попробуем ещё раз при следующем открытии
      const next = { checkedAt: res.errors.length ? loadNews().checkedAt : Date.now(), items: res.items };
      saveNews(next);
      setState(next);
      setError(res.errors.join(' '));
    } catch { /* остановлено */ } finally {
      running.current = null;
      setProgress(null);
    }
  }, [getItems, transform]);

  useEffect(() => {
    if (!ready) return;
    const due = () => {
      if (navigator.onLine && document.visibilityState === 'visible' && Date.now() - loadNews().checkedAt > NEWS_EVERY) void check();
    };
    // Не сразу: сначала пусть загрузится страница и придут правки с других устройств
    const t = setTimeout(due, 8000);
    const every = setInterval(due, 3600 * 1000);
    return () => { clearTimeout(t); clearInterval(every); };
  }, [ready, check]);
  useEffect(() => () => running.current?.abort(), []);

  const news = useMemo(() => visibleNews(state.items, items), [state, items]);

  const accept = useCallback(async (n: NewsItem) => {
    setBusy((b) => new Set(b).add(n.key));
    setError('');
    try {
      const src = getItems().find((i) => i.id === n.sourceId);
      if (n.kind === 'season') { if (src) save(addSeasons(src, n)); } else save(await itemFromNews(n, src));
    } catch (e) {
      setError(`Не удалось добавить «${n.title}». ${e instanceof Error ? e.message : ''}`);
    } finally {
      setBusy((b) => { const x = new Set(b); x.delete(n.key); return x; });
    }
  }, [getItems, save]);

  const skip = useCallback((n: NewsItem) => {
    transform((all) => all.map((i) => (i.id === n.sourceId ? { ...i, newsSkip: [...new Set([...(i.newsSkip ?? []), n.key])], updatedAt: i.updatedAt + 1 } : i)));
  }, [transform]);

  return { news, checkedAt: state.checkedAt, progress, error, busy, check, accept, skip };
}
export type NewsApi = ReturnType<typeof useNews>;
