import { inJpeg } from '../../archivio/miniatura';
import { cartoncinoDi, corpoCartoncino } from '../../dominio/forme';
import { senzaMetadati } from '../../dominio/jpeg';
import {
  disponiMosaico,
  FORMATI,
  type Formato,
  type Mosaico,
  type Tessera,
} from '../../dominio/mosaico';
import type { Libro } from '../../dominio/schemi';
import { apriFoto, libera } from '../../ocr/prepara';
import { quantiLibri } from '../libreria/testi';
import { CINQUE } from '../Voto';

// Disegna «Il mio 2026 in libri» su un canvas: colori e caratteri sono quelli dell'aspetto attivo,
// letti dalle variabili CSS. Non ci entrano mai nomi di persone, recensioni o dati degli amici.

export interface Copertina {
  libro: Libro;
  /** `null` per il cartoncino colorato. */
  foto: Blob | null;
  /** Le misure vere dell'immagine. */
  larghezza: number;
  altezza: number;
  /** Il colore da mettere intorno a un'immagine troppo piccola per il suo posto. */
  fondo: string | null;
}

export interface Testi {
  anno: number;
  /** `null` se non si vogliono, o se di qualche libro non si sanno. */
  pagine: number | null;
  /** Il voto del preferito, se lo si vuole mostrare. */
  voto: number | null;
}

/** Un cartoncino è un disegno: nitido a ogni misura, ma non più grande di una foto. */
export const MISURE_CARTONCINO = { larghezza: 400, altezza: 600 };

const intero = new Intl.NumberFormat('it', { useGrouping: 'always' });
const SPAZIO_TESTO = 40;

interface Stile {
  fondo: string;
  testo: string;
  tenue: string;
  bordo: string;
  evidenza: string;
  suEvidenza: string;
  /** Il carattere dei cartoncini, e quello di «Il mio 2026 in libri». */
  titoli: string;
  titoloPagina: string;
  testi: string;
  pesoTitolo: string;
  /** Spaziatura tra le lettere dei titoli, in em. */
  stretta: number;
  /** Il colore della cornice déco, solo in Scaffale. */
  cornice: string | null;
}

function leggiStile(): Stile {
  const stile = getComputedStyle(document.documentElement);
  const v = (nome: string) => stile.getPropertyValue(nome).trim();
  const oro = v('--oro');
  return {
    fondo: v('--fondo'),
    testo: v('--testo'),
    tenue: v('--testo-tenue'),
    bordo: v('--copertina') || v('--superficie'),
    // Nell'immagine nulla si tocca: in Scaffale anche l'etichetta è dell'oro delle decorazioni.
    evidenza: oro || v('--evidenza'),
    suEvidenza: v('--su-evidenza'),
    titoli: v('--carattere-titoli'),
    titoloPagina: v('--carattere-pagine') || v('--carattere-titoli'),
    testi: v('--carattere-testo'),
    pesoTitolo: oro ? '600' : v('--peso-titolo'),
    // Così grandi, strette come nelle pagine, le lettere si toccherebbero.
    stretta: (Number.parseFloat(v('--stretta')) || 0) * 0.4,
    cornice: oro || null,
  };
}

/** I colori di un cartoncino, dalle stesse regole CSS che lo colorano in Libreria. */
function tinteCartoncino(id: string): { fondo: string; inchiostro: string } {
  const campione = document.createElement('div');
  campione.dataset.cartoncino = String(cartoncinoDi(id));
  campione.hidden = true;
  document.body.append(campione);
  const stile = getComputedStyle(campione);
  const tinte = {
    fondo: stile.getPropertyValue('--copertina').trim(),
    inchiostro: stile.getPropertyValue('--inchiostro').trim(),
  };
  campione.remove();
  return tinte;
}

type Tela = CanvasRenderingContext2D;

/** Scrive e restituisce la larghezza. Non tutti i telefoni sanno stringere le lettere da soli. */
function scrivi(tela: Tela, testo: string, x: number, y: number, stretta = 0): number {
  if (!stretta) {
    tela.fillText(testo, x, y);
    return tela.measureText(testo).width;
  }
  const lettere = [...testo];
  lettere.forEach((lettera, i) => {
    // Dalla larghezza di ciò che precede, così restano gli avvicinamenti tra una lettera e l'altra.
    const prima = lettere.slice(0, i + 1).join('');
    const da = tela.measureText(prima).width - tela.measureText(lettera).width;
    tela.fillText(lettera, x + da + i * stretta, y);
  });
  return larga(tela, testo, stretta);
}

