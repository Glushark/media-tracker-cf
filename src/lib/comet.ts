/**
 * Бегунки по неоновым рамкам. Два светлых «хвоста» бегут по периметру блока с одинаковой скоростью в пикселях
 * в секунду: на длинной и короткой стороне, на маленькой кнопке и большом блоке скорость одна и без рывков.
 * Положение считается в JS и передаётся в CSS как углы конического градиента (--ca/--cm/--ch и --cb/--cn/--ci).
 */
const LAP = 2.8; // секунд на полный круг: одинаково для любого блока и кнопки, то есть скорость пропорциональна периметру

function angleAt(s: number, w: number, h: number): number {
  const p = 2 * (w + h);
  s = ((s % p) + p) % p;
  let x: number;
  let y: number;
  if (s < w) { x = s; y = 0; }
  else if (s < w + h) { x = w; y = s - w; }
  else if (s < 2 * w + h) { x = w - (s - w - h); y = h; }
  else { x = 0; y = h - (s - 2 * w - h); }
  const deg = (Math.atan2(x - w / 2, -(y - h / 2)) * 180) / Math.PI;
  return (deg + 360) % 360;
}

function rel(a: number, from: number): number {
  return (((a - from) % 360) + 360) % 360;
}

function paint(el: HTMLElement, head: number, len: number, w: number, h: number, names: [string, string, string]) {
  const a0 = angleAt(head - len, w, h);
  const am = angleAt(head - len / 2, w, h);
  const ah = angleAt(head, w, h);
  el.style.setProperty(names[0], `${a0.toFixed(2)}deg`);
  el.style.setProperty(names[1], `${rel(am, a0).toFixed(2)}deg`);
  el.style.setProperty(names[2], `${rel(ah, a0).toFixed(2)}deg`);
}

export function initComets(): void {
  if (typeof window === 'undefined' || !window.matchMedia('(hover: hover)').matches) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let hovered: HTMLElement[] = [];
  let running = false;

  const frame = (now: number) => {
    if (!hovered.length) { running = false; return; }
    for (const el of hovered) {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (w < 8 || h < 8) continue;
      const p = 2 * (w + h);
      const len = Math.min(140, Math.max(40, p * 0.13));
      const head = ((now / 1000) / LAP) * p;
      paint(el, head, len, w, h, ['--ca', '--cm', '--ch']);
      paint(el, head + (w + h), len, w, h, ['--cb', '--cn', '--ci']);
    }
    requestAnimationFrame(frame);
  };

  // Наведение отслеживается событиями: цепочка .neon от элемента под курсором наружу
  document.addEventListener(
    'mouseover',
    (e) => {
      const chain: HTMLElement[] = [];
      let el = (e.target as Element | null)?.closest<HTMLElement>('.neon') ?? null;
      while (el) {
        if (!el.closest('[data-no-comet]')) chain.push(el);
        el = el.parentElement?.closest<HTMLElement>('.neon') ?? null;
      }
      hovered = chain;
      if (chain.length && !running) { running = true; requestAnimationFrame(frame); }
    },
    { passive: true },
  );
  document.addEventListener('mouseleave', () => { hovered = []; });
}
