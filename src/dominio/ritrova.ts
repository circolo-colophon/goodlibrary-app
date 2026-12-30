import { type Classe, type Edizione, stessaEdizione } from './confronta';
import { cognome } from './id';
import { somiglianzaImpronte } from './impronta';
import { perConfronto } from './normalizza';
import { Parole, paroleDi, peso } from './parole';
import type { Libro } from './schemi';
import { eMio, stessaOrigine } from './stesso';
import { volumeDi } from './volume';

/**
 * Cerca un libro appena fotografato tra quelli che si possono vedere: i miei e quelli degli amici.
 * Il testo e l'immagine si confrontano ognuno per conto suo, e ne basta uno. Le soglie vengono da
 * `npm run ocr:bench -- --doppioni`: meglio un avviso in più che un doppione perso. Due libri già
 * salvati si confrontano invece con `confronta.ts`.
 */
export const SOGLIE = { testo: 0.74, immagine: 0.55 };
/** Sotto, le due copertine sono proprio diverse: forse è un'altra edizione. */
const ALTRA_GRAFICA = 0.4;
const MASSIMO = 3;

/** Ciò che si sa del libro nuovo. */
export interface Letto {
  titolo: string;
  sottotitolo?: string;
  autori: string[];
  /** Tutte le righe della copertina, non solo quelle scelte come titolo e autori. */
  righe: string[];
  /** Titolo e autori li ha scritti l'utente, o l'OCR li ha letti con buona sicurezza. */
  sicuro: boolean;
  /** Ciò che si sa dell'edizione; di solito dopo il frontespizio e il colophon. */
  edizione?: Edizione;
}

export interface Trovato {
  libro: Libro;
  /** Copie dello stesso libro presso altri amici. */
  altri: Libro[];
  mio: boolean;
  /** `altra-edizione` se editore, collana o anno letti finora sono diversi. */
  classe: Exclude<Classe, 'diverso'>;
  testo: number;
  /** `null` se di una delle due copertine non c'è l'impronta. */
  immagine: number | null;
  altraGrafica: boolean;
}

interface Scheda {
  titolo: string[];
  sottotitolo: string[];
  autori: { cognome: string[]; nome: string[] }[];
  /** Tutto ciò che di questo libro può stare in copertina. */
  tutto: Parole;
  volume: number | null;
}
const schede = new WeakMap<Libro, Scheda>();

function schedaDi(libro: Libro): Scheda {
  const pronta = schede.get(libro);
  if (pronta) return pronta;
  const { titolo, sottotitolo, autori, editore, collana, curatori, traduttori } = libro;
  const scheda: Scheda = {
    titolo: paroleDi(titolo),
    sottotitolo: paroleDi(sottotitolo),
    autori: autori.flatMap((autore) => {
      const suo = paroleDi(cognome(autore));
      if (!suo.length) return [];
      return [{ cognome: suo, nome: paroleDi(autore).filter((p) => !suo.includes(p)) }];
    }),
    tutto: new Parole(
      paroleDi(titolo, sottotitolo, ...autori, editore, collana, ...curatori, ...traduttori),
    ),
    volume: volumeDi(titolo, true) ?? volumeDi(sottotitolo ?? ''),
  };
  schede.set(libro, scheda);
  return scheda;
}

interface Pronto {
  titolo: string[];
  haAutori: boolean;
  parole: Parole;
  volume: number | null;
  soloScritto: boolean;
}

function prepara({ titolo, sottotitolo, autori, righe }: Letto): Pronto {
  const volumi = righe.map((riga) =>
    /^[IVX]{2,4}$/.test(riga.trim()) ? volumeDi(`x ${riga}`, true) : volumeDi(riga),
  );
  return {
    titolo: paroleDi(titolo),
    haAutori: autori.some((autore) => perConfronto(autore)),
    parole: new Parole(paroleDi(titolo, sottotitolo, ...autori, ...righe)),
    volume: volumeDi(titolo, true) ?? volumi.find((v) => v !== null) ?? null,
    soloScritto: !righe.length,
  };
}

