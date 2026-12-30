import { type Cercabile, cerca, cercabile, type Trovati, testoDi } from './cerca';
import { cognome } from './id';
import type { Lettura, Libro, Stato } from './schemi';

/** Un libro con le letture della persona a cui appartiene. */
export interface VoceLibreria {
  libro: Libro;
  /** Quella in corso, altrimenti l'ultima. `null` se non si è detto a che punto si è. */
  lettura: Lettura | null;
  /** Letto almeno una volta, anche se ora lo si sta rileggendo. */
  letto: boolean;
  voto: number | null;
  /** Tutte, dalla più recente. */
  letture: Lettura[];
}

/**
 * Le letture di uno stesso libro, dalla più recente: prima quella in corso, poi una rilettura in
 * programma, poi le finite. Tra queste conta la data e non quando si sono scritte, perché di un
 * libro letto anni fa ci si ricorda spesso dopo. Chi non ha date va in fondo.
 */
export function dallaPiuRecente(letture: Lettura[]): Lettura[] {
  const chiave = ({ stato, inizio, fine }: Lettura) => {
    const posto = stato === 'in-lettura' ? 2 : stato === 'da-leggere' ? 1 : 0;
    return `${posto} ${fine ?? inizio ?? ''}`;
  };
  // Gli id delle letture sono in ordine di creazione.
  return letture
    .map((lettura) => ({ lettura, chiave: chiave(lettura) }))
    .sort((a, b) => {
      if (a.chiave !== b.chiave) return a.chiave < b.chiave ? 1 : -1;
      return a.lettura.id < b.lettura.id ? 1 : -1;
    })
    .map(({ lettura }) => lettura);
}

export function componiLibreria(
  libri: Libro[],
  letture: Lettura[],
  login: string | null,
): VoceLibreria[] {
  const mie = new Map<string, Lettura[]>();
  for (const lettura of letture) {
    if (lettura.utente !== login) continue;
    const altre = mie.get(lettura.libroId);
    if (altre) altre.push(lettura);
    else mie.set(lettura.libroId, [lettura]);
  }
  return libri.map((libro) => {
    const sue = dallaPiuRecente(mie.get(libro.id) ?? []);
    return {
      libro,
      lettura: sue[0] ?? null,
      letto: sue.some(({ stato }) => stato === 'letto'),
      voto: sue.find(({ voto }) => voto !== null)?.voto ?? null,
      letture: sue,
    };
  });
}

export const FILTRI = [
  'tutti',
  'in-lettura',
  'da-leggere',
  'letto',
  'abbandonato',
  'da-completare',
] as const;
export type Filtro = (typeof FILTRI)[number];

export const statoDi = ({ lettura }: VoceLibreria): Stato | null => lettura?.stato ?? null;

export function conta(voci: VoceLibreria[]): Record<Filtro, number> {
  const conti = {
    tutti: voci.length,
    'in-lettura': 0,
    'da-leggere': 0,
    letto: 0,
    abbandonato: 0,
    'da-completare': 0,
  };
  for (const voce of voci) {
    const stato = statoDi(voce);
    if (stato) conti[stato]++;
    if (voce.libro.daCompletare) conti['da-completare']++;
  }
  return conti;
}

const passa = (voce: VoceLibreria, filtro: Filtro): boolean =>
  filtro === 'tutti' ||
  (filtro === 'da-completare' ? voce.libro.daCompletare : statoDi(voce) === filtro);

export const filtra = (voci: VoceLibreria[], filtro: Filtro): VoceLibreria[] =>
  voci.filter((voce) => passa(voce, filtro));

/** Prepara il testo di una voce la prima volta che serve: finché non si cerca, non costa nulla. */
const unaVolta = (prepara: (voce: VoceLibreria) => (string | null)[]) => {
  const pronti = new WeakMap<VoceLibreria, Cercabile>();
  return (voce: VoceLibreria): Cercabile => {
    const pronto = pronti.get(voce) ?? cercabile(prepara(voce));
    pronti.set(voce, pronto);
    return pronto;
  };
};
const etichetteDi = unaVolta(({ letture }) => letture.flatMap(({ etichette }) => etichette));
const recensioniDi = unaVolta(({ letture }) => letture.map(({ recensione }) => recensione));

/** Cerca nei dati del libro e nelle etichette; nelle recensioni solo se lo si chiede. */
export const cercaVoci = (
  voci: VoceLibreria[],
  cercato: string,
  nelleRecensioni = false,
): Trovati<VoceLibreria> =>
  cerca(voci, cercato, (voce) => [
    testoDi(voce.libro),
    etichetteDi(voce),
    ...(nelleRecensioni ? [recensioniDi(voce)] : []),
  ]);

export const ORDINI = ['aggiunta', 'lettura', 'titolo', 'autore', 'voto'] as const;
export type Ordine = (typeof ORDINI)[number];

const alfabeto = new Intl.Collator('it', { numeric: true, sensitivity: 'base' });

/** Particelle che nei cognomi italiani, scritte maiuscole, contano nell'ordine: `De Carlo`. */
const PARTICELLA =
  /^(?:D[aei]|D[ae]l|Del?l[aeo]|D[ae]gli|Dei|L[aeio]|Lo|D['’].*|Van|Von|Mc|Mac|O['’])$/;

/** `Andrea De Carlo` → `De Carlo Andrea`; `Ludwig van Beethoven` → `Beethoven Ludwig van`. */
function chiaveAutore({ autori }: Libro): string | null {
  const autore = autori[0]?.trim();
  if (!autore) return null;
  if (autore.includes(',')) return autore.replace(',', '');
  const parole = autore.split(/\s+/);
  let inizio = parole.lastIndexOf(cognome(autore));
  while (inizio > 1 && PARTICELLA.test(parole[inizio - 1] ?? '')) inizio--;
  return [...parole.slice(inizio), ...parole.slice(0, inizio)].join(' ');
}

const chiavi: Record<Ordine, (voce: VoceLibreria) => string | number | null> = {
  aggiunta: ({ libro }) => libro.creatoIl,
  lettura: ({ lettura }) => lettura?.fine ?? lettura?.inizio ?? null,
  voto: ({ voto }) => voto,
  titolo: ({ libro }) => libro.titolo,
  autore: ({ libro }) => chiaveAutore(libro),
};

/**
 * Date e voti dal più alto, testi dalla A. Chi non ha il dato va in fondo; a pari merito decide il
 * titolo. `2026` finisce dopo tutte le date più precise dello stesso anno.
 */
export function ordina(voci: VoceLibreria[], ordine: Ordine): VoceLibreria[] {
  const crescente = ordine === 'titolo' || ordine === 'autore';
  const confronta = (a: string | number, b: string | number) => {
    if (crescente) return alfabeto.compare(String(a), String(b));
    if (a === b) return 0;
    return a < b ? 1 : -1;
  };
  return voci
    .map((voce) => ({ voce, chiave: chiavi[ordine](voce) }))
    .sort((a, b) => {
      if (a.chiave === null || b.chiave === null) {
        if (a.chiave !== b.chiave) return a.chiave === null ? 1 : -1;
      } else {
        const esito = confronta(a.chiave, b.chiave);
        if (esito) return esito;
      }
      return alfabeto.compare(a.voce.libro.titolo, b.voce.libro.titolo);
    })
    .map(({ voce }) => voce);
}

/** I libri che si stanno leggendo, dal cominciato più di recente. */
export function inCorso(voci: VoceLibreria[]): VoceLibreria[] {
  return ordina(filtra(voci, 'in-lettura'), 'lettura');
}
