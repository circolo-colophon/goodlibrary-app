/**
 * Il mosaico di «Il tuo anno in libri»: una copertina grande e le altre intorno, tutte intere.
 *
 * Le piccole stanno in file alte uguali, o quasi, che riempiono esattamente la larghezza. Accanto
 * alla grande ce ne sono alcune più corte, alte in tutto quanto lei. Le misure non si cercano per
 * tentativi: con le proporzioni delle copertine ogni fila ha un'altezza sola che la fa combaciare.
 * Per tentativi si sceglie invece come dividere i libri tra le file, e vince la divisione con le
 * file più simili e meno spazio vuoto.
 */

/** Le misure vere dell'immagine, in pixel. */
export interface DaDisporre {
  id: string;
  larghezza: number;
  altezza: number;
}

export interface Tessera {
  id: string;
  x: number;
  y: number;
  larghezza: number;
  altezza: number;
}

export interface Mosaico {
  tessere: Tessera[];
  larghezza: number;
  altezza: number;
  /** Tra una copertina e l'altra, sempre uguale. */
  spazio: number;
}

export interface Area {
  larghezza: number;
  altezza: number;
}

/**
 * I due formati dei social, in pixel. Nella Storia le fasce in alto e in basso restano vuote: lì
 * l'app che la mostra mette il nome di chi l'ha pubblicata, i pulsanti e la casella per rispondere.
 */
export const FORMATI = {
  post: { larghezza: 1080, altezza: 1350, sopra: 64, sotto: 64, lato: 64 },
  storia: { larghezza: 1080, altezza: 1920, sopra: 260, sotto: 340, lato: 64 },
} as const;
export type Formato = keyof typeof FORMATI;

/**
 * Una copertina non si ingrandisce mai. Queste altezze servono a quelle molto piccole, che altrimenti
 * rimpicciolirebbero tutto il mosaico: hanno un posto più grande di loro, e chi disegna le mette
 * lì al centro, intere e senza ingrandirle.
 */
const POSTO = { grande: 480, piccola: 240 };

/** Quanto è alta la grande rispetto alle file: sotto non spicca, sopra schiaccia le altre. */
const SPICCA = { minimo: 1.6, giusto: 2, traTante: 2.8, massimo: 4.2 };
/** Da qui in su la grande deve spiccare di più. */
const TANTE = 40;

export const spazioTra = (quanti: number): number => Math.round(Math.max(9, 24 - quanti / 5));

interface Forma {
  id: string;
  /** Larghezza diviso altezza. */
  rapporto: number;
  /** L'altezza oltre la quale si ingrandirebbe. */
  massima: number;
}

/** Le file a destra della grande. */
interface Accanto {
  file: Forma[][];
  /** Altezza totale = larghezza * pendenza - scarto. */
  pendenza: number;
  scarto: number;
}

interface Divisione {
  accanto: Accanto;
  sotto: Forma[][];
  /** Se l'ultima fila non è piena: resta alta come le altre e sta al centro. */
  corta: boolean;
}

/** Quanto sono alte la grande e le file. */
interface Misure {
  grande: number;
  accanto: number[];
  sotto: number[];
  totale: number;
}

const somma = (numeri: number[]) => numeri.reduce((a, b) => a + b, 0);
const media = (numeri: number[]) => somma(numeri) / numeri.length;
const lunghezza = (fila: Forma[]) => somma(fila.map(({ rapporto }) => rapporto));

/** La prima è la grande. Le altre restano nell'ordine dato, da sinistra a destra e dall'alto. */
export function disponiMosaico(copertine: DaDisporre[], area: Area): Mosaico {
  const spazio = spazioTra(copertine.length);
  const [grande, ...altre] = copertine.map(({ id, larghezza, altezza }, i) => ({
    id,
    rapporto: larghezza / altezza,
    massima: Math.max(altezza, Math.min(2.5 * altezza, i ? POSTO.piccola : POSTO.grande)),
  }));
  if (!grande) return { tessere: [], larghezza: 0, altezza: 0, spazio };
  if (altre.length < 2) return inPiedi(grande, altre[0], area, spazio);

  let migliore: { voto: number; divisione: Divisione; larghezza: number } | null = null;
  for (const divisione of divisioni(grande, altre, spazio)) {
    const larghezza = massimaLarghezza(grande, divisione, area, spazio);
    if (!larghezza) continue;
    const voto = giudica(grande, divisione, larghezza, area, spazio);
    if (!migliore || voto > migliore.voto) migliore = { voto, divisione, larghezza };
  }
  if (!migliore) return { tessere: [], larghezza: 0, altezza: 0, spazio };
  return componi(grande, migliore.divisione, migliore.larghezza, spazio);
}

