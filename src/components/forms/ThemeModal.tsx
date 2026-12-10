import { useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { ACCENTS, applyTheme, BG_PRESETS, DEFAULT_THEME, imageToDataUrl, saveTheme, type Theme } from '@/lib/theme';
import { btnGhost, Modal } from './Modal';

interface Props {
  theme: Theme;
  onChange: (t: Theme) => void;
  onClose: () => void;
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="flex flex-col gap-2.5">
    <h3 className="text-[12px] font-semibold uppercase tracking-wider text-muted">{title}</h3>
    {children}
  </section>
);

/** Оформление сайта: фон (пресет, свой цвет или картинка) и цвет неона. Меняется сразу, без кнопки «Сохранить». */
export function ThemeModal({ theme, onChange, onClose }: Props) {
  const [err, setErr] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const set = (patch: Partial<Theme>) => {
    const next = { ...theme, ...patch };
    applyTheme(next);
    if (!saveTheme(next)) setErr('Не удалось сохранить: в хранилище браузера не хватает места. Выберите картинку поменьше.');
    else setErr('');
    onChange(next);
  };

  const pickImage = async (f?: File) => {
    if (!f) return;
    try {
      set({ bg: 'image', image: await imageToDataUrl(f) });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Не удалось загрузить картинку.');
    }
  };

  const swatch = (active: boolean) => `press h-11 rounded-lg border-2 ${active ? 'border-accent' : 'border-transparent'}`;

  return (
    <Modal title="Оформление" onClose={onClose} footer={<button className={btnGhost} onClick={() => set(DEFAULT_THEME)}>Сбросить</button>}>
      <Section title="Фон сайта">
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-5">
          {BG_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              title={p.label}
              aria-label={p.label}
              aria-pressed={theme.bg === p.id}
              onClick={() => set({ bg: p.id, ...(p.accent ? { accent: p.accent, accent2: p.accent2 ?? '' } : {}) })}
              className={swatch(theme.bg === p.id)}
              style={{ background: p.css === 'none' ? p.base : p.css, backgroundSize: 'cover', backgroundPosition: 'center', boxShadow: 'inset 0 0 0 1px rgb(255 255 255 / .12)' }}
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface2 px-3 text-[13px] font-semibold">
            Свой цвет
            <input type="color" value={theme.color} onChange={(e) => set({ bg: 'color', color: e.target.value })} className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0" aria-label="Свой цвет фона" />
          </label>
          <button type="button" className="press inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-surface2 px-3 text-[13px] font-semibold" onClick={() => file.current?.click()}>
            <ImagePlus size={16} />
            Своя картинка
          </button>
          {theme.image && (
            <button type="button" aria-label="Убрать картинку" className="press grid h-10 w-10 place-items-center rounded-lg border border-line bg-surface2 text-muted" onClick={() => set({ image: '', bg: theme.bg === 'image' ? 'night' : theme.bg })}>
              <Trash2 size={16} />
            </button>
          )}
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void pickImage(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
        {theme.bg === 'image' && theme.image && (
          <label className="flex items-center gap-3 text-[13px] text-muted">
            Затемнение
            <input type="range" min="0" max="0.9" step="0.05" value={theme.dim} onChange={(e) => set({ dim: Number(e.target.value) })} className="flex-1 accent-[var(--accent)]" />
            <span className="tnum w-9 text-right text-fg">{Math.round(theme.dim * 100)}%</span>
          </label>
        )}
        <p className="text-[12px] text-muted">Картинка уменьшается и хранится в вашем браузере, на другие устройства она не переносится.</p>
      </Section>

      <Section title="Цвет неона">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {ACCENTS.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => set({ accent: a.color, accent2: '' })}
              aria-pressed={theme.accent === a.color}
              className={`press flex h-11 items-center justify-center rounded-lg border-2 text-[12px] font-semibold ${theme.accent === a.color ? 'border-accent' : 'border-line'}`}
              style={{ color: a.color, boxShadow: `0 0 14px -6px ${a.color}` }}
            >
              {a.label}
            </button>
          ))}
        </div>
        <label className="inline-flex h-10 w-fit cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface2 px-3 text-[13px] font-semibold">
          Свой цвет
          <input type="color" value={theme.accent} onChange={(e) => set({ accent: e.target.value, accent2: '' })} className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0" aria-label="Свой цвет неона" />
        </label>
      </Section>

      {err && <div role="alert" className="text-[13px] font-medium" style={{ color: 'var(--s-dropped)' }}>{err}</div>}
    </Modal>
  );
}
