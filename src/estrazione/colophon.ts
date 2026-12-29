import { perConfronto, somiglianza } from '../dominio/normalizza';
import { type Credito, leggiCrediti } from './crediti';
import { cominciaConEditore, sembraEditore, soloCitta, trovaEditore } from './editori';
import { FORMULA, type Frase, unisciFrasi } from './frasi';
import { leggiIsbn } from './isbn';
import { leggiPersona, leggiPersone } from './nomi';
import { leggiData, leggiOrdinale, leggiSequenza, soloData, soloNumeri } from './numeri';
import { posto, type Riga } from './righe';

/** Qualcosa letto in una riga, con la fiducia che merita da solo. */
export interface Fatto<T> {
  valore: T;
  peso: number;
  riga: number;
  /** Tutte le righe che servono a ricavarlo, compresa `riga`. */
  righe: number[];
  regola: string;
}

export interface Copyright {
  anni: number[];
  intestatario: string;
  riga: number;
  righe: number[];
}

/** Un'edizione con la sua data: `Prima edizione nell'"Universale" marzo 1961`. */
export interface EdizioneLetta {
  genere: 'prima' | 'nuova';
  /** Come stampata, senza collana e data. Vuota se la riga non era leggibile. */
  etichetta: string;
  anno: number | null;
  collana: string | null;
}

export interface TiraturaLetta {
  numero: number | null;
  /** Falso se il numero è dedotto: resta un suggerimento. */
  certo: boolean;
  anno: number | null;
  /** Se l'editore la chiama edizione, il testo stampato. */
  etichetta: string | null;
}

export interface Colophon {
  titoliOriginali: Fatto<string>[];
  crediti: Credito[];
  copyright: Copyright[];
  edizioni: Fatto<EdizioneLetta>[];
  tirature: Fatto<TiraturaLetta>[];
  finito: Fatto<number>[];
  isbn: Fatto<string>[];
  collane: Fatto<{ nome: string; numero: string | null }>[];
  titoli: Fatto<string>[];
  autori: Fatto<string[]>[];
}

const maiuscolaIniziale = (testo: string) => testo.charAt(0).toUpperCase() + testo.slice(1);
const lettere = (testo: string) => testo.match(/\p{L}/gu)?.length ?? 0;
const senzaBordi = (testo: string) => testo.replace(/^[\s"«».,:;–—-]+|[\s"«»,:;–—-]+$/g, '');

export function leggiColophon(righe: Riga[]): Colophon {
  // Alcuni OCR leggono © come @ oppure O: davanti a un anno non può essere altro.
  const corrette = righe.map((r) => ({
    ...r,
    testo: r.testo.replace(/^(?:[@OCG0]|\([ce]\))\s?(?=(?:19|20)\d\d\b.*\p{L}{3})/iu, '© '),
  }));
  const frasi = unisciFrasi(corrette);
  return {
    titoliOriginali: titoliOriginali(corrette),
    crediti: leggiCrediti(frasi),
    copyright: copyright(corrette),
    ...edizioni(corrette),
    finito: finito(corrette),
    isbn: corrette.flatMap((r) => {
      const isbn = leggiIsbn(r.testo);
      if (!isbn) return [];
      const peso = isbn.conEtichetta ? 0.97 : 0.8;
      return [{ valore: isbn.valore, peso, ...posto(r), regola: 'isbn' }];
    }),
    ...schedaBibliografica(frasi),
  };
}