/** Una sola, o due una accanto all'altra con la base alla stessa altezza, come su una mensola. */
function inPiedi(grande: Forma, piccola: Forma | undefined, area: Area, spazio: number): Mosaico {
  const parte = 0.68;
  const larga = grande.rapporto + (piccola ? piccola.rapporto * parte : 0);
  const libera = area.larghezza - (piccola ? spazio : 0);
  const altezza = Math.min(
    grande.massima,
    area.altezza,
    libera / larga,
    piccola ? piccola.massima / parte : Number.POSITIVE_INFINITY,
  );
  const prima = {
    id: grande.id,
    x: 0,
    y: 0,
    larghezza: altezza * grande.rapporto,
    altezza,
  };
  if (!piccola) return { tessere: [prima], larghezza: prima.larghezza, altezza, spazio };
  const alta = altezza * parte;
  const seconda = {
    id: piccola.id,
    x: prima.larghezza + spazio,
    y: altezza - alta,
    larghezza: alta * piccola.rapporto,
    altezza: alta,
  };
  return {
    tessere: [prima, seconda],
    larghezza: seconda.x + seconda.larghezza,
    altezza,
    spazio,
  };
}

/** Divide in file lunghe quasi uguali, senza cambiare l'ordine. */
export function inFile<V extends { rapporto: number }>(voci: V[], quante: number): V[][] {
  const totale = somma(voci.map(({ rapporto }) => rapporto));
  const file: V[][] = [];
  let [inizio, fatta] = [0, 0];
  for (let n = 1; n <= quante; n++) {
    const meta = (totale * n) / quante;
    // Ogni fila dopo questa deve avere almeno un libro.
    const ultimo = voci.length - (quante - n);
    let fine = inizio;
    while (fine < ultimo) {
      const rapporto = voci[fine]?.rapporto ?? 0;
      if (fine > inizio && n < quante && fatta + rapporto / 2 > meta) break;
      fatta += rapporto;
      fine++;
    }
    file.push(voci.slice(inizio, fine));
    inizio = fine;
  }
  return file;
}

function mettiAccanto(voci: Forma[], quante: number, spazio: number): Accanto {
  const file = inFile(voci, quante);
  const inversi = file.map((fila) => 1 / lunghezza(fila));
  return {
    file,
    pendenza: somma(inversi),
    scarto:
      somma(file.map((fila, i) => (fila.length - 1) * spazio * (inversi[i] ?? 0))) -
      (quante - 1) * spazio,
  };
}

/** Quante file accanto alla grande, e quindi quanto è alta rispetto alle altre. */
const ACCANTO = [2, 3, 4, 5, 6];
/** Sotto questo numero di libri si provano tutte le divisioni; sopra, solo quelle vicine alla giusta. */
const POCHI = 14;

/** I modi sensati di dividere i libri tra le file accanto alla grande e quelle intere. */
function* divisioni(grande: Forma, altre: Forma[], spazio: number): Generator<Divisione> {
  const n = altre.length;
  const tipico = grande.rapporto / (lunghezza(altre) / n);
  const massime = Math.ceil(Math.sqrt(2.5 * n)) + 2;
  for (const k of ACCANTO) {
    for (let intere = 0; intere <= massime; intere++) {
      // La grande toglie a ogni fila accanto il posto di `k * tipico` libri.
      const giusto = (k * (n / intere - k * tipico)) / (1 + k / intere);
      const [da, a] =
        intere === 0
          ? [n, n]
          : n <= POCHI
            ? [k, n - intere]
            : [Math.max(k, Math.round(giusto) - 3), Math.min(n - intere, Math.round(giusto) + 3)];
      for (let m = da; m <= a; m++) {
        if (m < k) continue;
        const accanto = mettiAccanto(altre.slice(0, m), k, spazio);
        for (const { file, corta } of fileIntere(altre.slice(m), intere)) {
          yield { accanto, sotto: file, corta };
        }
      }
    }
  }
}

function* fileIntere(
  voci: Forma[],
  quante: number,
): Generator<{ file: Forma[][]; corta: boolean }> {
  yield { file: inFile(voci, quante), corta: false };
  if (!quante) return;
  const perFila = Math.floor(voci.length / quante);
  // Con molti libri per fila uno in più o in meno non si nota: sono piene tutte.
  if (perFila > 8) return;
  for (let ultima = 1; ultima <= perFila; ultima++) {
    const piene = voci.slice(0, voci.length - ultima);
    if (quante === 1 ? piene.length : piene.length < quante - 1) continue;
    const prime = quante > 1 ? inFile(piene, quante - 1) : [];
    yield { file: [...prime, voci.slice(-ultima)], corta: true };
  }
}

