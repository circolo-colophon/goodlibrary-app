// Come si dispone il testo di un ex libris: un nome che sta sempre nel suo posto, e le lettere lungo
// un cerchio. Codice puro: la larghezza delle lettere la dà chi chiama.

/** Quanto è largo un testo, in proporzione alla sua altezza. */
export type Misura = (testo: string) => number;

/** Sotto questa altezza due righe si leggono meglio di una. */
const PICCOLO = 0.62;

export interface NomeDisposto {
  righe: string[];
  corpo: number;
}

/** Il nome più grande possibile in `largo`: su due righe se è lungo e si può dividere tra le parole. */
export function disponiNome(
  nome: string,
  largo: number,
  massimo: number,
  misura: Misura,
): NomeDisposto {
  const corpoDi = (righe: string[]) =>
    Math.min(massimo, ...righe.map((riga) => largo / Math.max(0.01, misura(riga))));
  const parole = nome.split(/\s+/).filter(Boolean);
  const intero = parole.join(' ');
  const una = { righe: [intero], corpo: corpoDi([intero]) };
  if (parole.length < 2 || una.corpo >= massimo * PICCOLO) return una;
  const due = parole.slice(1).map((_, i) => {
    const righe = [parole.slice(0, i + 1).join(' '), parole.slice(i + 1).join(' ')];
    // Due righe piene occupano più posto in altezza: non possono essere grandi come una.
    return { righe, corpo: Math.min(corpoDi(righe), massimo * PICCOLO) };
  });
  return [una, ...due].reduce((meglio, prova) => (prova.corpo > meglio.corpo ? prova : meglio));
}

export interface Lettera {
  lettera: string;
  /** Di quanto girarla intorno al centro, in gradi. */
  gradi: number;
}

/** Spazio tra le lettere lungo un cerchio, in proporzione alla loro altezza. */
const ARIA = 0.1;

/**
 * Le lettere di un testo lungo un cerchio di raggio `raggio`, senza superare `ampiezza` gradi. In
 * basso si legge da sinistra a destra, quindi girano al contrario.
 */
export function lungoIlCerchio(
  testo: string,
  {
    raggio,
    ampiezza,
    massimo,
    inBasso,
  }: {
    raggio: number;
    ampiezza: number;
    massimo: number;
    inBasso: boolean;
  },
  misura: Misura,
): { lettere: Lettera[]; corpo: number } {
  const lettere = [...testo];
  const larghezze = lettere.map((lettera) => misura(lettera) + ARIA);
  const tutto = larghezze.reduce((somma, una) => somma + una, 0);
  const corpo = Math.min(massimo, ((ampiezza * Math.PI) / 180) * (raggio / tutto));
  let fatto = 0;
  return {
    corpo,
    lettere: lettere.map((lettera, i) => {
      const sua = larghezze[i] ?? 0;
      const centro = fatto + sua / 2 - tutto / 2;
      fatto += sua;
      const gradi = ((centro * corpo) / raggio) * (180 / Math.PI);
      return { lettera, gradi: inBasso ? -gradi : gradi };
    }),
  };
}
