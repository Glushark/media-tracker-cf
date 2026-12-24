import { useEffect, useState } from 'react';
import { Cloud, CloudOff, RefreshCw } from 'lucide-react';
import { connect, disconnect, onStatus, status, syncNow, type SyncStatus, mazkodi, type MazkodiStatus } from '@/data/sync';
import { btnGhost, btnMain, inputCls } from './Modal';

const ago = (t: number | null) => {
  if (!t) return 'ещё не было';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'только что';
  if (s < 3600) return `${Math.round(s / 60)} мин назад`;
  return new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

/** Автоотметка серий: когда проверяли, что отметили и что не нашлось. */
function Mazkodi() {
  const [m, setM] = useState<MazkodiStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  useEffect(() => { mazkodi().then(setM).catch(() => { /* нет сети: блок просто не показываем */ }); }, []);
  if (!m) return null;
  if (!m.configured) return <div className="text-[13px] text-muted">MAZKODI: не задан секрет MAZKODI_KEY в Cloudflare, серии сами не отмечаются.</div>;
  const run = async () => {
    setBusy(true);
    setFailed('');
    try { setM(await mazkodi(true)); } catch (e) { setFailed(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const error = failed || m.error;
  return (
    <div className="flex flex-col gap-1 border-t border-line pt-2 text-[13px] text-muted">
      <div>MAZKODI: проверено {ago(m.at || null)}{m.last && ` · отмечено «${m.last}»`} <button type="button" disabled={busy} onClick={() => void run()} className="ml-1 text-accent">{busy ? 'Проверяю…' : 'Проверить сейчас'}</button></div>
      {error && <div className="text-red-400">{error}</div>}
      {m.unknown.length > 0 && <div>Смотрели там, но в трекере не нашлось: {m.unknown.join(', ')}.</div>}
    </div>
  );
}

/** Блок «Синхронизация» в окне данных: ввести ключ один раз на устройстве, дальше всё само. */
export function SyncPanel({ localCount }: { localCount: number }) {
  const [s, setS] = useState<SyncStatus>(status);
  const [key, setKey] = useState('');
  const [msg, setMsg] = useState('');
  const [working, setWorking] = useState(false);

  useEffect(() => onStatus(setS), []);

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
      <div className="flex flex-col gap-2.5 rounded-lg border border-line bg-surface2 p-3">
        <div className="flex items-center gap-2 text-[14px] font-semibold"><CloudOff size={16} className="text-muted" /> Синхронизация выключена</div>
        <p className="text-[13px] text-muted">
          Введи ключ хранилища, и список станет общим для всех устройств. Если в облаке пусто, туда уйдёт этот список ({localCount} тайтлов).
          Если там уже есть список, он заменит список на этом устройстве.
        </p>
        <div className="flex gap-2">
          <input className={inputCls} type="password" autoComplete="off" placeholder="Ключ хранилища" value={key} onChange={(e) => setKey(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void doConnect(); }} />
          <button className={btnMain} disabled={!key.trim() || working} onClick={() => void doConnect()}>{working ? 'Подключаю…' : 'Подключить'}</button>
        </div>
        {msg && <div className="text-[13px] text-accent">{msg}</div>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface2 p-3">
      <div className="flex items-center gap-2 text-[14px] font-semibold">
        <Cloud size={16} className="text-accent" /> Синхронизация включена
      </div>
      <div className="text-[13px] text-muted">
        Последняя сверка: {ago(s.lastSync)}
        {s.pending > 0 && ` · ждут отправки: ${s.pending}`}
        {s.busy && ' · синхронизирую…'}
      </div>
      {s.lastError && <div className="text-[13px] text-red-400">Ошибка: {s.lastError}</div>}
      {msg && <div className="text-[13px] text-accent">{msg}</div>}
      <Mazkodi />
      <div className="flex flex-wrap gap-2">
        <button className={`${btnGhost} flex items-center gap-2`} disabled={s.busy} onClick={() => void syncNow()}><RefreshCw size={14} /> Сверить сейчас</button>
        <button className={btnGhost} onClick={() => { if (window.confirm('Отключить синхронизацию на этом устройстве? Список останется, просто перестанет обновляться.')) disconnect(); }}>Отключить</button>
      </div>
    </div>
  );
}
