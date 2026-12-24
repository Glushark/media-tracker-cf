import { useEffect, useState } from 'react';

/** Те же пороги, что у сетки библиотеки: 2, 3, 4, 5 и 6 колонок. */
const STEPS: [number, number][] = [[1536, 6], [1280, 5], [1024, 4], [640, 3]];
const columns = () => STEPS.find(([w]) => window.matchMedia(`(min-width: ${w}px)`).matches)?.[1] ?? 2;

/** Сколько карточек в ряду сейчас. Нужно, чтобы короткие блоки вставали рядом, а карточки оставались того же размера. */
export function useColumns(): number {
  const [n, setN] = useState(columns);
  useEffect(() => {
    const update = () => setN(columns());
    const lists = STEPS.map(([w]) => window.matchMedia(`(min-width: ${w}px)`));
    lists.forEach((l) => l.addEventListener('change', update));
    return () => lists.forEach((l) => l.removeEventListener('change', update));
  }, []);
  return n;
}
