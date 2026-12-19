import { useCallback, useEffect, useRef, useState } from 'react';
import type { MediaItem } from '@/types/media';
import type { TitleRepository } from '@/data/repository';
import { syncRepository } from '@/data/sync';
import { applyDelta, beginItem } from '@/lib/progress';

/** Состояние библиотеки. По умолчанию — localStorage с синхронизацией через Cloudflare (data/sync.ts). */
export function useTitles(repo: TitleRepository & { subscribe?: (fn: (items: MediaItem[]) => void) => () => void } = syncRepository) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [ready, setReady] = useState(false);
  const ref = useRef(items);
  ref.current = items;

  useEffect(() => {
    let alive = true;
    repo.list().then((list) => {
      if (!alive) return;
      setItems(list);
      setReady(true);
    });
    // Изменения, пришедшие с других устройств или от Мии, сразу показываем на экране.
    const unsubscribe = repo.subscribe?.((list) => {
      if (!alive) return;
      ref.current = list;
      setItems(list);
    });
    return () => {
      alive = false;
      unsubscribe?.();
    };
  }, [repo]);

  const update = useCallback(
    (next: MediaItem) => {
      setItems((l) => l.map((i) => (i.id === next.id ? next : i)));
      void repo.upsert(next);
    },
    [repo],
  );

  const step = useCallback(
    (id: string, dir: 1 | -1) => {
      const cur = ref.current.find((i) => i.id === id);
      if (!cur) return;
      const next = applyDelta(cur, dir);
      if (next !== cur) update(next);
    },
    [update],
  );

  /** «Начать смотреть/читать»: переводит тайтл в «В процессе» и ставит дату начала. */
  const begin = useCallback(
    (id: string) => {
      const cur = ref.current.find((i) => i.id === id);
      if (!cur) return;
      const next = beginItem(cur);
      if (next !== cur) update(next);
    },
    [update],
  );

  const favorite = useCallback(
    (id: string) => {
      const cur = ref.current.find((i) => i.id === id);
      if (cur) update({ ...cur, favorite: cur.favorite ? undefined : true });
    },
    [update],
  );

  const save = useCallback(
    (item: MediaItem) => {
      setItems((l) => (l.some((i) => i.id === item.id) ? l.map((i) => (i.id === item.id ? item : i)) : [item, ...l]));
      void repo.upsert(item);
    },
    [repo],
  );

  const remove = useCallback(
    (id: string) => {
      setItems((l) => l.filter((i) => i.id !== id));
      void repo.remove(id);
    },
    [repo],
  );

  const removeMany = useCallback(
    (ids: string[]) => {
      const set = new Set(ids);
      setItems((l) => l.filter((i) => !set.has(i.id)));
      void repo.removeMany(ids);
    },
    [repo],
  );

  /** Любое преобразование списка (для фонового дозаполнения): функция применяется к актуальным данным, поэтому ручные правки не затираются. */
  const transform = useCallback(
    (fn: (items: MediaItem[]) => MediaItem[]) => {
      const next = fn(ref.current);
      if (next === ref.current) return;
      ref.current = next;
      setItems(next);
      void repo.replaceAll(next);
    },
    [repo],
  );

  const getItems = useCallback(() => ref.current, []);

  const replaceAll = useCallback(
    (list: MediaItem[]) => {
      setItems(list);
      void repo.replaceAll(list);
    },
    [repo],
  );

  return { items, ready, getItems, step, begin, favorite, save, remove, removeMany, transform, replaceAll };
}
