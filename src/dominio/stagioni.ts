/** Che cosa passa dietro la Libreria in certi periodi dell'anno. Le regole sono in Plans/stile.md. */
export type Effetto = 'neve' | 'petali' | 'lucciole' | 'foglie';

/** Mese e giorno, estremi compresi. Se il primo viene dopo il secondo, in mezzo c'è Capodanno. */
const PERIODI: [da: string, a: string, effetto: Effetto][] = [
  ['12-08', '01-06', 'neve'],
  ['03-21', '04-20', 'petali'],
  ['06-01', '06-30', 'lucciole'],
  ['10-01', '11-02', 'foglie'],
];

/** L'effetto di un giorno, per esempio `2026-12-28`; `null` se non ce n'è. */
export function effettoDi(giorno: string): Effetto | null {
  const g = giorno.slice(5);
  const dentro = PERIODI.find(([da, a]) => (da <= a ? da <= g && g <= a : da <= g || g <= a));
  return dentro?.[2] ?? null;
}
