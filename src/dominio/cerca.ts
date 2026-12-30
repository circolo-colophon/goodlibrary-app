import { perConfronto } from './normalizza';
import type { Libro } from './schemi';

// La ricerca mentre si scrive, uguale nella propria libreria e in quelle degli amici. `ritrova.ts` è
// per una foto e `confronta.ts` per due libri salvati: qui c'è solo ciò che una persona ha battuto.

/** Un testo preparato una volta sola, in cui cercare molte volte. */
export interface Cercabile {
  testo: string;
  /** Solo le parole in cui si tollera un errore. */
  lunghe: string[];
}

/** Sotto le cinque lettere un errore cambia la parola: `sale` e `sole`. */
const LUNGA = 5;

/** `L'età` si trova anche scrivendo `leta`. */
const CON_APOSTROFO = /\p{L}+['’]\p{L}+/gu;
/** `J.R.R.`, `J. R. R.` e `jrr` sono la stessa cosa. */
const INIZIALI = /(?<!\p{L})\p{L}\.(?:\s?\p{L}\.)+/gu;
const attacca = (iniziali: string) => iniziali.replace(/[.\s]/g, '');

export function cercabile(testi: (string | null)[]): Cercabile {
  const intero = testi.filter(Boolean).join(' ');
  // Le forme attaccate si aggiungono in fondo. Cercarle costa: prima si guarda se ce ne possono essere.
  const unite = [
    ...(/['’]/.test(intero) ? (intero.match(CON_APOSTROFO) ?? []) : []).map((parola) =>
      parola.replace(/['’]/, ''),
    ),
    ...(intero.includes('.') ? (intero.match(INIZIALI) ?? []) : []).map(attacca),
  ];
  const testo = perConfronto([intero, ...unite].join(' '));
  return { testo, lunghe: testo.split(' ').filter((parola) => parola.length >= LUNGA) };
}

const pronti = new WeakMap<Libro, Cercabile>();

/** Tutto ciò che di un libro si può cercare, tranne quello che ne dice chi lo legge. */
export function testoDi(libro: Libro): Cercabile {
  let pronto = pronti.get(libro);
  if (!pronto) {
    pronto = cercabile([
      libro.titolo,
      libro.sottotitolo,
      ...libro.autori,
      ...libro.traduttori,
      ...libro.curatori,
      libro.editore,
      libro.collana,
      libro.titoloOriginale,
      ...libro.generi,
    ]);
    pronti.set(libro, pronto);
  }
  return pronto;
}

/**
 * Se `scritta` diventa l'inizio di `parola` con una sola correzione: una lettera sbagliata, di
 * troppo, mancante, o due scambiate. Basta l'inizio, perché si cerca anche a metà parola.
 */
export function unErrore(scritta: string, parola: string): boolean {
  let i = 0;
  while (i < scritta.length && scritta[i] === parola[i]) i++;
  if (i === scritta.length) return true;
  const resto = scritta.slice(i + 1);
  return (
    parola.startsWith(resto, i + 1) ||
    parola.startsWith(resto, i) ||
    parola.startsWith(scritta.slice(i), i + 1) ||
    (scritta[i] === parola[i + 1] &&
      scritta[i + 1] === parola[i] &&
      parola.startsWith(scritta.slice(i + 2), i + 2))
  );
}

export const paroleCercate = (cercato: string): string[] =>
  perConfronto(cercato.replace(INIZIALI, (iniziali) => `${attacca(iniziali)} `))
    .split(' ')
    .filter(Boolean);

export interface Trovati<V> {
  voci: V[];
  /** Nessuna corrispondeva davvero: queste ci somigliano, con un errore di battitura. */
  simili: boolean;
}

/**
 * Le voci che contengono tutte le parole, in qualunque ordine e anche solo in parte. Gli errori si
 * tollerano solo se così non si trova nulla: altrimenti `carta` porterebbe anche tutte le `carte`.
 */
export function cerca<V>(voci: V[], cercato: string, testi: (voce: V) => Cercabile[]): Trovati<V> {
  const parole = paroleCercate(cercato);
  if (!parole.length) return { voci, simili: false };
  const contiene = (dove: Cercabile[], parola: string) =>
    dove.some(({ testo }) => testo.includes(parola));
  const esatte = voci.filter((voce) => {
    const dove = testi(voce);
    return parole.every((parola) => contiene(dove, parola));
  });
  // Un numero con una cifra diversa è un altro numero.
  const correggibile = (parola: string) => parola.length >= LUNGA && !/\d/.test(parola);
  if (esatte.length || !parole.some(correggibile)) return { voci: esatte, simili: false };
  const vicine = voci.filter((voce) => {
    const dove = testi(voce);
    return parole.every(
      (parola) =>
        contiene(dove, parola) ||
        (correggibile(parola) &&
          dove.some(({ lunghe }) => lunghe.some((altra) => unErrore(parola, altra)))),
    );
  });
  return { voci: vicine, simili: vicine.length > 0 };
}