function misura(
  grande: Forma,
  { accanto, sotto, corta }: Divisione,
  larghezza: number,
  spazio: number,
): Misure {
  const { file, pendenza, scarto } = accanto;
  // Le file accanto e la grande devono essere alte uguali e riempire insieme la larghezza.
  const alta = (larghezza - spazio - scarto / pendenza) / (grande.rapporto + 1 / pendenza);
  const piena = (fila: Forma[], larga: number) =>
    (larga - (fila.length - 1) * spazio) / lunghezza(fila);
  const misure = {
    accanto: file.map((fila) => piena(fila, (alta + scarto) / pendenza)),
    sotto: sotto.map((fila) => piena(fila, larghezza)),
  };
  if (corta) {
    const ultima = misure.sotto.pop() ?? 0;
    const come = media(misure.sotto.length ? misure.sotto : misure.accanto);
    misure.sotto.push(Math.min(ultima, come));
  }
  const totale = alta + somma(misure.sotto) + misure.sotto.length * spazio;
  return { grande: alta, ...misure, totale };
}

/** La più grande in cui il mosaico sta nell'area senza ingrandire nessuna copertina. */
function massimaLarghezza(grande: Forma, d: Divisione, area: Area, spazio: number): number {
  const entra = (larghezza: number) => {
    const m = misura(grande, d, larghezza, spazio);
    const altezze = [...m.accanto, ...m.sotto];
    const file = [...d.accanto.file, ...d.sotto];
    return (
      m.totale <= area.altezza &&
      m.grande <= grande.massima &&
      file.every((fila, i) => fila.every(({ massima }) => (altezze[i] ?? 0) <= massima))
    );
  };
  if (entra(area.larghezza)) return area.larghezza;
  let [basso, alto] = [0, area.larghezza];
  for (let i = 0; i < 16; i++) {
    const meta = (basso + alto) / 2;
    if (entra(meta)) basso = meta;
    else alto = meta;
  }
  const { grande: alta, accanto, sotto } = misura(grande, d, basso, spazio);
  // Con troppi libri per file così strette non resterebbe che lo spazio tra l'uno e l'altro.
  return [alta, ...accanto, ...sotto].every((h) => h > 8) ? basso : 0;
}

function giudica(
  grande: Forma,
  d: Divisione,
  larghezza: number,
  area: Area,
  spazio: number,
): number {
  const m = misura(grande, d, larghezza, spazio);
  const altezze = [...m.accanto, ...m.sotto];
  const file = [...d.accanto.file, ...d.sotto];
  const coperto =
    m.grande ** 2 * grande.rapporto +
    somma(file.map((fila, i) => (altezze[i] ?? 0) ** 2 * lunghezza(fila)));
  const tipica = media(altezze);
  const spicca = m.grande / Math.max(...altezze);
  const diverse = Math.log(Math.max(...altezze) / Math.min(...altezze));
  const giusto = file.flat().length >= TANTE ? SPICCA.traTante : SPICCA.giusto;
  const fuori =
    Math.max(0, giusto - spicca) * (giusto > SPICCA.giusto ? 0.4 : 1.2) +
    Math.max(0, m.grande / tipica - SPICCA.massimo) * 0.4 +
    (spicca < SPICCA.minimo ? 5 : 0);
  // Un'ultima fila corta va bene, ma una quasi vuota sembra un avanzo.
  const ultima = d.sotto.at(-1) ?? [];
  const usata = lunghezza(ultima) * (m.sotto.at(-1) ?? 0) + (ultima.length - 1) * spazio;
  const vuota = d.corta ? 1 - usata / larghezza + (ultima.length === 1 ? 0.5 : 0) : 0;
  return coperto / (area.larghezza * area.altezza) - diverse * 0.9 - fuori - vuota * 0.4;
}

function componi(grande: Forma, d: Divisione, larghezza: number, spazio: number): Mosaico {
  const m = misura(grande, d, larghezza, spazio);
  const tessere: Tessera[] = [];
  const metti = (file: Forma[][], altezze: number[], x: number, y: number, larga: number) => {
    let alto = y;
    file.forEach((fila, i) => {
      const altezza = altezze[i] ?? 0;
      const usata = lunghezza(fila) * altezza + (fila.length - 1) * spazio;
      let sinistra = x + (larga - usata) / 2;
      for (const { id, rapporto } of fila) {
        tessere.push({ id, x: sinistra, y: alto, larghezza: altezza * rapporto, altezza });
        sinistra += altezza * rapporto + spazio;
      }
      alto += altezza + spazio;
    });
  };
  const larga = m.grande * grande.rapporto;
  tessere.push({ id: grande.id, x: 0, y: 0, larghezza: larga, altezza: m.grande });
  metti(d.accanto.file, m.accanto, larga + spazio, 0, larghezza - larga - spazio);
  metti(d.sotto, m.sotto, 0, m.grande + spazio, larghezza);
  return { tessere, larghezza, altezza: m.totale, spazio };
}
