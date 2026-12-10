import { GENRES } from '@/lib/taxonomy';

/** Жанры выбираются только из фиксированного списка. */
export function GenrePicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const toggle = (g: string) => onChange(value.includes(g) ? value.filter((x) => x !== g) : [...value, g]);
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Жанры">
      {GENRES.map((g) => {
        const on = value.includes(g);
        return (
          <button
            key={g}
            type="button"
            onClick={() => toggle(g)}
            aria-pressed={on}
            className={`neon neon-sm press h-8 rounded-full border px-3 text-[13px] font-medium ${on ? 'neon-on' : 'text-muted'}`}
          >
            {g}
          </button>
        );
      })}
    </div>
  );
}
