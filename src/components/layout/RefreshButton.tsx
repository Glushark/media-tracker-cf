import { useEffect, useRef, useState } from 'react';
import { Check, RefreshCw } from 'lucide-react';
import type { NewsApi } from '@/hooks/useNews';
import { relDate } from '@/lib/progress';

/** Сверяет весь список с каталогами: серии и сезоны, даты выхода, постеры, вселенные и новинки. */
export function RefreshButton({ api }: { api: NewsApi }) {
  const running = api.progress != null;
  const [done, setDone] = useState(false);
  const was = useRef(false);
  // Коротко показываем, что закончили: в библиотеке это иначе не заметить
  useEffect(() => {
    const finished = was.current && !running && !api.checkError;
    was.current = running;
    if (!finished) return;
    setDone(true);
    const t = setTimeout(() => setDone(false), 3000);
    return () => clearTimeout(t);
  }, [running, api.checkError]);

  const label = running ? `${Math.round((api.progress ?? 0) * 100)}%` : done ? 'Готово' : 'Обновить';
  const Icon = done && !running ? Check : RefreshCw;
  return (
    <button
      type="button"
      disabled={running}
      onClick={() => void api.check()}
      aria-label={running ? `Обновляю, ${label}` : 'Обновить данные из каталогов'}
      title={`Серии, даты выхода, постеры, вселенные и новинки.${api.checkedAt ? ` Обновлено ${relDate(api.checkedAt)}` : ''}`}
      className="neon neon-sm neon-btn press inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg border px-2 text-[14px] font-semibold disabled:opacity-80 sm:px-4"
    >
      <Icon size={16} className={running ? 'animate-spin' : ''} />
      <span className={`tnum ${running ? '' : 'hidden sm:inline'}`}>{label}</span>
    </button>
  );
}