/** Quanto titolo e autori concordano, da 0 a 1, e se sono proprio di un altro libro. */
function confrontaTesto(letto: Pronto, scheda: Scheda): { punti: number; altro: boolean } {
  const nullo = { punti: 0, altro: true };
  if (letto.volume && scheda.volume && letto.volume !== scheda.volume) return nullo;
  const presente = letto.parole.copre(scheda.titolo);
  const spiegato = letto.titolo.length ? scheda.tutto.copre(letto.titolo) : 0;
  let titolo = Math.min(presente, spiegato);
  // Il titolo giusto c'è, ma si è scelta un'altra riga. Se invece è dentro quello scelto, il libro
  // nuovo ha un titolo più lungo: è un altro.
  const dentro = new Parole(letto.titolo).copre(scheda.titolo);
  if (!letto.titolo.length || dentro < 0.6) titolo = Math.max(titolo, presente * 0.85);

  let autori = 0;
  for (const { cognome: suo, nome } of scheda.autori) {
    const conNome = nome.length ? letto.parole.copre(nome) : 1;
    autori = Math.max(autori, 0.8 * letto.parole.copre(suo) + 0.2 * conNome);
  }
  const altro = presente < 0.5 && autori < 0.5;
  if (autori >= 0.5) return { punti: titolo * (0.85 + 0.15 * autori), altro };
  // Senza un autore da confrontare serve un titolo quasi uguale, e che dica qualcosa.
  const dice = letto.soloScritto || scheda.titolo.reduce((t, p) => t + peso(p), 0) >= 9;
  const manca = !scheda.autori.length || !letto.haAutori;
  return { punti: manca && dice && titolo > 0.9 ? titolo * 0.8 : titolo * 0.5, altro };
}

const ricchezza = (libro: Libro) =>
  Object.values(libro).filter((v) => v !== null && v !== '' && !(Array.isArray(v) && !v.length))
    .length;

/**
 * I libri che sembrano quello nuovo, dal più probabile; al massimo tre. `libri` deve venire dal filtro
 * delle amicizie. Se ce l'ho già, le copie degli amici non si propongono.
 */
export function ritrova(
  letto: Letto,
  foto: Int8Array[] | null,
  libri: Libro[],
  io: string | null,
  improntaDi: (libro: Libro) => Int8Array | null,
): Trovato[] {
  const pronto = prepara(letto);
  const trovati: (Trovato & { punti: number })[] = [];
  for (const libro of libri) {
    const { punti: testo, altro } = confrontaTesto(pronto, schedaDi(libro));
    const sua = foto && improntaDi(libro);
    const immagine = sua ? somiglianzaImpronte(foto, sua) : null;
    // Nella stessa collana la grafica è spesso la stessa: decide ciò che c'è scritto.
    const soloCollana = altro && letto.sicuro && letto.titolo !== '' && letto.autori.length > 0;
    const perImmagine = immagine !== null && immagine >= SOGLIE.immagine && !soloCollana;
    if (testo < SOGLIE.testo && !perImmagine) continue;
    trovati.push({
      libro,
      altri: [],
      mio: eMio(libro, io),
      classe:
        letto.edizione && !stessaEdizione(letto.edizione, libro).si
          ? 'altra-edizione'
          : 'stessa-edizione',
      testo,
      immagine,
      altraGrafica: immagine !== null && immagine < ALTRA_GRAFICA,
      // A parità, prima il titolo più lungo: `Il faro` è scritto anche in `Il faro di carta`.
      punti:
        Math.max(testo, 0.4) + 0.5 * (immagine ?? 0.5) + Math.min(0.05, libro.titolo.length / 1000),
    });
  }
  trovati.sort(
    (a, b) =>
      b.punti - a.punti ||
      ricchezza(b.libro) - ricchezza(a.libro) ||
      (a.libro.id < b.libro.id ? -1 : 1),
  );
  // Le copie di uno stesso libro sono una proposta sola: la mia, se c'è.
  const proposte: typeof trovati = [];
  for (const trovato of trovati) {
    const i = proposte.findIndex((p) => stessaOrigine(p.libro, trovato.libro));
    const primo = proposte[i];
    if (!primo) proposte.push(trovato);
    else if (trovato.mio && !primo.mio) proposte[i] = { ...trovato, punti: primo.punti };
    else if (!trovato.mio && !primo.mio) primo.altri.push(trovato.libro);
  }
  const mio = proposte.find((p) => p.mio);
  const scelte = mio ? proposte.filter((p) => p.mio || p.punti > mio.punti + 0.1) : proposte;
  return scelte
    .sort((a, b) => Number(b.mio) - Number(a.mio) || b.punti - a.punti)
    .slice(0, MASSIMO)
    .map(({ punti: _, ...trovato }) => trovato);
}
