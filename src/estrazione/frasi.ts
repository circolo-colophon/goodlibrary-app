import type { Riga } from './righe';

/** Una o più righe che formano una frase sola. */
export interface Frase {
  testo: string;
  righe: [Riga, ...Riga[]];
  /** Posizione della prima riga nell'elenco ricevuto. */
  indice: number;
}

/** Ciò che apre un'altra informazione del colophon: una frase non prosegue mai oltre. */
export const FORMULA =
  /©|\(c\)|copyright|\b(?:isbn|ean)\b|\btitol[oi] |^(?:nuova |prima )?(?:traduzion|trad\.|tradott)|^(?:edizione )?a cura|\bedizione\b|\bristamp|^stampa|\bstampat[oa]\b|finito di|www\.|https?:|diritti|proprietà|progetto|^grafica|copertina|immagin|illustrazion|first published|published|^collana|^redazione|impaginazion|^per (?:il|la|le|i|gli|l') ?|^tiratura|^anno\b|printed/i;

const RUOLO_IN_SOSPESO = /^(?:traduzione|traduttore|traduttrice|a cura|curatore|curatrice)\b.*:$/i;
const IN_SOSPESO = /(?:^|\s)(?:di|da|dal|dall'\w+|del|della|dello|e|ed|a|&|\/)$|,$/i;

/** Unisce una riga alla successiva quando la frase chiaramente continua. */
export function unisciFrasi(righe: Riga[]): Frase[] {
  const frasi: Frase[] = [];
  for (let i = 0; i < righe.length; i++) {
    const prima = righe[i];
    if (!prima) continue;
    const frase: Frase = { testo: prima.testo, righe: [prima], indice: prima.indice };
    for (let dopo = righe[i + 1]; dopo && frase.righe.length < 4; dopo = righe[i + 1]) {
      const spezzata = /\p{Ll}-$/u.test(frase.testo) && /^\p{Ll}/u.test(dopo.testo);
      const sospesa = IN_SOSPESO.test(frase.testo) || RUOLO_IN_SOSPESO.test(frase.testo);
      if (!spezzata && (!sospesa || FORMULA.test(dopo.testo))) break;
      frase.testo = spezzata
        ? frase.testo.slice(0, -1) + dopo.testo
        : `${frase.testo} ${dopo.testo}`;
      frase.righe.push(dopo);
      i++;
    }
    frasi.push(frase);
  }
  return frasi;
}