const larga = (tela: Tela, testo: string, stretta = 0) =>
  tela.measureText(testo).width + Math.max(0, [...testo].length - 1) * stretta;

/** La forma di un libro: quasi vivo dal lato della costa, arrotondato dall'altro. */
function sagoma(tela: Tela, { x, y, larghezza, altezza }: Omit<Tessera, 'id'>): void {
  const r = Math.min(14, larghezza * 0.05);
  const costa = r * 0.375;
  tela.beginPath();
  tela.moveTo(x + costa, y);
  tela.arcTo(x + larghezza, y, x + larghezza, y + altezza, r);
  tela.arcTo(x + larghezza, y + altezza, x, y + altezza, r);
  tela.arcTo(x, y + altezza, x, y, costa);
  tela.arcTo(x, y, x + larghezza, y, costa);
  tela.closePath();
}

/** Dal bordo dell'immagine alla cornice, e quanto posto prende tra i libri e le fasce della Storia. */
const CORNICE = { bordo: 20, posto: 44, gradino: 22 };

/** La cornice a gradini delle copertine, con un sole che sorge in basso, al centro. */
function incornicia(
  tela: Tela,
  oro: string,
  area: { y: number; larghezza: number; altezza: number },
) {
  const { bordo, gradino: g } = CORNICE;
  const [x, y] = [bordo, area.y];
  const [destra, fondo] = [area.larghezza - bordo, area.y + area.altezza];
  const centro = area.larghezza / 2;
  const sole = 40;
  tela.save();
  tela.strokeStyle = oro;
  tela.lineWidth = 4;
  tela.beginPath();
  // Un angolo per volta, in senso orario, partendo dal sole.
  const punti: [number, number][] = [
    [centro - sole, fondo],
    [x + 2 * g, fondo],
    [x + 2 * g, fondo - g],
    [x + g, fondo - g],
    [x + g, fondo - 2 * g],
    [x, fondo - 2 * g],
    [x, y + 2 * g],
    [x + g, y + 2 * g],
    [x + g, y + g],
    [x + 2 * g, y + g],
    [x + 2 * g, y],
    [destra - 2 * g, y],
    [destra - 2 * g, y + g],
    [destra - g, y + g],
    [destra - g, y + 2 * g],
    [destra, y + 2 * g],
    [destra, fondo - 2 * g],
    [destra - g, fondo - 2 * g],
    [destra - g, fondo - g],
    [destra - 2 * g, fondo - g],
    [destra - 2 * g, fondo],
    [centro + sole, fondo],
  ];
  for (const [px, py] of punti) tela.lineTo(px, py);
  tela.stroke();

  tela.lineWidth = 2;
  tela.beginPath();
  const dentro = 12;
  tela.moveTo(x + 2 * g + 8, y + dentro);
  tela.lineTo(destra - 2 * g - 8, y + dentro);
  for (const lato of [x + dentro, destra - dentro]) {
    tela.moveTo(lato, y + 2 * g + 8);
    tela.lineTo(lato, fondo - 2 * g - 8);
  }
  for (const [da, a] of [
    [x + 2 * g + 8, centro - sole - 8],
    [centro + sole + 8, destra - 2 * g - 8],
  ] as const) {
    tela.moveTo(da, fondo - dentro);
    tela.lineTo(a, fondo - dentro);
  }
  tela.stroke();

  tela.lineWidth = 3;
  tela.beginPath();
  tela.arc(centro, fondo, 12, Math.PI, 0);
  for (let i = 0; i <= 8; i++) {
    const [dx, dy] = [Math.cos((Math.PI * i) / 8), Math.sin((Math.PI * i) / 8)];
    tela.moveTo(centro + 18 * dx, fondo - 18 * dy);
    tela.lineTo(centro + (sole - 2) * dx, fondo - (sole - 2) * dy);
  }
  tela.stroke();
  tela.restore();
}

interface Titolo {
  /** Su due righe, molto grande, quando i libri lasciano posto. */
  grande: boolean;
  corpo: number;
  altezza: number;
}

const INTERLINEA_TITOLO = 1.12;

