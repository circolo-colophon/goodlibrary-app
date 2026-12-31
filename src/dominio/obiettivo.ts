import { stessoValore } from './formato';
import type { Utente } from './schemi';

// L'obiettivo di lettura: quanti libri finire in un anno. Sta nel profilo, un numero per ogni anno:
// `{ "2026": 24 }`. Lo vede solo chi l'ha scritto: agli altri lo toglie `archivio/visibili.ts`.

export const OBIETTIVO_MASSIMO = 365;

type Oggetto = Record<string, unknown>;
const ANNO = /^\d{4}$/;

const eOggetto = (valore: unknown): valore is Oggetto =>
  typeof valore === 'object' && valore !== null && !Array.isArray(valore);
const oggetto = (valore: unknown): Oggetto => (eOggetto(valore) ? valore : {});

export const obiettivoValido = (quanti: unknown): quanti is number =>
  typeof quanti === 'number' &&
  Number.isInteger(quanti) &&
  quanti >= 1 &&
  quanti <= OBIETTIVO_MASSIMO;

/** `null` se per quell'anno non c'è, o se è scritto in un modo che questa versione non capisce. */
export function obiettivoDi({ obiettivi }: Pick<Utente, 'obiettivi'>, anno: number): number | null {
  const quanti = oggetto(obiettivi)[anno];
  return obiettivoValido(quanti) ? quanti : null;
}

export const anniConObiettivo = (utente: Pick<Utente, 'obiettivi'>): number[] =>
  Object.keys(oggetto(utente.obiettivi))
    .filter((anno) => ANNO.test(anno) && obiettivoDi(utente, Number(anno)) !== null)
    .map(Number);

/** `null` toglie l'obiettivo. Gli altri anni restano com'erano, anche se qui non si sanno leggere. */
export function conObiettivo(utente: Utente, anno: number, quanti: number | null): Utente {
  if (quanti !== null && !obiettivoValido(quanti)) {
    throw new Error(`Scegli un numero da 1 a ${OBIETTIVO_MASSIMO}.`);
  }
  const { obiettivi: prima, ...resto } = utente;
  const { [anno]: _, ...altri } = oggetto(prima);
  const obiettivi = quanti === null ? altri : { ...altri, [anno]: quanti };
  // Senza obiettivi il campo non c'è: il profilo torna uguale a com'era prima di fissarne uno.
  return Object.keys(obiettivi).length ? { ...resto, obiettivi } : resto;
}

/**
 * Ogni anno si fonde da sé. Se è cambiato in due modi diversi resta quello di qui, cioè di chi
 * arriva per ultimo: come per l'emblema, non vale una domanda. `undefined` se non ne resta nessuno.
 */
export function fondiObiettivi(base: unknown, locale: unknown, remoto: unknown): unknown {
  const scegli = (b: unknown, l: unknown, r: unknown) => (stessoValore(b, l) ? r : l);
  const unAltroFormato = [locale, remoto].some((v) => v !== undefined && !eOggetto(v));
  if (unAltroFormato) return scegli(base, locale, remoto);
  const [b, l, r] = [oggetto(base), oggetto(locale), oggetto(remoto)];
  const fusi: Oggetto = {};
  for (const anno of [...new Set([...Object.keys(l), ...Object.keys(r)])].sort()) {
    const quanti = scegli(b[anno], l[anno], r[anno]);
    if (quanti !== undefined) fusi[anno] = quanti;
  }
  return Object.keys(fusi).length ? fusi : undefined;
}

/** Ciò che una persona scrive nella casella; `null` se non è un numero da 1 a 365. */
export function obiettivoScritto(testo: string): number | null {
  const pulito = testo.trim();
  const quanti = /^\d+$/.test(pulito) ? Number(pulito) : null;
  return obiettivoValido(quanti) ? quanti : null;
}

/** Da questo giorno al 31 dicembre si pensa all'anno dopo. */
const DAL_GIORNO = '12-15';

/** L'anno per cui si può fissare un obiettivo: quello in corso, o il prossimo dal 15 dicembre. */
export function annoDaFissare(oggi: string): number {
  const anno = Number(oggi.slice(0, 4));
  return oggi.slice(5) >= DAL_GIORNO ? anno + 1 : anno;
}

export const quantiLibri = (n: number) => (n === 1 ? '1 libro' : `${n} libri`);

/** A che punto si è, e basta: mai un giudizio, un ritmo da tenere o un confronto. */
export function aChePunto(letti: number, obiettivo: number): string {
  if (letti < obiettivo) return `${letti} di ${quantiLibri(obiettivo)}`;
  if (letti === obiettivo) return `Obiettivo raggiunto: ${quantiLibri(letti)}`;
  return `${quantiLibri(letti)}, ${letti - obiettivo} più dell’obiettivo`;
}
