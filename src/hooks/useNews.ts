import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MediaItem, Status } from '@/types/media';
import { mazkodi } from '@/data/sync';
import { putStatus } from '@/lib/progress';
import { addSeasons, checkNews, familyRows, itemFromPart, loadNews, NEWS_EVERY, saveNews, visibleNews, type NewsItem, type Part } from '@/lib/news';

interface Deps {
  items: MediaItem[];
  ready: boolean;
  getItems: () => MediaItem[];
  transform: (fn: (items: MediaItem[]) => MediaItem[]) => void;
  save: (item: MediaItem) => void;
}

/** Проверка каталогов и новинки: сама раз в сутки, когда открыто приложение, или по кнопке. */
export function useNews({ items, ready, getItems, transform, save }: Deps) {
  const [state, setState] = useState(loadNews);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [checkError, setCheckError] = useState('');
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const running = useRef<AbortController | null>(null);

  const check = useCallback(async () => {
    if (running.current) return;
    const ctrl = new AbortController();
    running.current = ctrl;
    setProgress(0);
    setCheckError('');
    // Заодно забираем досмотренное с MAZKODI. Если не вышло, это видно в «Настройках»
    void mazkodi(true).catch(() => {});
    try {
      const res = await checkNews({ getItems, transform, signal: ctrl.signal, onProgress: setProgress }, loadNews().families);
      // При сбое время не запоминаем: попробуем ещё раз при следующем открытии
      const next = { checkedAt: res.errors.length ? loadNews().checkedAt : Date.now(), families: res.families };
      saveNews(next);
      setState(next);
      setCheckError(res.errors.join(' '));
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

  const news = useMemo(() => visibleNews(state, items), [state, items]);

  const family = useCallback((n: NewsItem) => familyRows(state, items, n), [state, items]);

  /** Добавить часть с этим статусом. universe — куда положить; если не задана, берётся у карточки-повода. Отвечает, получилось ли. */
  const accept = useCallback(async (p: Part, sourceId?: string, universe?: string, status: Status = 'planned'): Promise<boolean> => {
    setBusy((b) => new Set(b).add(p.key));
    setError('');
    try {
      const find = (id?: string) => getItems().find((i) => i.id === id);
      if (p.type === 'season') {
        const show = find(p.itemId);
        if (show) save(addSeasons(show, p, status));
      } else save(putStatus(await itemFromPart(p, universe ?? find(sourceId)?.universe), status));
      return true;
    } catch (e) {
      setError(`Не удалось добавить «${p.title}». ${e instanceof Error ? e.message : ''}`);
      return false;
    } finally {
      setBusy((b) => { const x = new Set(b); x.delete(p.key); return x; });
    }
  }, [getItems, save]);

  /** Отказ записывается в любую карточку той же истории: ключ части неповторим, а искать его будем во всех. */
  const skip = useCallback((p: Part, holderId: string) => {
    transform((all) => all.map((i) => (i.id === holderId ? { ...i, newsSkip: [...new Set([...(i.newsSkip ?? []), p.key])], updatedAt: i.updatedAt + 1 } : i)));
  }, [transform]);

  return { news, checkedAt: state.checkedAt, progress, error, checkError, busy, check, accept, skip, family };
}
export type NewsApi = ReturnType<typeof useNews>;
