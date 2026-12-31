import type { RigaIngresso } from './tipi';

// Dalle righe lette in una pagina al testo di una citazione. Le soglie sono misurate su pagine vere,
// di sette libri, lette dritte, curve, buie e sfocate. Nessuna parola si corregge: al massimo si dice
// quali conviene guardare.

/** Una riga del motore: qui posizione e sicurezza servono sempre. */
type RigaLetta = Required<RigaIngresso>;

export interface RigaPagina {
  testo: string;
  confidenza: number;
  /** Da 0 a 1, relativi alla pagina. */
  box: RigaLetta['box'];
  /** Comincia un capoverso. */
  capo: boolean;
  /** Potrebbe contenere parole della pagina accanto, o averne perse. */
  sospetta: boolean;
}

/** Dove la foto è stata tagliata per lasciare fuori la pagina accanto. */
export interface Contorno {
  /** A un'altezza da 0 a 1, dove stanno i due lati nella larghezza del ritaglio. */
  lati(y: number): [number, number];
  /** Le altezze in cui il taglio passa sopra del testo. */
  dubbie: number[];
  /** Non si sa nemmeno se di pagine ce ne sono due. */
  incerti: boolean;
}

export interface PaginaLetta {
  /** Dall'alto in basso, senza testatina e numero di pagina. */
  righe: RigaPagina[];
  /** Il numero stampato, se si è letto. */
  pagina: number | null;
}

/** Sotto questa sicurezza una riga su due ha un errore; sopra, una su quaranta. */
const POCO_SICURA = 0.97;
/** Una riga letta così male non è testo storto: è un pezzo di riga, o un'altra cosa. */
const ILLEGGIBILE = 0.9;
/** Quanto testo illeggibile si accetta. Nelle pagine buone al massimo 6%, nelle curve almeno 14%. */
const PAGINA_ILLEGGIBILE = 0.12;
/** In poche righe una sola letta male pesa molto: lì basta segnalarla. */
const SCELTA_ILLEGGIBILE = 0.34;
/**
 * Una foto venuta male: più di metà delle righe scelte è poco sicura, e non è un caso, perché sono
 * almeno quattro o perché lo è un terzo della pagina. Nelle pagine buone non succede mai.
 */
const MOLTE = 4;
const PARTE_DI_PAGINA = 1 / 3;

const mediana = (valori: number[]): number =>
  valori.toSorted((a, b) => a - b)[valori.length >> 1] ?? 0;
const centro = ({ box }: Pick<RigaPagina, 'box'>) => box.y + box.h / 2;

const SOLO_NUMERO = /^\d{1,4}$/;
/** `48  Il faro di carta`, `Il faro di carta 49`: numero e testatina letti come una riga sola. */
const CON_NUMERO = /^(\d{1,4})\s+\p{L}|\p{L}\S*\s+(\d{1,4})$/u;

/** Due spazi in mezzo a una riga: lì il motore ha visto una lineetta e non l'ha scritta. */
const conLineette = (testo: string) => testo.replace(/(\S) {2,}(?=\S)/g, '$1 – ');

/** `-Avanti`: a inizio riga è la lineetta di un dialogo, e il motore ha perso lo spazio. */
const conDialogo = (testo: string) => testo.replace(/^([-–—])(?=\p{L})/u, '$1 ');

/** Mette insieme i pezzi letti sulla stessa riga, da sinistra a destra. */
function inFila(pezzi: RigaLetta[]): RigaLetta[][] {
  const larghe = pezzi.filter(({ box }) => box.w > 0.5);
  const salti = larghe.slice(1).map((riga, i) => centro(riga) - centro(larghe[i] ?? riga));
  const passo = mediana(salti) || mediana(pezzi.map(({ box }) => box.h));
  const file: RigaLetta[][] = [];
  for (const pezzo of pezzi) {
    const ultima = file.at(-1);
    if (ultima?.[0] && Math.abs(centro(ultima[0]) - centro(pezzo)) < passo * 0.5) {
      ultima.push(pezzo);
    } else file.push([pezzo]);
  }
  for (const fila of file) fila.sort((a, b) => a.box.x - b.box.x);
  return file;
}

type Riga = Omit<RigaPagina, 'capo' | 'sospetta'>;

function unisci(fila: RigaLetta[]): Riga {
  const [x, y] = [
    Math.min(...fila.map(({ box }) => box.x)),
    Math.min(...fila.map(({ box }) => box.y)),
  ];
  return {
    testo: conDialogo(fila.map(({ testo }) => conLineette(testo)).join(' ')),
    confidenza: Math.min(...fila.map(({ confidenza }) => confidenza)),
    box: {
      x,
      y,
      w: Math.max(...fila.map(({ box }) => box.x + box.w)) - x,
      h: Math.max(...fila.map(({ box }) => box.y + box.h)) - y,
    },
  };
}