/** «Il mio 2026 in libri», con l'anno dentro un'etichetta gialla. */
function scriviTitolo(
  tela: Tela,
  stile: Stile,
  anno: number,
  { grande, corpo }: Titolo,
  y: number,
  /** Restituisce dove comincia una riga larga così; senza, si misura soltanto. */
  comincia?: (larghezza: number) => number,
): number {
  tela.font = `${stile.pesoTitolo} ${corpo}px ${stile.titoloPagina}`;
  tela.textBaseline = 'alphabetic';
  const stretta = stile.stretta * corpo;
  const parola = corpo * 0.24;
  const margine = corpo * 0.13;
  const base = y + corpo * 0.86;
  const largaAnno = larga(tela, String(anno), stretta) + 2 * margine;
  const [prima, dopo] = [larga(tela, 'Il mio', stretta), larga(tela, 'in libri', stretta)];
  const conAnno = prima + parola + largaAnno;
  const intera = grande ? Math.max(conAnno, dopo) : conAnno + parola + dopo;
  if (!comincia) return intera;

  const x = comincia(grande ? conAnno : intera);
  tela.fillStyle = stile.testo;
  scrivi(tela, 'Il mio', x, base, stretta);
  if (grande) scrivi(tela, 'in libri', comincia(dopo), base + corpo * INTERLINEA_TITOLO, stretta);
  else scrivi(tela, 'in libri', x + conAnno + parola, base, stretta);
  const etichetta = { x: x + prima + parola, y: base - corpo * 0.8, larghezza: largaAnno };
  tela.fillStyle = stile.evidenza;
  sagoma(tela, { ...etichetta, altezza: corpo * 0.94 });
  tela.fill();
  tela.fillStyle = stile.suEvidenza;
  scrivi(tela, String(anno), etichetta.x + margine, base, stretta);
  return intera;
}

/** Il corpo che riempie la larghezza, senza superare `massimo`. */
function titolo(tela: Tela, stile: Stile, anno: number, grande: boolean, larghezza: number) {
  const prova = { grande, corpo: 100, altezza: 0 };
  const occupata = scriviTitolo(tela, stile, anno, prova, 0);
  const corpo = Math.floor(Math.min(grande ? 190 : 108, (larghezza / occupata) * 100));
  return { grande, corpo, altezza: corpo * (grande ? 1 + INTERLINEA_TITOLO : 1) };
}

const ALTA_RIGA = 46;
const TRA_RIGHE = 16;

/**
 * Quanti libri e, se richiesti, le pagine e il voto del preferito: su una riga, da un margine
 * all'altro, oppure al centro su due. Restituisce l'altezza occupata.
 */
function scriviNumeri(
  tela: Tela,
  stile: Stile,
  quanti: number,
  { pagine, voto }: Testi,
  y: number,
  { x, larghezza, centro }: { x: number; larghezza: number; centro: boolean },
): number {
  tela.textBaseline = 'alphabetic';
  const conPagine =
    pagine === null ? '' : pagine === 1 ? ', 1 pagina' : `, ${intero.format(pagine)} pagine`;
  const testo = quantiLibri(quanti) + conPagine;
  tela.font = `600 46px ${stile.testi}`;
  tela.fillStyle = stile.testo;
  const base = y + 38;
  tela.fillText(testo, centro ? x + (larghezza - larga(tela, testo)) / 2 : x, base);
  if (voto === null) return ALTA_RIGA;

  const sotto = centro ? base + ALTA_RIGA + TRA_RIGHE : base;
  const [nome, vuoto, stelle] = ['Il preferito', 16, 215];
  tela.font = `400 38px ${stile.testi}`;
  const intera = larga(tela, nome) + vuoto + stelle;
  const inizio = x + (larghezza - intera) / (centro ? 2 : 1);
  tela.fillStyle = stile.tenue;
  tela.fillText(nome, inizio, sotto);
  const cinque = new Path2D(CINQUE);
  tela.save();
  tela.translate(inizio + intera - stelle, sotto - stelle / 5 + 7);
  tela.scale(stelle / 120, stelle / 120);
  tela.lineWidth = 1.5;
  tela.lineJoin = 'round';
  tela.strokeStyle = stile.testo;
  tela.fillStyle = stile.testo;
  tela.stroke(cinque);
  tela.beginPath();
  tela.rect(0, 0, (voto / 5) * 120, 24);
  tela.clip();
  tela.fill(cinque);
  tela.restore();
  return centro ? 2 * ALTA_RIGA + TRA_RIGHE : ALTA_RIGA;
}

/** Va a capo tra una parola e l'altra. */
function aCapo(tela: Tela, testo: string, larghezza: number, stretta: number): string[] {
  const righe: string[] = [];
  for (const parola of testo.split(/\s+/).filter(Boolean)) {
    const lunga = righe.length ? `${righe.at(-1)} ${parola}` : parola;
    if (righe.length && larga(tela, lunga, stretta) <= larghezza) righe[righe.length - 1] = lunga;
    else righe.push(parola);
  }
  return righe;
}

