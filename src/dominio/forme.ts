/**
 * Misure dei libri disegnati: dorsi e cartoncini. Dipendono solo dai dati del libro, così un libro
 * ha lo stesso aspetto su ogni dispositivo. Tutte le misure dei dorsi sono in rem, da 16 px.
 */

export const CARTONCINI = 7;

const PX = 16;
const DORSO = { stretto: 32, largo: 74, basso: 178, alto: 206 };
/** Lo spessore di un libro di cui si sanno le pagine: tra i due estremi cresce in proporzione. */
const SOTTILE = { pagine: 80, larghezza: 32 };
const SPESSO = { pagine: 980, larghezza: 92 };
/** Margini in alto e in basso, fascetta colorata e spazio prima di lei. */
const OCCUPATO = 38;
/** Dal corpo della bozza al più piccolo ammesso. */
const CORPI = [18, 17, 16, 15, 14];
const INTERLINEA = 1.02;

/** Un numero tra 0 e 1 sempre uguale per lo stesso testo (FNV-1a, con un rimescolamento finale). */
export function sorte(testo: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < testo.length; i++) h = Math.imul(h ^ testo.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

/** Quale dei sette cartoncini tocca a un libro senza immagine. */
export const cartoncinoDi = (id: string): number => Math.floor(sorte(id) * CARTONCINI);

export interface Dorso {
  larghezza: number;
  altezza: number;
  corpo: number;
  /** Il titolo già diviso in righe; se è troppo lungo finisce con i puntini. */
  righe: string[];
}

export function dorsoDi({
  id,
  titolo,
  pagine,
}: {
  id: string;
  titolo: string;
  pagine: number | null;
}): Dorso {
  const { stretto, largo, basso, alto } = DORSO;
  const larghezza = Math.round(
    pagine ? spessoreDi(pagine) : stretto + sorte(id) * (largo - stretto),
  );
  const altezza = Math.round(basso + sorte(`altezza ${id}`) * (alto - basso));
  const { corpo, righe } = titoloSulDorso(titolo, larghezza, altezza - OCCUPATO);
  return { larghezza: larghezza / PX, altezza: altezza / PX, corpo: corpo / PX, righe };
}

function spessoreDi(pagine: number): number {
  const quanto = (pagine - SOTTILE.pagine) / (SPESSO.pagine - SOTTILE.pagine);
  const larghezza = SOTTILE.larghezza + quanto * (SPESSO.larghezza - SOTTILE.larghezza);
  return Math.min(SPESSO.larghezza, Math.max(SOTTILE.larghezza, larghezza));
}

function titoloSulDorso(titolo: string, larghezza: number, lunghezza: number) {
  let corpo = 0;
  let righe: string[] = [];
  let posto = 1;
  for (corpo of CORPI) {
    posto = Math.max(1, Math.floor((larghezza - 2) / (corpo * INTERLINEA)));
    righe = aCapo(titolo, lunghezza / corpo);
    const larga = Math.max(...righe.map((r) => ingombro(r, 'condensato')));
    if (righe.length <= posto && larga * corpo <= lunghezza) return { corpo, righe };
  }
  const visibili = righe.slice(0, posto);
  const ultima = visibili.pop() ?? '';
  const taglia = righe.length > posto;
  return { corpo, righe: [...visibili, accorcia(ultima, lunghezza / corpo, taglia)] };
}

/** Riempie una riga per volta senza spezzare le parole. `massimo` è in em. */
function aCapo(testo: string, massimo: number): string[] {
  const righe: string[] = [];
  for (const parola of testo.split(/\s+/).filter(Boolean)) {
    const lunga = `${righe.at(-1) ?? ''} ${parola}`;
    if (righe.length && ingombro(lunga, 'condensato') <= massimo) righe[righe.length - 1] = lunga;
    else righe.push(parola);
  }
  return righe;
}

function accorcia(riga: string, massimo: number, continua: boolean): string {
  if (!continua && ingombro(riga, 'condensato') <= massimo) return riga;
  let corta = riga;
  while (corta && ingombro(`${corta}…`, 'condensato') > massimo) corta = corta.slice(0, -1);
  return `${corta.replace(/[\s,;:.]+$/, '')}…`;
}

/** Larghezze misurate sui due caratteri dei titoli e arrotondate per eccesso, in em. */
const LARGHEZZE = {
  /** Barlow Condensed 600 e 700. */
  condensato: { stretti: 0.24, medi: 0.36, larghi: 0.7, maiuscole: 0.5, altri: 0.46 },
  /** Bricolage Grotesque 700, più largo nei corpi piccoli. */
  grottesco: { stretti: 0.3, medi: 0.48, larghi: 0.98, maiuscole: 0.74, altri: 0.62 },
};

/** Quanto è lungo un testo, in em. È una stima per eccesso: evita di misurare nella pagina. */
export function ingombro(testo: string, carattere: keyof typeof LARGHEZZE): number {
  const { stretti, medi, larghi, maiuscole, altri } = LARGHEZZE[carattere];
  let somma = 0;
  for (const lettera of testo.normalize('NFD').replace(/\p{M}/gu, '')) {
    if (/[\s.,;:!'’`ijlI|]/.test(lettera)) somma += stretti;
    else if (/[-()[\]"“”«»/frtz1J]/.test(lettera)) somma += medi;
    else if (/[mwMW@%&#…—]/.test(lettera)) somma += larghi;
    else if (/[\p{Lu}\d]/u.test(lettera)) somma += maiuscole;
    else somma += altri;
  }
  return somma;
}

/**
 * Corpo del titolo su un cartoncino, in centesimi della sua larghezza: si riduce finché la parola
 * più lunga sta su una riga e tutto il titolo sta sopra l'autore. `utile` è lo spazio per le righe.
 */
export function corpoCartoncino(titolo: string, massimo: number, utile: number): number {
  const parole = titolo.split(/\s+/).map((parola) => ingombro(parola, 'grottesco'));
  // Le righe non si riempiono mai del tutto: si conta un quinto di spazio perso.
  const intero = Math.sqrt((utile * 95) / (1.25 * Math.max(1, ingombro(titolo, 'grottesco'))));
  return Math.min(massimo, utile / Math.max(1, ...parole), intero);
}

/**
 * Mette i dorsi sulle mensole nell'ordine dato: quanti ne stanno su ognuna, in base alle larghezze.
 * Restituisce gli indici, mensola per mensola.
 */
export function disponi(larghezze: number[], disponibile: number, spazio: number): number[][] {
  const mensole: number[][] = [];
  let resto = 0;
  larghezze.forEach((larghezza, i) => {
    const ingombrato = larghezza + spazio;
    const ultima = mensole.at(-1);
    if (ultima && ingombrato <= resto) ultima.push(i);
    else {
      mensole.push([i]);
      resto = disponibile;
    }
    resto -= ingombrato;
  });
  return mensole;
}