const TITOLO_ORIGINALE =
  /\b(titol[oi]|tit\.)\s+(?:(?:dell'\s?(?:opera|edizione)|del (?:volume|libro)|in lingua)\s+)?(?:dell'\s?)?orig(?:inal[ei]|\.)(?:\s+(?:dell'\s?(?:opera|edizione)|del (?:volume|libro|romanzo)))?\s*[:.]?\s*(.*)$/i;

function titoliOriginali(righe: Riga[]): Fatto<string>[] {
  for (const [i, riga] of righe.entries()) {
    const trovato = TITOLO_ORIGINALE.exec(riga.testo);
    if (!trovato) continue;
    // Più titoli originali: è una raccolta, e non si sa quale corrisponda al titolo del libro.
    const raccolta = /^titoli$/i.test(trovato[1] ?? '');
    const accanto = pulisciOriginale(trovato[2] ?? '');
    if (accanto.length && riga.confidenza >= 0.75) {
      return accanto.map((valore, n) => ({
        valore,
        peso: (raccolta ? 0.35 : 0.88) - n * 0.6,
        ...posto(riga),
        regola: 'titolo-originale',
      }));
    }
    for (const [salti, dopo] of righe.slice(i + 1, i + 4).entries()) {
      if (FORMULA.test(dopo.testo)) return [];
      const [valore] = pulisciOriginale(dopo.testo);
      if (!valore || lettere(valore) < 4 || dopo.confidenza < 0.8) continue;
      const peso = (raccolta ? 0.35 : 0.85) - salti * 0.1;
      const usate = posto(riga, ...righe.slice(i + 1, i + 2 + salti));
      return [{ valore, peso, ...usate, regola: 'titolo-originale-riga-dopo' }];
    }
    return [];
  }
  return [];
}

const SOCIETA =
  /&|\b(?:books?|press|verlag|publish(?:ers|ing)|publications|house|[ée]ditions|editorial|ltd|limited|inc|gmbh|company)\b/i;

/**
 * Dopo il titolo originale può seguire, sulla stessa riga, chi lo ha pubblicato e quando. Un anno o
 * una virgola possono però far parte del titolo: si taglia solo se ciò che segue è un editore.
 */
function senzaPubblicazione(testo: string): string {
  const editore = (t: string) => cominciaConEditore(t) || sembraEditore(t) || SOCIETA.test(t);
  for (const { index } of testo.matchAll(/(?<=[\p{L}\d)!?.])[\s,;:.–—-]+(?=[\p{L}\d(])/gu)) {
    const seguito = testo.slice(index).replace(/^[\s,;:.–—-]+/, '');
    const stacco = /[,;:.–—]|\s-/.test(testo.slice(index, testo.length - seguito.length));
    const conAnno = /^\(?(?:1[5-9]|20)\d\d\)?(?=[\s,;:.]|$)[\s,;:.–—-]*(.*)$/.exec(seguito);
    const dopo = conAnno?.[1] ?? '';
    if (conAnno && (/^(?:by|di)\s|^$/i.test(dopo) || editore(dopo))) return testo.slice(0, index);
    if (cominciaConEditore(seguito)) return testo.slice(0, index);
    // Un editore fuori elenco, staccato dal titolo e con una data: `, Hollow Books, London 1950`.
    if (stacco && SOCIETA.test(seguito) && /\b(?:1[5-9]|20)\d\d\b/.test(seguito)) {
      return testo.slice(0, index);
    }
  }
  return testo;
}

/**
 * Il primo valore è il migliore. Tra parentesi c'è di solito la traslitterazione di un titolo in
 * un altro alfabeto, che i nostri modelli leggono come lettere a caso.
 */
function pulisciOriginale(testo: string): string[] {
  const senzaCopyright = senzaPubblicazione(testo.split(/©|\(c\)|copyright/i)[0] ?? '');
  const parentesi = /^(.*?)\s*\(([^()]*\p{L}{2}[^()]*)\)\s*$/u.exec(senzaCopyright);
  const pulisci = (t: string) =>
    senzaBordi(t.replace(/\(\s*\d{4}\s*\)/g, '').replace(/,?\s+(?:1[5-9]|20)\d\d\s*$/, ''));
  const valori = parentesi ? [parentesi[2] ?? '', parentesi[1] ?? ''] : [senzaCopyright];
  // Anche il titolo originale può essere di sole cifre.
  return valori.map(pulisci).filter((v) => lettere(v) > 0 || /^\d{2,4}$/.test(v));
}

const ANNI = /^(?:(?:1[5-9]|20)\d\d(?:\s*(?:,|e|-|–|\/)\s*(?=\d))?)+/;
const tuttiGliAnni = (testo: string) =>
  (testo.match(/(?<!\d)(?:1[5-9]|20)\d\d(?!\d)/g) ?? []).map(Number);

function copyright(righe: Riga[]): Copyright[] {
  const trovati: Copyright[] = [];
  for (const [i, riga] of righe.entries()) {
    const pezzi = riga.testo.split(/(?:\bcopyright\b\s*)?(?:©|\(c\))|\bcopyright\b/i);
    const prima = pezzi[0]?.trim() ?? '';
    if (pezzi.length < 2 || /copertina|immagin|foto|illustrazion|disegn/i.test(prima)) continue;
    for (const [n, pezzo] of pezzi.slice(1).entries()) {
      let resto = pezzo.replace(/^[\s,.:]*(?:by\s+)?/i, '');
      const davanti = ANNI.exec(resto)?.[0] ?? '';
      let anni = tuttiGliAnni(davanti);
      resto = resto.slice(davanti.length);
      // `1961 © Anna Verdi`
      if (!anni.length && n === 0 && /^[\d\s,e–-]+$/.test(prima)) anni = tuttiGliAnni(prima);
      // `© Edizioni Inventate, Padova 1952`
      if (!anni.length) {
        anni = tuttiGliAnni(resto);
        resto = resto.replace(/(?<!\d)(?:1[5-9]|20)\d\d(?!\d)/g, '');
      }
      let intestatario = senzaBordi(resto.replace(/^[\s,.:–-]*(?:by|di)\s+/i, ''));
      const rigaDopo = righe[i + 1];
      const dopo = rigaDopo?.testo ?? '';
      let usate = posto(riga);
      if (rigaDopo && !lettere(intestatario) && (!FORMULA.test(dopo) || trovaEditore(dopo))) {
        intestatario = senzaBordi(dopo.replace(/^by\s+/i, ''));
        usate = posto(riga, rigaDopo);
      }
      // `Edizioni Inventate © 2002 - Milano`
      if (n === 0 && lettere(prima) > 2 && (!lettere(intestatario) || soloCitta(intestatario))) {
        intestatario = senzaBordi(prima);
        usate = posto(riga);
      }
      if (lettere(intestatario)) trovati.push({ anni, intestatario, ...usate });
    }
  }
  return trovati;
}

const EDIZIONE =
  /([\p{L}\d]+\s?[ªº°^]?)\.?\s+(edizione|ediz\.|ed\.|ristampa|rist\.|tiratura)(?!\p{L})/giu;
/** Parole che fanno di `Seconda edizione` una vera edizione e non una tiratura. */
const RIFATTA = /rivedut|aggiornat|ampliat|accresciut|corrett|rinnovat/i;
const NON_QUESTA = /digitale|e-?book|elettronic|in lingua|originale|audiolibr/i;

interface Trovata {
  tipo: 'edizione' | 'ristampa';
  numero: number;
  esatto: boolean;
  nuova: boolean;
  etichetta: string;
  resto: string;
  anno: number | null;
  conMese: boolean;
  riga: number;
  righe: number[];
}

function edizioni(righe: Riga[]): Pick<Colophon, 'edizioni' | 'tirature'> {
  const usate = new Set<Riga>();
  const trovate = righe.flatMap((riga, i) => {
    const qui = leggiRigaEdizione(righe, i, usate);
    if (qui.length) usate.add(riga);
    return qui;
  });
  const prime = trovate.filter((t) => t.tipo === 'edizione' && (t.numero === 1 || t.nuova));
  const conRistampa = trovate.some((t) => t.tipo === 'ristampa');
  const primaDatata =
    prime.some((t) => t.anno !== null && !t.nuova) || annoDellaScheda(righe) !== null;

  const elenco: Fatto<EdizioneLetta>[] = [];
  const tirature: Fatto<TiraturaLetta>[] = [];
  for (const t of trovate) {
    const { riga, righe: usate } = t;
    // `Quinta edizione maggio 2025` è una tiratura. Lo è anche senza mese se il numero è alto o
    // se c'è una prima edizione datata; non lo è se le ristampe sono contate a parte.
    const tiratura =
      t.tipo === 'ristampa' ||
      (t.numero > 1 &&
        !t.nuova &&
        !conRistampa &&
        !RIFATTA.test(t.resto) &&
        (t.conMese || primaDatata || t.numero > 5 || !t.esatto));
    if (tiratura) {
      if (t.numero === 1 && t.tipo === 'ristampa' && !t.esatto) continue;
      tirature.push({
        valore: {
          numero: t.numero,
          certo: t.esatto,
          anno: t.anno,
          etichetta: t.tipo === 'edizione' ? t.etichetta : null,
        },
        peso: 0.88,
        riga,
        righe: usate,
        regola: t.esatto ? 'tiratura' : 'ordinale-incerto',
      });
      continue;
    }
    const valore: EdizioneLetta = {
      genere: t.numero === 1 && !t.nuova ? 'prima' : 'nuova',
      etichetta: t.esatto ? t.etichetta : 'Prima edizione',
      anno: t.anno,
      collana: collanaNominata(t.resto),
    };
    const peso = t.esatto ? 0.88 : 0.6;
    elenco.push({ valore, peso, riga, righe: usate, regola: `${valore.genere}-edizione` });
  }

  const sequenza = leggiZonaTiratura(
    righe.filter((r) => !trovate.some((t) => t.riga === r.indice)),
  );
  if (sequenza) tirature.push(sequenza);

  // Una data da sola vicino alle tirature: la riga `Prima edizione...` che la precede sfugge
  // spesso all'OCR perché segue la curva della pagina. Va proposta, ma come incerta.
  for (const [i, riga] of righe.entries()) {
    const data = soloData(riga.testo);
    const sopra = righe[i - 1]?.testo ?? '';
    if (!data?.conMese || usate.has(riga) || /stamp|impress|tipograf|edizione/i.test(sopra))
      continue;
    const primaDiTiratura = trovate.some(
      (t) => t.numero > 1 && [righe[i + 1], righe[i + 2]].some((r) => r?.indice === t.riga),
    );
    const dopoCopyright = /©|\(c\)|copyright/i.test(sopra);
    if (!primaDiTiratura && !dopoCopyright) continue;
    elenco.push({
      valore: { genere: 'prima', etichetta: '', anno: data.anno, collana: null },
      peso: primaDiTiratura ? 0.5 : 0.45,
      ...posto(riga),
      regola: 'data-isolata',
    });
  }
  return { edizioni: elenco, tirature };
}

function leggiRigaEdizione(righe: Riga[], i: number, usate: Set<Riga>): Trovata[] {
  const riga = righe[i];
  if (!riga) return [];
  const testo = riga.testo;
  const corrispondenze = [...testo.matchAll(EDIZIONE)].flatMap((m) => {
    const parola = m[1] ?? '';
    const nuova = /^nuova$/i.test(parola);
    // `la edizione` è `1a edizione` letta male, ma solo se apre la riga.
    if (/^la$/i.test(parola) && (m.index > 0 || !leggiData(testo))) return [];
    const ordinale = nuova ? { numero: 1, esatto: true } : leggiOrdinale(parola);
    const quasiPrima = somiglianza(perConfronto(parola), 'prima') >= 0.75;
    const letto = ordinale ?? (quasiPrima ? { numero: 1, esatto: false } : null);
    if (!letto) return [];
    const tipo = /^ed/i.test(m[2] ?? '') ? ('edizione' as const) : ('ristampa' as const);
    return [
      { ...letto, nuova, tipo, etichetta: m[0], inizio: m.index, fine: m.index + m[0].length },
    ];
  });
  if (!corrispondenze.length) {
    const inizio = testo.split(' ').slice(0, 2).join(' ');
    // `Ticesima izine`: una tiratura illeggibile, ma basta a dire che non è la prima.
    const ordinale =
      /^\p{L}{2,}[ea]sima\s/iu.test(testo) && leggiOrdinale(testo.split(' ')[0] ?? '', 0.65);
    if (ordinale) {
      const { numero } = ordinale;
      const data = leggiData(testo);
      const anno = data?.anno ?? null;
      const conMese = data?.conMese ?? false;
      const comune = { esatto: false, nuova: false, etichetta: inizio, resto: '', anno, conMese };
      return [{ ...comune, tipo: 'edizione', numero, ...posto(riga) }];
    }
    if (somiglianza(perConfronto(inizio), 'prima edizione') < 0.8) return [];
    corrispondenze.push({
      numero: 1,
      esatto: false,
      nuova: false,
      tipo: 'edizione',
      etichetta: inizio,
      inizio: 0,
      fine: inizio.length,
    });
  }
  return corrispondenze.flatMap((c, n) => {
    const resto = testo.slice(c.fine, corrispondenze[n + 1]?.inizio);
    if (NON_QUESTA.test(resto)) return [];
    const davanti = n === 0 ? testo.slice(0, c.inizio) : '';
    let data = leggiData(resto) ?? soloData(davanti);
    let conData: Riga[] = [];
    // La data può essere sulla riga dopo, o due righe sotto se il nome della collana va a capo.
    for (let j = i + 1; !data && n === corrispondenze.length - 1 && j <= i + 2; j++) {
      const dopo = righe[j];
      if (!dopo || FORMULA.test(dopo.testo)) break;
      data = soloData(dopo.testo);
      if (data) {
        usate.add(dopo);
        conData = righe.slice(i + 1, j + 1);
      } else if (dopo.testo.split(' ').length > 3) break;
    }
    const taglio = leggiData(resto);
    return [
      {
        tipo: c.tipo,
        numero: c.numero,
        esatto: c.esatto,
        nuova: c.nuova,
        etichetta: maiuscolaIniziale(c.etichetta.replace(/\s+/g, ' ')),
        resto: taglio ? resto.slice(0, taglio.inizio) : resto,
        anno: data?.anno ?? null,
        conMese: data?.conMese ?? false,
        ...posto(riga, ...conData),
      },
    ];
  });
}

/** `nell'"Universale Economica" - I CLASSICI` → `Universale Economica`. */
function collanaNominata(resto: string): string | null {
  const tra = /["«]\s*([^"«»]{3,}?)\s*["»]/.exec(resto)?.[1];
  const testo = senzaBordi(
    tra ?? resto.replace(/^[\s:,.-]*(?:(?:nell[ae]?|nel|nei|negli|in)\b'?\s*)?(?:collana\b)?/i, ''),
  );
  if (lettere(testo) < 3 || !/^\p{Lu}/u.test(testo)) return null;
  if (!tra && (/^italiana$/i.test(testo) || RIFATTA.test(testo) || sembraEditore(testo)))
    return null;
  return testo;
}

const ETICHETTE = /\b(?:anno|ristamp[ae]|edizion[ei]|tiratur[ae]|stampa)\b[\s:.–-]*/gi;

/**
 * Le righe di soli numeri in fondo alla pagina, con le loro etichette. I pezzi arrivano spesso
 * separati, quindi si raccolgono tutti e poi si interpretano insieme.
 */
function leggiZonaTiratura(righe: Riga[]): Fatto<TiraturaLetta> | null {
  let numeri: number[] = [];
  let etichette = '';
  /** Le righe con i numeri, e quelle con le sole etichette. */
  let conNumeri: Riga[] = [];
  let conEtichette: Riga[] = [];
  let vuote = 0;
  const chiudi = (): Fatto<TiraturaLetta> | null => {
    const utili = numeri.filter((n) => n < 200 || (n >= 1900 && n < 2100));
    const piccoli = utili.filter((n) => n < 200);
    const anni = utili.filter((n) => n >= 1900);
    const conEtichetta = /ristamp|edizion|tiratur/i.test(etichette);
    let letta = leggiSequenza(utili);
    // `Anno 2023 - Ristampa 31`
    if (!letta && conEtichetta && piccoli.length === 1 && anni.length <= 1) {
      letta = { numero: piccoli[0] ?? null, numeroCerto: true, anno: anni[0] ?? null };
    }
    const prima = conNumeri[0];
    if (!letta || !prima) return null;
    const { numero, numeroCerto, anno } = letta;
    // Se si legge "Ristampa" il numero è solo quello, anche con la parola "Edizione" lì vicino.
    const chiamataEdizione = /edizion/i.test(etichette) && !/ristamp/i.test(etichette);
    const etichetta = chiamataEdizione && numero ? String(numero) : null;
    const peso = conEtichetta || anno ? 0.92 : 0.75;
    return {
      valore: { numero, certo: numeroCerto, anno, etichetta },
      peso,
      riga: prima.indice,
      // Un'etichetta lontana vale lo stesso, ma nel ritaglio porterebbe mezza pagina.
      righe: righe
        .filter((r, i) => {
          const accanto = [righe[i - 1], righe[i + 1], righe[i + 2]];
          const vicina = accanto.some((a) => a && conNumeri.includes(a));
          return conNumeri.includes(r) || (conEtichette.includes(r) && vicina);
        })
        .flatMap((r) => r.indici),
      regola: 'sequenza-tirature',
    };
  };
  for (const r of righe) {
    const nudo = r.testo.replace(ETICHETTE, ' ').trim();
    const trovati = nudo ? soloNumeri(nudo) : [];
    if (trovati && (trovati.length || r.testo.length < 30)) {
      const sue = r.testo.match(ETICHETTE) ?? [];
      if (trovati.length) conNumeri.push(r);
      else if (sue.length) conEtichette.push(r);
      numeri.push(...trovati);
      etichette += ` ${sue.join(' ')}`;
      vuote = 0;
    } else if (numeri.length && ++vuote > 1) {
      const letta = chiudi();
      if (letta) return letta;
      numeri = [];
      etichette = '';
      conNumeri = [];
      conEtichette = [];
    }
  }
  return numeri.length ? chiudi() : null;
}

function finito(righe: Riga[]): Fatto<number>[] {
  return righe.flatMap((riga, i) => {
    if (!/finito di (?:stampare|imprimere)|\bstampato\b.*\bnel\b/i.test(riga.testo)) return [];
    for (const [distanza, r] of righe.slice(i, i + 6).entries()) {
      if (distanza && /©|\(c\)|copyright|isbn|edizione/i.test(r.testo)) return [];
      const data = leggiData(r.testo);
      if (!data) continue;
      const usate = posto(r, ...righe.slice(i, i + distanza));
      return [{ valore: data.anno, peso: 0.9, ...usate, regola: 'finito-di-stampare' }];
    }
    return [];
  });
}

/** La scheda di catalogo stampata in alcuni libri: `Titolo / Autore ; ... - Città : Editore, 2013`. */
function schedaBibliografica(frasi: Frase[]): Pick<Colophon, 'collane' | 'titoli' | 'autori'> {
  const collane: Colophon['collane'] = [];
  const titoli: Colophon['titoli'] = [];
  const autori: Colophon['autori'] = [];
  for (const { testo, righe } of frasi) {
    const dove = posto(...righe);
    const collana = /^\(([^()]{3,}?)\s*;\s*(\d+[^()]*?)\)/.exec(testo);
    if (collana?.[1]) {
      const valore = { nome: collana[1], numero: collana[2] ?? null };
      collane.push({ valore, peso: 0.9, ...dove, regola: 'scheda-bibliografica' });
    }
    const dichiarata =
      /^(?:in\s+)?collana\s*[:"«]?\s*(\p{Lu}[^"»;,]{2,40}?)["»]?(?:[\s,]+n\.?\s*(\d+))?$/iu.exec(
        testo,
      );
    if (dichiarata?.[1] && !/dirett|a cura/i.test(testo)) {
      const valore = { nome: senzaBordi(dichiarata[1]), numero: dichiarata[2] ?? null };
      collane.push({ valore, peso: 0.7, ...dove, regola: 'collana-dichiarata' });
    }
    const intestazione = /^([\p{L}' -]+), ([\p{L}. -]+?)\s*[<(]\d{4}/u.exec(testo);
    const persona = intestazione && leggiPersona(`${intestazione[2]} ${intestazione[1]}`);
    if (persona)
      autori.push({ valore: [persona.nome], peso: 0.75, ...dove, regola: 'scheda-bibliografica' });
    const scheda = /^(.{2,120}?)\s\/\s(.+?)\s*(?:;|\.\s+[-–—])/.exec(testo);
    if (scheda && /;|\s[-–—]\s/.test(testo)) {
      const persone = leggiPersone(scheda[2] ?? '').map((p) => p.nome);
      const titolo = (scheda[1] ?? '').split(/\s:\s/)[0] ?? '';
      if (persone.length) {
        autori.push({ valore: persone, peso: 0.75, ...dove, regola: 'scheda-bibliografica' });
        titoli.push({ valore: titolo, peso: 0.75, ...dove, regola: 'scheda-bibliografica' });
      }
    }
  }
  return { collane, titoli, autori };
}

/** L'anno di pubblicazione nella scheda di catalogo: `- Palermo : Sellerio, 2013.` */
export function annoDellaScheda(righe: Riga[]): Fatto<number> | null {
  for (const { testo, righe: usate } of unisciFrasi(righe)) {
    const anno = /[-–—]\s*[\p{L}' ]+\s:\s[^:]+,\s*(?:c|cop\.\s*)?((?:19|20)\d\d)\b/u.exec(
      testo,
    )?.[1];
    if (anno)
      return {
        valore: Number(anno),
        peso: 0.85,
        ...posto(...usate),
        regola: 'scheda-bibliografica',
      };
  }
  return null;
}