/** Come in Libreria: titolo in alto a sinistra, autore in basso se c'è posto per leggerlo. */
function cartoncino(tela: Tela, stile: Stile, libro: Libro, t: Tessera): void {
  const { fondo, inchiostro } = tinteCartoncino(libro.id);
  tela.fillStyle = fondo;
  tela.fillRect(t.x, t.y, t.larghezza, t.altezza);
  const margine = t.larghezza * 0.085;
  const conAutore = t.larghezza >= 150 && libro.autori.length > 0;
  // In piccolo il titolo prende più posto: accanto, qui, non c'è scritto nulla.
  const corpo = (corpoCartoncino(libro.titolo, conAutore ? 14.5 : 18, 82) / 100) * t.larghezza;
  const stretta = (stile.stretta / 2) * corpo;
  tela.fillStyle = inchiostro;
  tela.textBaseline = 'alphabetic';
  tela.font = `700 ${corpo}px ${stile.titoli}`;
  aCapo(tela, libro.titolo, t.larghezza - 2 * margine, stretta).forEach((riga, i) => {
    scrivi(tela, riga, t.x + margine, t.y + margine + corpo * (0.82 + 1.04 * i), stretta);
  });
  if (!conAutore) return;
  const piccolo = Math.max(17, t.larghezza * 0.075);
  tela.font = `400 ${piccolo}px ${stile.testi}`;
  const righe = aCapo(tela, libro.autori.join(', '), t.larghezza - 2 * margine, 0);
  const visibili = righe.slice(0, 2);
  if (righe.length > 2) visibili[1] += '…';
  visibili.forEach((riga, i) => {
    const sotto = (visibili.length - 1 - i) * piccolo * 1.2;
    tela.fillText(riga, t.x + margine, t.y + t.altezza - margine - sotto);
  });
}

/** A metà per volta: in un colpo solo Safari salterebbe dei pixel. */
function riduci(foto: HTMLImageElement, larghezza: number): HTMLCanvasElement | HTMLImageElement {
  let attuale: HTMLCanvasElement | HTMLImageElement = foto;
  let [w, h] = [foto.naturalWidth, foto.naturalHeight];
  while (w > larghezza * 2) {
    [w, h] = [Math.round(w / 2), Math.round(h / 2)];
    const piccola = document.createElement('canvas');
    [piccola.width, piccola.height] = [w, h];
    const disegno = piccola.getContext('2d');
    if (!disegno) return foto;
    disegno.imageSmoothingQuality = 'high';
    disegno.drawImage(attuale, 0, 0, w, h);
    if (attuale instanceof HTMLCanvasElement) libera(attuale);
    attuale = piccola;
  }
  return attuale;
}

async function copertina(tela: Tela, stile: Stile, c: Copertina, t: Tessera): Promise<void> {
  // Si apre prima di toccare la tela: durante l'attesa non resta nessun ritaglio attivo.
  const foto = c.foto && (await apriFoto(c.foto).catch(() => null));
  tela.save();
  sagoma(tela, t);
  tela.clip();
  if (!foto) cartoncino(tela, stile, c.libro, t);
  else {
    const scala = Math.min(1, foto.naturalWidth / t.larghezza, foto.naturalHeight / t.altezza);
    const [w, h] = [t.larghezza * scala, t.altezza * scala];
    if (scala < 1) {
      tela.fillStyle = c.fondo ?? stile.bordo;
      tela.fillRect(t.x, t.y, t.larghezza, t.altezza);
    }
    const ridotta = riduci(foto, w);
    tela.imageSmoothingQuality = 'high';
    tela.drawImage(ridotta, t.x + (t.larghezza - w) / 2, t.y + (t.altezza - h) / 2, w, h);
    if (ridotta instanceof HTMLCanvasElement) libera(ridotta);
    foto.src = '';
  }
  tela.restore();
}

/** I caratteri si scaricano solo quando servono: senza aspettarli si scriverebbe con un altro. */
async function preparaCaratteri(stile: Stile, copertine: Copertina[]): Promise<void> {
  const testo = `Il mio in libri 0123456789 ${copertine
    .map(({ libro }) => libro.titolo + libro.autori.join(''))
    .join('')}`;
  const servono = [
    `${stile.pesoTitolo} 100px ${stile.titoloPagina}`,
    `700 40px ${stile.titoli}`,
    `600 40px ${stile.testi}`,
    `400 40px ${stile.testi}`,
  ];
  await Promise.all(servono.map((uno) => document.fonts.load(uno, testo).catch(() => [])));
}

