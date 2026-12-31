import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { connect, disconnect, mazkodi, onStatus, status, syncNow, type MazkodiStatus, type SyncStatus } from '@/data/sync';
import { btnGhost, btnMain, inputCls } from '@/components/forms/Modal';
import type { MediaItem } from '@/types/media';
import { checkHbo, hboUrl, turnHbo, useHbo } from '@/lib/hbo';
import { readWatchPlace, saveWatchPlace, type WatchPlace } from '@/lib/watchPlace';

const card = 'glass-sm flex min-w-0 flex-col gap-2 rounded-lg border p-3';
const POLL = 30_000;

const ago = (t: number | null) => {
  if (!t) return 'ещё не было';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'только что';
  if (s < 3600) return `${Math.round(s / 60)} мин назад`;
  return new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

function Head({ name, state, note }: { name: string; state: 'on' | 'off' | 'error'; note?: string }) {
  return (
    <div className="flex items-center gap-2">
      <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: state === 'on' ? 'var(--s-progress)' : state === 'error' ? 'var(--s-dropped)' : 'var(--muted)' }} />
      <h3 className="text-[14px] font-semibold">{name}</h3>
      {note && <span className="ml-auto text-[12px] text-muted">{note}</span>}
    </div>
  );
}

/** Облако: ввести ключ один раз на устройстве, дальше всё само. */
function Cloud({ s, localCount }: { s: SyncStatus; localCount: number }) {
  const [key, setKey] = useState('');
  const [msg, setMsg] = useState('');
  const [working, setWorking] = useState(false);

  const doConnect = async () => {
    const k = key.trim();
    if (!k) return;
    setWorking(true);
    setMsg('');
    try {
      const res = await connect(k);
      setKey('');
      setMsg(res.mode === 'uploaded' ? `Готово: ${res.count} тайтлов загружено в облако. Теперь подключай остальные устройства.` : `Готово: с облака получено ${res.count} тайтлов.`);
    } catch (error) {
      setMsg(error instanceof Error ? error.message : String(error));
    } finally {
      setWorking(false);
    }
  };

  if (!s.connected) {
    return (
      <div className={`${card} lg:col-span-2`}>
        <Head name="Облако" state="off" note="выключено" />
        <p className="text-[13px] text-muted">
          Введи ключ хранилища, и список станет общим для всех устройств. Если в облаке пусто, туда уйдёт этот список ({localCount} тайтлов).
          Если там уже есть список, он заменит список на этом устройстве.
        </p>
        <div className="flex gap-2">
          <input className={inputCls} type="password" autoComplete="off" aria-label="Ключ хранилища" placeholder="Ключ хранилища" value={key} onChange={(e) => setKey(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void doConnect(); }} />
          <button className={btnMain} disabled={!key.trim() || working} onClick={() => void doConnect()}>{working ? 'Подключаю…' : 'Подключить'}</button>
        </div>
        {msg && <div role="status" className="text-[13px] text-accent">{msg}</div>}
      </div>
    );
  }

  return (
    <div className={card}>
      <Head name="Облако" state={s.lastError ? 'error' : 'on'} />
      <p className="text-[13px] text-muted">
        Один список на всех устройствах. {s.busy ? 'Синхронизирую…' : `Синхронизировано: ${ago(s.lastSync)}.`}
        {s.pending > 0 && ` Ждут отправки: ${s.pending}.`}
      </p>
      {s.lastError && <div className="text-[13px]" style={{ color: 'var(--s-dropped)' }}>Ошибка: {s.lastError}</div>}
      {msg && <div role="status" className="text-[13px] text-accent">{msg}</div>}
      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
        <button className={`${btnGhost} inline-flex items-center gap-2`} disabled={s.busy} onClick={() => void syncNow()}><RefreshCw size={14} className={s.busy ? 'animate-spin' : ''} />Синхронизировать</button>
        <button className="h-10 text-[13px] text-muted hover:text-fg" onClick={() => { if (window.confirm('Отключить синхронизацию на этом устройстве? Список останется, просто перестанет обновляться.')) disconnect(); }}>Отключить</button>
      </div>
    </div>
  );
}

