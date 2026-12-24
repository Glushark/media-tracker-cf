/** Оформление: фон всего сайта и цвет неона. Хранится в браузере, применяется до первой отрисовки. */

export interface Theme {
  /** id пресета фона, 'color' (свой цвет) или 'image' (своя картинка) */
  bg: string;
  color: string;
  /** Картинка как data-URL (уменьшенная), если выбран фон 'image' */
  image: string;
  /** Затемнение картинки, 0–0.9 */
  dim: number;
  accent: string;
  /** Второй неон (свечение с другой стороны карточек); пусто = как основной */
  accent2: string;
}

/** accent и accent2: если заданы, выбор фона сразу подбирает и цвета неона */
export interface BgPreset {
  id: string;
  label: string;
  base: string;
  css: string;
  accent?: string;
  accent2?: string;
  /** Точка фокуса картинки на узком экране (телефон), чтобы главный объект не обрезался */
  posMobile?: string;
}

const grad = (a: string, b: string, c?: string) => `linear-gradient(160deg, ${a}, ${b}${c ? `, ${c}` : ''})`;

/** Сцена как на референсе: лазерные лучи из-под потолка и светящиеся кольца (голубое слева, розовое справа). */
const rings = (a: string, b: string) => {
  const beams = [60, 330, 560, 800, 1040, 1270, 1540]
    .map((x, i) => `<line x1="800" y1="-60" x2="${x}" y2="920" stroke="${i % 2 ? b : a}" stroke-width="${i === 3 ? 3 : 2}" opacity="${i === 3 ? 0.3 : 0.2}"/>`)
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
<defs><filter id="g" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="9"/></filter></defs>
<g filter="url(#g)" opacity=".9">${beams}</g>
<g fill="none">
<circle cx="90" cy="640" r="330" stroke="${a}" stroke-width="5" opacity=".55" filter="url(#g)"/>
<circle cx="90" cy="640" r="330" stroke="${a}" stroke-width="1.5" opacity=".7"/>
<circle cx="1530" cy="250" r="250" stroke="${b}" stroke-width="5" opacity=".5" filter="url(#g)"/>
<circle cx="1530" cy="250" r="250" stroke="${b}" stroke-width="1.5" opacity=".65"/>
</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
};

const glows = (a: string, b: string, c: string) =>
  `radial-gradient(ellipse 55% 65% at 6% 35%, rgb(${a} / .24), transparent 62%), radial-gradient(ellipse 55% 60% at 96% 20%, rgb(${b} / .28), transparent 62%), radial-gradient(ellipse 75% 45% at 50% 115%, rgb(${c} / .3), transparent 66%)`;

/** Картинка из public/backgrounds с лёгким затемнением, чтобы карточки читались. */
const picture = (name: string, dim: number) => `linear-gradient(rgb(7 5 12 / ${dim}), rgb(7 5 12 / ${dim})), url("${import.meta.env.BASE_URL}backgrounds/${name}.jpg")`;

export const BG_PRESETS: BgPreset[] = [
  {
    id: 'hood', label: 'Неон-капюшон', base: '#07070c', accent: '#00f3ff', accent2: '#ff007f', posMobile: '54% 50%',
    css: 'linear-gradient(rgb(7 7 12 / .32), rgb(7 7 12 / .32)), url("' + import.meta.env.BASE_URL + 'backgrounds/hood.jpg")',
  },
  { id: 'moon', label: 'Красная луна', base: '#0a0208', accent: '#ff4d6d', accent2: '#ff8a5c', posMobile: '82% 50%', css: picture('moon', 0.1) },
  { id: 'camellia', label: 'Ночные камелии', base: '#07050d', accent: '#ff6f8a', accent2: '#ffb2a6', posMobile: '96% 50%', css: picture('camellia', 0.05) },
  { id: 'popart', label: 'Вампирский поп-арт', base: '#0b0614', accent: '#ff3d8b', accent2: '#8a5cff', posMobile: '88% 50%', css: picture('popart', 0.25) },
  {
    id: 'cyber', label: 'Киберпанк', base: '#07070c', accent: '#00f3ff', accent2: '#ff007f',
    css: `${glows('0 229 255', '255 61 240', '120 60 255')}, ${rings('#2ee6ff', '#ff4df0')}, linear-gradient(180deg, #0a0820, #130a30 55%, #090517)`,
  },
  {
    id: 'synth', label: 'Синтвейв', base: '#12061f', accent: '#ff3df0', accent2: '#7c5cff',
    css: `${glows('124 92 255', '255 61 160', '255 61 240')}, ${rings('#9a7bff', '#ff4da6')}, linear-gradient(180deg, #12061f, #240a3a 55%, #0e0418)`,
  },
  {
    id: 'aurora', label: 'Аврора', base: '#04141a', accent: '#39ff88', accent2: '#28e0ff',
    css: `${glows('57 255 136', '40 224 255', '70 90 255')}, ${rings('#39ff88', '#28e0ff')}, linear-gradient(180deg, #04141a, #08242c 55%, #040d12)`,
  },
  { id: 'night', label: 'Ночь', base: '#0a0c12', css: 'none' },
  { id: 'graphite', label: 'Графит', base: '#121316', css: 'none' },
  { id: 'indigo', label: 'Индиго', base: '#0b0d1f', css: grad('#0b0d1f', '#1a1245', '#0b0d1f') },
  { id: 'purple', label: 'Пурпур', base: '#120a1c', css: grad('#120a1c', '#2c0f3d', '#0d0714') },
  { id: 'ocean', label: 'Океан', base: '#06121a', css: grad('#06121a', '#0a2a3a', '#050d14') },
  { id: 'emerald', label: 'Изумруд', base: '#06140f', css: grad('#06140f', '#0c3322', '#050f0b') },
  { id: 'wine', label: 'Бордо', base: '#170a10', css: grad('#170a10', '#3a1020', '#100608') },
];

