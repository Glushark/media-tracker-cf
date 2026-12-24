/** Цепи поверх постера: тайтл уже в библиотеке. Рисунок один на страницу (ChainDefs), карточки на него ссылаются. */

const N = 18;
const STEP = Math.hypot(200, 300) / 2 / N;
const links = Array.from({ length: 2 * N + 1 }, (_, k) => k - N);

export function ChainDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true">
      <symbol id="chains" viewBox="0 0 200 300">
        {[-1, 1].map((side) => (
          <g key={side} transform={`translate(100 150) rotate(${side * 56.31})`}>
            {/* Звенья ребром к нам лежат ниже, поверх них — развёрнутые */}
            {links.filter((k) => k % 2 !== 0).map((k) => (
              <g key={k} transform={`translate(${(k * STEP).toFixed(1)} 0)`}>
                <rect x="-6.4" y="-1.7" width="12.8" height="3.4" rx="1.7" fill="#1e2530" stroke="var(--neon-color)" strokeOpacity=".55" strokeWidth=".8" />
                <path d="M-4 -.6h8" stroke="#8796ad" strokeWidth=".7" strokeLinecap="round" />
              </g>
            ))}
            {links.filter((k) => k % 2 === 0).map((k) => (
              <g key={k} transform={`translate(${(k * STEP).toFixed(1)} 0)`} fill="none">
                <ellipse rx="7" ry="4.5" stroke="var(--neon-color)" strokeOpacity=".6" strokeWidth="4" />
                <ellipse rx="7" ry="4.5" stroke="#1e2530" strokeWidth="2.8" />
                <path d="M-5.6 -2.9a7 4.5 0 0 1 10 -.5" stroke="#a9b7cc" strokeWidth=".9" strokeLinecap="round" />
              </g>
            ))}
          </g>
        ))}
      </symbol>
    </svg>
  );
}

/** fresh — только что добавили: цепи падают на постер, а не появляются. */
export function Chains({ fresh }: { fresh?: boolean }) {
  return (
    <div className={`pointer-events-none absolute inset-0 ${fresh ? 'chains-fresh' : ''}`}>
      <svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" className="chains absolute inset-0 h-full w-full" aria-hidden="true"><use href="#chains" /></svg>
      <span className="chains-plate"><i /><i /><i /><i />В библиотеке</span>
    </div>
  );
}
