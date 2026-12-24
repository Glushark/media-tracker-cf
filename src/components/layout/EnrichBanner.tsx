import { X } from 'lucide-react';
import type { EnrichState } from '@/lib/enrich';

interface Props {
  job: EnrichState | null;
  /** Откуда берутся данные: от этого зависят подписи */
  source: 'Shikimori' | 'TMDB';
  onStop: () => void;
  onClose: () => void;
}

/** Плашка внизу экрана: ход фонового дозаполнения данных из Shikimori или TMDB. */
export function EnrichBanner({ job, source, onStop, onClose }: Props) {
  if (!job) return null;
  const running = job.state === 'running';
  const pct = job.state === 'running' && job.total ? Math.round((job.done / job.total) * 100) : 0;

  let text = '';
  if (job.state === 'running') {
    const what = job.phase === 'tmdb' ? 'сезоны и вселенные' : job.phase === 'brief' ? 'русские названия и постеры' : job.phase === 'seasons' ? 'объединение сезонов' : 'жанры и описания';
    text = job.total ? `${source}: ${what}, ${job.done} из ${job.total}` : `${source}: подготовка…`;
  } else if (job.state === 'done' && source === 'TMDB') {
    text = `${job.stopped ? 'Остановлено' : 'Готово'}. Сериалов разбито на сезоны: ${job.grouped}, фильмов собрано во вселенные: ${job.updated}${job.missing ? `, не найдено: ${job.missing}` : ''}.`;
  } else if (job.state === 'done') {
    text = job.stopped
      ? `Остановлено. Обновлено: ${job.updated}. Можно продолжить позже через «Настройки».`
      : `Готово. Обновлено: ${job.updated}${job.grouped ? `, объединено в сезоны: ${job.grouped}` : ''}${job.missing ? `, не найдено в базе: ${job.missing}` : ''}.`;
  } else {
    text = job.message;
  }

  return (
    <div
      className="fixed inset-x-4 bottom-20 z-50 mx-auto flex max-w-[560px] flex-col gap-2 rounded-xl neon border border-line bg-panel p-3 shadow-lg lg:bottom-4"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-start gap-3">
        <div className={`min-w-0 flex-1 text-[13px] ${job.state === 'error' ? 'font-medium' : ''}`} style={job.state === 'error' ? { color: 'var(--s-dropped)' } : undefined}>
          {text}
        </div>
        {running ? (
          <button className="press h-8 shrink-0 rounded-md border border-line bg-surface2 px-3 text-[13px] font-semibold" onClick={onStop}>Остановить</button>
        ) : (
          <button className="press grid h-8 w-8 shrink-0 place-items-center rounded-md text-muted" onClick={onClose} aria-label="Закрыть"><X size={16} /></button>
        )}
      </div>
      {running && (
        <div className="h-1.5 overflow-hidden rounded-full" style={{ background: 'color-mix(in srgb, var(--fg) 12%, transparent)' }}>
          <div className="bar h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}
