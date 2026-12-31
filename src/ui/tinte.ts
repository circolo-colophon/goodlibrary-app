/**
 * Le tinte di ogni aspetto. La prima è quella di partenza. I colori stanno in
 * `stile/variabili.css`; i nomi anche in `public/aspetto.js`, che le mette prima del primo disegno.
 */
export const TINTE = {
  vetrina: { limone: 'Limone', salvia: 'Salvia', corallo: 'Corallo' },
  scaffale: { bosco: 'Verde bosco', notte: 'Blu notte', bordeaux: 'Bordeaux' },
} as const satisfies Record<string, Record<string, string>>;