interface Prova {
  t: Titolo;
  /** Quanto sotto l'inizio del titolo stanno i numeri. */
  numeri: number;
  m: Mosaico;
  /** Tutto il testo, con lo spazio prima dei libri. */
  alta: number;
  centro: boolean;
  rientro: number;
}
const RIENTRO_MASSIMO = 60;

export interface Immagine {
  jpeg: Blob;
  /** Dov'è ogni copertina, per sapere quale si tocca. */
  tessere: Tessera[];
}

/** La prima copertina è la grande. `null` se intanto si è chiesto altro. */
export async function disegnaAnno(
  copertine: Copertina[],
  testi: Testi,
  formato: Formato,
  segnale: AbortSignal,
): Promise<Immagine | null> {
  const stile = leggiStile();
  await preparaCaratteri(stile, copertine);
  const { larghezza, altezza, lato, ...fasce } = FORMATI[formato];
  // Nel Post la cornice sta nei margini; nella Storia non deve entrare nelle fasce vuote.
  const posto = stile.cornice && formato === 'storia' ? CORNICE.posto : 0;
  const [sopra, sotto] = [fasce.sopra + posto, fasce.sotto + posto];
  const elemento = document.createElement('canvas');
  [elemento.width, elemento.height] = [larghezza, altezza];
  const tela = elemento.getContext('2d');
  if (!tela) throw new Error('Il browser non permette di creare l’immagine.');
  try {
    tela.fillStyle = stile.fondo;
    tela.fillRect(0, 0, larghezza, altezza);
    if (stile.cornice) {
      const y = sopra - CORNICE.posto;
      incornicia(tela, stile.cornice, {
        y,
        larghezza,
        altezza: altezza - sotto + CORNICE.posto - y,
      });
    }

    const utile = larghezza - 2 * lato;
    const daDisporre = copertine.map((c) => ({ ...c, id: c.libro.id }));
    const prova = (grande: boolean, centro: boolean): Prova => {
      const t = titolo(tela, stile, testi.anno, grande, utile);
      const numeri = t.altezza + (grande ? 34 : 14);
      const righe = centro && testi.voto !== null ? 2 * ALTA_RIGA + TRA_RIGHE : ALTA_RIGA;
      const alta = numeri + righe + SPAZIO_TESTO;
      const area = { larghezza: utile, altezza: altezza - sopra - sotto - alta };
      const m = disponiMosaico(daDisporre, area);
      // Il testo comincia dove cominciano i libri; se sono molto più stretti sta al centro con loro.
      const rientro = (utile - m.larghezza) / 2;
      if (!centro && rientro > RIENTRO_MASSIMO) return prova(grande, true);
      return { t, numeri, m, alta, centro, rientro };
    };
    const coperto = ({ m }: Prova) =>
      m.tessere.reduce((somma, una) => somma + una.larghezza * una.altezza, 0);
    const [piccolo, grande] = [prova(false, false), prova(true, true)];
    // Il titolo grande solo se non toglie posto alle copertine: cioè quando sono poche.
    const scelta = coperto(grande) >= coperto(piccolo) * 0.97 ? grande : piccolo;
    const { t, numeri, m, alta, centro, rientro } = scelta;
    const y = sopra + (altezza - sopra - sotto - alta - m.altezza) / 2;
    const riga = centro
      ? { x: lato, larghezza: utile, centro }
      : { x: lato + rientro, larghezza: m.larghezza, centro };
    scriviTitolo(tela, stile, testi.anno, t, y, (larga) =>
      centro ? lato + (utile - larga) / 2 : riga.x,
    );
    scriviNumeri(tela, stile, copertine.length, testi, y + numeri, riga);
    const tessere = m.tessere.map((una) => ({
      ...una,
      x: una.x + lato + (utile - m.larghezza) / 2,
      y: una.y + y + alta,
    }));
    const perId = new Map(copertine.map((c) => [c.libro.id, c]));
    // Una per volta: aperte tutte insieme riempirebbero la memoria del telefono.
    for (const tessera of tessere) {
      const sua = perId.get(tessera.id);
      if (sua) await copertina(tela, stile, sua, tessera);
      if (segnale.aborted) return null;
    }
    const jpeg = await inJpeg(elemento, 0.92);
    if (segnale.aborted) return null;
    const byte = senzaMetadati(new Uint8Array(await jpeg.arrayBuffer()));
    return { jpeg: new Blob([byte], { type: 'image/jpeg' }), tessere };
  } finally {
    libera(elemento);
  }
}