/** Автоотметка серий: когда проверяли, что отметили и чего нет в трекере. Пока открыто, время обновляется само. */
function Mazkodi({ onAdd }: { onAdd: (title: string) => void }) {
  const [m, setM] = useState<MazkodiStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const [open, setOpen] = useState(false);
  const running = useRef(false);

  const refresh = useCallback(async () => {
    if (running.current || document.hidden) return;
    try {
      const next = await mazkodi();
      if (!running.current) setM(next);
    } catch { /* нет сети: остаётся то, что было */ }
  }, []);
  useEffect(() => {
    void refresh();
    const t = setInterval(() => void refresh(), POLL);
    const onShow = () => void refresh();
    document.addEventListener('visibilitychange', onShow);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onShow); };
  }, [refresh]);

  if (!m) return null;
  if (!m.configured) {
    return (
      <div className={card}>
        <Head name="MAZKODI" state="off" note="не подключён" />
        <p className="text-[13px] text-muted">Серии сами не отмечаются: в Cloudflare не задан секрет MAZKODI_KEY.</p>
      </div>
    );
  }
  const run = async () => {
    running.current = true;
    setBusy(true);
    setFailed('');
    try { setM(await mazkodi(true)); } catch (e) { setFailed(e instanceof Error ? e.message : String(e)); } finally { running.current = false; setBusy(false); }
  };
  const error = failed || m.error;
  return (
    <div className={card}>
      <Head name="MAZKODI" state={error ? 'error' : 'on'} note="отмечает серии сам" />
      <p className="text-[13px] text-muted">Проверено: {ago(m.at || null)}.{m.last && ` Последнее: «${m.last}».`}</p>
      {error && <div className="text-[13px]" style={{ color: 'var(--s-dropped)' }}>{error}</div>}
      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
        <button className={btnGhost} disabled={busy} onClick={() => void run()}>{busy ? 'Проверяю…' : 'Проверить'}</button>
        {m.unknown.length > 0 && <button className="h-10 text-[13px] text-accent" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? 'Скрыть список' : `Нет в трекере: ${m.unknown.length}`}</button>}
      </div>
      {open && m.unknown.length > 0 && (
        <div className="flex flex-col gap-1 border-t border-line pt-2">
          <p className="text-[12px] text-muted">Смотрели там, но здесь такого названия нет. Нажми, чтобы добавить.</p>
          {m.unknown.map((t) => (
            <button key={t} onClick={() => onAdd(t)} className="flex min-h-9 items-center gap-2 text-left text-[13px] hover:text-accent">
              <Plus size={14} className="shrink-0 text-accent" />{t}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const PLACES: [WatchPlace, string][] = [['mazkodi', 'MAZKODI'], ['catalog', 'Shikimori']];

/** Блок «Синхронизации»: облако, подключённые сайты и где открывать аниме. */
export function SyncBlock({ items, onAdd }: { items: MediaItem[]; onAdd: (title: string) => void }) {
  const localCount = items.length;
  const hbo = useHbo();
  const found = hbo.on ? items.filter((i) => hboUrl(i)).length : 0;
  const [s, setS] = useState<SyncStatus>(status);
  const [place, setPlace] = useState(readWatchPlace);
  const [, tick] = useState(0);
  useEffect(() => onStatus(setS), []);
  // «2 мин назад» должно идти и без новых событий
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), POLL); return () => clearInterval(t); }, []);
  return (
    <>
      <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
        <Cloud s={s} localCount={localCount} />
        {s.connected && <Mazkodi onAdd={onAdd} />}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[13px]" role="group" aria-label="Где открывать аниме">
        <span className="mr-1 text-muted">Аниме открывать на</span>
        {PLACES.map(([k, label]) => (
          <button key={k} aria-pressed={place === k} onClick={() => { saveWatchPlace(k); setPlace(k); }} className={`neon neon-sm press h-9 rounded-lg border px-3 font-semibold ${place === k ? 'neon-on' : 'text-muted'}`}>{label}</button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[13px]" role="group" aria-label="Мои подписки">
        <span className="mr-1 text-muted">Мои подписки</span>
        <button aria-pressed={hbo.on} onClick={() => { turnHbo(!hbo.on); if (!hbo.on) void checkHbo(items); }} className={`neon neon-sm press h-9 rounded-lg border px-3 font-semibold ${hbo.on ? 'neon-on' : 'text-muted'}`}>HBO Max</button>
        {hbo.on && <span className="text-muted">нашлось в списке: {found}{hbo.failed ? '. Каталог сейчас не отвечает, показываю прежнее' : ''}</span>}
      </div>
    </>
  );
}
