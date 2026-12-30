import { cerca, paroleCercate, testoDi } from './cerca';
import { cercaUguali } from './confronta';
import { perConfronto } from './normalizza';
import type { Libro } from './schemi';

/** Un libro che uno o più amici hanno, ognuno nella sua libreria. */
export interface Posseduto {
  /** Quello che corrisponde meglio a ciò che si è scritto. */
  libro: Libro;
  copie: { libro: Libro; altraEdizione: boolean }[];
}

export interface TraAmici {
  libri: Posseduto[];
  /** Ce ne sono altri oltre a quelli chiesti. */
  altri: boolean;
  /** Trovati solo tollerando un errore di battitura. */
  simili: boolean;
}

/** Con una lettera sola corrisponderebbe quasi tutto. */
export const abbastanza = (cercato: string): boolean =>
  paroleCercate(cercato).some((parola) => parola.length > 1);

const alfabeto = new Intl.Collator('it', { numeric: true, sensitivity: 'base' });

/**
 * «Chi ce l'ha?»: cerca nelle librerie di tutti gli amici insieme. I libri devono già essere solo
 * quelli che si possono vedere. Si prepara una volta, e risponde a ogni lettera scritta.
 */
export function cercaTraAmici(libri: Libro[]): {
  /** Da chiamare quando si apre la ricerca: così la prima lettera non aspetta. */
  prepara: () => void;
  cerca: (cercato: string, quanti: number) => TraAmici;
} {
  let pronta: ReturnType<typeof cercaUguali> | undefined;
  const prepara = () => {
    pronta ??= cercaUguali(libri);
    for (const libro of libri) testoDi(libro);
    return pronta;
  };
  const trova = (cercato: string, quanti: number): TraAmici => {
    if (!abbastanza(cercato)) return { libri: [], altri: false, simili: false };
    const { voci, simili } = cerca(libri, cercato, (libro) => [testoDi(libro)]);
    const parole = paroleCercate(cercato);
    // Prima chi ha ciò che si cerca nel titolo o tra gli autori, a inizio parola.
    const vicino = (libro: Libro) => {
      const inizi = ` ${perConfronto([libro.titolo, ...libro.autori].join(' '))}`;
      return parole.every((parola) => inizi.includes(` ${parola}`)) ? 0 : 1;
    };
    const ordinati = voci
      .map((libro) => ({ libro, posto: vicino(libro) }))
      .sort((a, b) => a.posto - b.posto || alfabeto.compare(a.libro.titolo, b.libro.titolo));
    const uguali = pronta ?? prepara();
    const visti = new Set<Libro>();
    const trovati: Posseduto[] = [];
    for (const { libro } of ordinati) {
      if (visti.has(libro)) continue;
      if (trovati.length === quanti) return { libri: trovati, altri: true, simili };
      // Anche le copie scritte in un altro modo, che da sole non corrisponderebbero.
      const stessi = uguali(libro).filter((altro) => !visti.has(altro.libro));
      const copie = [
        { libro, altraEdizione: false },
        ...stessi.map((altro) => ({
          libro: altro.libro,
          altraEdizione: altro.classe === 'altra-edizione',
        })),
      ];
      for (const copia of copie) visti.add(copia.libro);
      trovati.push({ libro, copie });
    }
    return { libri: trovati, altri: false, simili };
  };
  return { prepara, cerca: trova };
}