export const ACCENTS: { id: string; label: string; color: string; fg: string }[] = [
  { id: 'cyan', label: 'Циан', color: '#00f3ff', fg: '#031218' },
  { id: 'magenta', label: 'Маджента', color: '#ff007f', fg: '#1a0316' },
  { id: 'violet', label: 'Фиолетовый', color: '#a78bff', fg: '#0f0830' },
  { id: 'green', label: 'Зелёный', color: '#39ff88', fg: '#02150b' },
  { id: 'amber', label: 'Янтарь', color: '#ffb02e', fg: '#1a1000' },
  { id: 'red', label: 'Красный', color: '#ff4d6d', fg: '#1c0309' },
];

export const DEFAULT_THEME: Theme = { bg: 'hood', color: '#07070c', image: '', dim: 0.45, accent: '#00f3ff', accent2: '#ff007f' };

const KEY = 'mediatracker.theme';

export function loadTheme(): Theme {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_THEME, ...(JSON.parse(raw) as Partial<Theme>) };
  } catch { /* хранилище недоступно: берём тему по умолчанию */ }
  return DEFAULT_THEME;
}

/** false, если не удалось сохранить (например, картинка слишком большая для хранилища). */
export function saveTheme(t: Theme): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(t));
    return true;
  } catch {
    return false;
  }
}

/** Тёмный текст на светлом неоне и наоборот. */
const fgFor = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#031218';
  const n = parseInt(m[1], 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.55 ? '#05070a' : '#ffffff';
};

export function applyTheme(t: Theme): void {
  const root = document.documentElement.style;
  const preset = BG_PRESETS.find((p) => p.id === t.bg);
  let base = preset?.base ?? t.color;
  let image = preset?.css ?? 'none';
  if (t.bg === 'image' && t.image) {
    base = '#06070a';
    image = `linear-gradient(rgb(0 0 0 / ${t.dim}), rgb(0 0 0 / ${t.dim})), url("${t.image}")`;
  } else if (t.bg === 'image') {
    image = 'none';
  }
  root.setProperty('--bg-pos-m', preset?.posMobile ?? 'center');
  root.setProperty('--bg', base);
  root.setProperty('--bg-image', image);
  root.setProperty('--accent', t.accent);
  root.setProperty('--accent2', t.accent2 || t.accent);
  root.setProperty('--accent-fg', fgFor(t.accent));
  ensureBgLayer();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', base);
}

/**
 * Фон рисуется отдельным слоем на весь экран (fixed), а не на body: так картинка не растягивается
 * на всю длину страницы и корректно работает на iPhone, где background-attachment: fixed не поддерживается.
 */
function ensureBgLayer(): void {
  if (document.getElementById('app-bg')) return;
  const el = document.createElement('div');
  el.id = 'app-bg';
  el.setAttribute('aria-hidden', 'true');
  document.body.prepend(el);
}

/** Уменьшает выбранную картинку, чтобы она поместилась в хранилище браузера. */
export function imageToDataUrl(file: File, maxSide = 1600): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Не удалось открыть картинку.')); };
    img.src = url;
  });
}