/** Il numero di pagina sta nella prima riga o nelle ultime due, da solo o con la testatina. */
function trovaNumero(file: RigaLetta[][]): { numero: number; fila: RigaLetta[] } | null {
  const bordi = [file[0], file.at(-1), file.at(-2)].filter((fila) => fila !== undefined);
  for (const fila of bordi) {
    const solo = fila.find(({ testo }) => SOLO_NUMERO.test(testo));
    if (solo) return { numero: Number(solo.testo), fila };
  }
  // Attaccato alla testatina: vale solo se quella riga è staccata dal testo.
  const alti = file.map((fila) => centro(unisci(fila)));
  const passo = mediana(alti.slice(1).map((y, i) => y - (alti[i] ?? y)));
  const [prima, ultima] = [file[0], file.at(-1)];
  const stacchi = [
    [prima, (alti[1] ?? 0) - (alti[0] ?? 0)],
    [ultima, (alti.at(-1) ?? 0) - (alti.at(-2) ?? 0)],
  ] as const;
  for (const [fila, stacco] of stacchi) {
    if (!fila || file.length < 4 || stacco < passo * 1.35) continue;
    const trovato = CON_NUMERO.exec(fila.map(({ testo }) => testo).join(' '));
    const numero = Number(trovato?.[1] ?? trovato?.[2] ?? 0);
    if (numero) return { numero, fila };
  }
  return null;
}

/** Più vicino di così al taglio, il testo è tagliato: tra due pagine resta sempre un margine. */
const TOCCA = 0.006;
/** Quanto può sporgere una riga dalle altre lì intorno. */
const SPORGE = 0.025;
/** Un vuoto così in mezzo a una riga, vicino a un lato, può essere il margine tra due pagine. */
const VUOTO = 0.035;
const TANTE = 0.2;

/**
 * Le righe in cui può essere finito qualcosa della pagina accanto. Si guardano tutte, da sole e in
 * mezzo alle altre: un pezzo estraneo tocca il taglio, sporge, o è staccato dal resto.
 */
function sospette(file: { fila: RigaLetta[]; riga: Riga }[], contorno?: Contorno): boolean[] {
  if (!contorno) return file.map(() => false);
  const viste = file.map(({ fila, riga: { box } }, i) => {
    const [sopra, sotto] = [box.y - box.h * 0.3, box.y + box.h * 1.3];
    if (contorno.dubbie.some((y) => y > sopra && y < sotto)) return true;
    const [da, a] = contorno.lati(box.y + box.h / 2);
    if (box.x < da + TOCCA || box.x + box.w > a - TOCCA) return true;
    const vicine = file.slice(Math.max(0, i - 6), i + 7).map(({ riga }) => riga.box);
    // Il terzo più sporgente: due righe che sporgono insieme non si coprono a vicenda.
    const inizi = vicine.map(({ x }) => x).sort((x, y) => x - y);
    const fini = vicine.map(({ x, w }) => x + w).sort((x, y) => y - x);
    if (box.x < (inizi[2] ?? 0) - SPORGE || box.x + box.w > (fini[2] ?? 1) + SPORGE) return true;
    return fila.slice(1).some((pezzo, k) => {
      const prima = (fila[k] as RigaLetta).box;
      const vuoto = pezzo.box.x - prima.x - prima.w;
      const lontano = Math.min(prima.x + prima.w - box.x, box.x + box.w - pezzo.box.x);
      return vuoto > VUOTO && lontano < 0.25;
    });
  });
  // Se sono tante il taglio è sbagliato dappertutto, e non ci si fida nemmeno delle altre.
  const tante = viste.filter(Boolean).length > Math.max(2, file.length * TANTE);
  return contorno.incerti || tante ? file.map(() => true) : viste;
}

export function leggiPagina(ocr: RigaLetta[], contorno?: Contorno): PaginaLetta {
  // Una riga in verticale è un'ombra o il bordo del libro.
  const pezzi = ocr
    // Uno o due segni letti male sono un disegno, non un numero di pagina.
    .filter(
      ({ testo, confidenza, box }) =>
        confidenza > (testo.trim().length < 4 ? 0.7 : 0.5) && box.h < 0.2,
    )
    .sort((a, b) => centro(a) - centro(b));
  const file = inFila(pezzi);
  const numero = trovaNumero(file);
  const conPezzi = file
    .filter((fila) => fila !== numero?.fila)
    .map((fila) => ({ fila, riga: unisci(fila) }))
    .filter(({ riga }) => /[\p{L}\p{N}]/u.test(riga.testo));
  const sospetti = sospette(conPezzi, contorno);
  const corpo = conPezzi.map(({ riga }) => riga);
  const destra = Math.max(0, ...corpo.map(({ box }) => box.x + box.w));
  const righe = corpo.map((riga, i) => {
    // Il margine è quello delle righe vicine: la pagina spianata può restare un po' inclinata.
    const vicine = corpo
      .slice(Math.max(0, i - 5), i + 6)
      .map(({ box }) => box.x)
      .sort((a, b) => a - b);
    const margine = vicine[Math.floor(vicine.length * 0.3)] ?? riga.box.x;
    const sopra = corpo[i - 1];
    const corta = sopra !== undefined && sopra.box.x + sopra.box.w < destra - 0.12;
    return {
      ...riga,
      capo: i === 0 || riga.box.x - margine > 0.018 || corta,
      sospetta: sospetti[i] ?? false,
    };
  });
  return { righe, pagina: numero?.numero || null };
}

const lunghezza = (righe: Pick<RigaPagina, 'testo'>[]) =>
  righe.reduce((somma, { testo }) => somma + testo.length, 0);
const quotaIlleggibile = (righe: RigaPagina[]) =>
  lunghezza(righe.filter(({ confidenza }) => confidenza < ILLEGGIBILE)) / (lunghezza(righe) || 1);

/** Le parole più comuni: in qualunque pagina italiana sono almeno una su tre. */
const COMUNI = new Set(
  'a ad al alla alle ai che chi ci come con cosa da dal dalla dei del della delle di e è ed era gli ha ho i il in io la le lei lo lui ma mi ne nel nella non o per più poi quando quello questo se si sono su sua sul suo tra tutto un una uno'.split(
    ' ',
  ),
);

/** Se il testo della pagina ha senso; se no è meglio rifare la foto che correggerlo. */
export function paginaLeggibile({ righe }: PaginaLetta): boolean {
  if (lunghezza(righe) < 25 || quotaIlleggibile(righe) > PAGINA_ILLEGGIBILE) return false;
  const parole = righe.flatMap(({ testo }) => testo.toLowerCase().match(/\p{L}+/gu) ?? []);
  const comuni = parole.filter((parola) => COMUNI.has(parola)).length;
  return parole.length < 40 || comuni / parole.length > 0.15;
}

/** Come `paginaLeggibile`, per le sole righe scelte. */
export const sceltaLeggibile = (righe: RigaPagina[]): boolean =>
  righe.length > 0 && quotaIlleggibile(righe) < SCELTA_ILLEGGIBILE;

/**
 * Se le righe scelte vengono da una foto poco leggibile: lì gli errori sono anche dove non si
 * segnalano. Conta solo quanto è sicura la lettura: un nome straniero si segnala, ma non è letto male.
 */
export function fotoPocoLeggibile(scelte: RigaPagina[], pagina: RigaPagina[]): boolean {
  const incerte = (righe: RigaPagina[]) =>
    righe.filter(({ confidenza }) => confidenza < POCO_SICURA).length;
  const quante = incerte(scelte);
  return (
    quante > scelte.length / 2 &&
    (quante >= MOLTE || incerte(pagina) > pagina.length * PARTE_DI_PAGINA)
  );
}

/** Parole fatte come in italiano non se ne trovano: conviene guardarle sul libro. */
const STRANE = [
  // Una cifra tra le lettere, o un segno che nei libri non c'è.
  /\p{L}\d|\d\p{L}/u,
  /[^\p{L}\p{N}.,;:!?'’‘"“”«»()[\]…–—‐-]/u,
  // Un accento nel mezzo, una maiuscola nel mezzo, solo consonanti.
  /[àèéìòù]\p{L}/u,
  /\p{Ll}\p{Lu}/u,
  /^[bcdfghjklmnpqrstvwxz]{3,}$/,
];
const strana = (parola: string) => STRANE.some((forma) => forma.test(parola));

export interface Composta {
  testo: string;
  /** Pezzi del testo da ricontrollare, com'è scritto lì: una parola, o la riga intera. */
  dubbi: string[];
}

/** Il testo continuo delle righe scelte: parole spezzate riunite, capoversi rispettati. */
export function componi(righe: RigaPagina[]): Composta {
  let testo = '';
  /** Da dove a dove, perché riunendo una parola la riga di prima perde il trattino. */
  const daGuardare: [number, number][] = [];
  for (const [i, riga] of righe.entries()) {
    const nuovo = riga.testo.trim();
    const spezzata = /\p{L}[-‐]$/u.test(testo) && /^\p{Ll}/u.test(nuovo) && !riga.capo;
    const inizio = spezzata ? testo.length - 1 : testo.length + (i ? 1 : 0);
    if (i === 0) testo = nuovo;
    else if (spezzata) testo = testo.slice(0, -1) + nuovo;
    else testo += (riga.capo ? '\n' : ' ') + nuovo;
    const ultima = daGuardare.at(-1);
    if (spezzata && ultima) ultima[1] = Math.min(ultima[1], inizio);
    if (riga.sospetta) {
      daGuardare.push([inizio, testo.length]);
      continue;
    }
    // La parola riunita appartiene a tutte e due le righe: si guarda intera.
    const da = spezzata ? testo.lastIndexOf(' ', inizio - 1) + 1 : inizio;
    const parole = [...testo.slice(da).matchAll(/\S+/g)].filter(([parola]) => strana(parola));
    if (parole.length) {
      for (const { 0: parola, index } of parole) {
        daGuardare.push([da + index, da + index + parola.length]);
      }
    } else if (riga.confidenza < POCO_SICURA) daGuardare.push([inizio, testo.length]);
  }
  const dubbi = daGuardare.map(([da, a]) => testo.slice(da, a)).filter((pezzo) => pezzo !== '');
  return { testo, dubbi: [...new Set(dubbi)] };
}
