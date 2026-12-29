import {
  perConfronto,
  perConfrontoOcr,
  somiglianza,
  somiglianzaParziale,
  tuttoMaiuscolo,
} from '../dominio/normalizza';
import type { Fatto } from './colophon';
import { type Credito, leggiCrediti, sembraCredito } from './crediti';
import { nomeEditore, parolaDelTitolo, sembraEditore, soloCitta, trovaEditore } from './editori';
import { unisciFrasi } from './frasi';
import { leggiPersona, leggiPersone } from './nomi';
import { posto, preparaRighe, type Riga } from './righe';
import type { RigaIngresso } from './tipi';

/** Ciò che si sa già da altre fonti quando si legge una copertina o un frontespizio. */
export interface Contesto {
  /** Persone nominate altrove, nel © o nella scheda di catalogo. */
  persone: string[];
  /** Autori già in libreria. */
  autoriNoti: string[];
  /** Il testo delle altre foto, per confermare titolo e autore. */
  altrove: string;
  /** Nomi di collana da non scambiare per titoli. */
  collane: string[];
}

export interface PaginaLetta {
  righe: Riga[];
  crediti: Credito[];
  titoli: Fatto<string>[];
  autori: Fatto<string[]>[];
  sottotitoli: Fatto<string>[];
  /** Righe che nominano un editore non presente nell'elenco. */
  editoriIgnoti: Fatto<string>[];
  /** Righe piccole in cima, che non sono né titolo né autore: forse una collana. */
  testate: Fatto<string>[];
}

const PROMOZIONE =
  /best\s?seller|\bpremio\b|vincit|dall'aut(?:ore|rice) di|milion[ei]|copie|caso editoriale|dal (?:libro|romanzo)|\bfilm\b|serie tv|^\S+ edizione\b|\bedizione (?:integrale|critica|rivedut|aggiornat|ampliat)|testo a fronte|tradott[oa] in|^["«].*["»]$|www\.|\.it\b|\.com\b|€|isbn/i;
const GENERE =
  /^(?:un |il )?(?:romanz[oi]|raccont[oi]|poesi[ae]|saggi[o]?|novell[ae]|narrativa|thriller|giallo)$/i;
/** Un titolo che finisce così continua sulla riga dopo. */
const TRONCO =
  /(?:^|\s)(?:di|a|da|in|con|su|per|tra|fra|il|lo|la|i|gli|le|un|uno|una|e|o|del|dello|della|dei|degli|delle|al|alla|nel|nella|sul|sulla|dal|dalla|che|non|ti|si|mi)$|[,'-]$/i;

const compatto = (testo: string) => perConfrontoOcr(testo).replaceAll(' ', '');
const lettere = (testo: string) => testo.match(/\p{L}/gu)?.length ?? 0;
const segni = (testo: string) => testo.match(/[\p{L}\d]/gu)?.length ?? 0;

interface Voce {
  riga: Riga;
  persone: string[];
  /** Quanto somiglia a uno o più nomi di persona. */
  personalita: number;
}

interface Autore {
  voci: Voce[];
  persone: string[];
  personalita: number;
}

interface Ipotesi {
  titolo: Voce[];
  autore: Autore | null;
  punti: number;
}

/**
 * Un titolo può essere fatto di sole cifre: un anno, una data. Sono grandi quasi quanto il resto;
 * numeri di collana, prezzi e codici a barre no, o hanno un'altra forma. In fondo al frontespizio
 * c'è l'anno di stampa. Senza posizioni non si distinguono, e si rinuncia.
 */
const titoloInCifre = (riga: Riga, massimo: number, foto: 'copertina' | 'frontespizio') =>
  riga.conPosizione &&
  /^\d(?:[\d ./'-]{0,8}\d)$/.test(riga.testo) &&
  segni(riga.testo) <= 8 &&
  riga.corpo > 0.6 * massimo &&
  (foto === 'copertina' || riga.y < 0.65);

export function leggiPagina(
  foto: 'copertina' | 'frontespizio',
  ingresso: RigaIngresso[] | string,
  contesto: Contesto,
): PaginaLetta {
  const { riunite, pezzi } = riunisciNome(ingresso, contesto);
  const righe = preparaRighe(riunite, 0.75, true).map((r) =>
    pezzi[0] !== undefined && r.indici.includes(pezzi[0])
      ? { ...r, indici: [...new Set([...r.indici, ...pezzi])] }
      : r,
  );
  const frasi = unisciFrasi(righe);
  const crediti = leggiCrediti(frasi);
  const escluse = new Set<Riga>();
  for (const frase of frasi) {
    if (sembraCredito(frase.testo)) for (const r of frase.righe) escluse.add(r);
  }
  for (const [i, r] of righe.entries()) {
    // `con un saggio di Anna Verdi / e una nota di Carlo Neri`
    const sopra = righe[i - 1];
    if (
      /^(?:e|ed|con|e con)\s/i.test(r.testo) &&
      (/^con\s/i.test(r.testo) || (sopra && escluse.has(sopra)))
    )
      escluse.add(r);
  }

  const editoriIgnoti: Fatto<string>[] = [];
  const testate: Fatto<string>[] = [];
  const voci: Voce[] = [];
  const collane = new Set(contesto.collane.map(compatto));
  // Le righe tutte a lato del blocco principale sono della pagina accanto o del retro.
  const massimo = Math.max(...righe.map((r) => r.corpo), 0);
  const principali = righe.filter((r) => r.corpo > 0.6 * massimo);
  const da = Math.min(...principali.map((r) => r.x));
  const fino = Math.max(...principali.map((r) => r.x + r.w));
  const fuoriColonna = new Set(
    foto === 'frontespizio' ? righe.filter((r) => r.x > fino || r.x + r.w < da) : [],
  );
  // Il nome di una collana può occupare due righe: `UNIVERSALE / ECONOMICA`.
  const diCollana = new Set<Riga>();
  for (const [i, r] of righe.entries()) {
    const nudo = compatto(r.testo.replace(/\s*\d+$/, ''));
    if (collane.has(nudo)) diCollana.add(r);
    const dopo = righe[i + 1];
    if (dopo && collane.has(nudo + compatto(dopo.testo))) diCollana.add(r).add(dopo);
  }
  const ultima = righe.findLast(
    (r) => !escluse.has(r) && !soloCitta(r.testo) && lettere(r.testo) > 1,
  );
  for (const riga of righe) {
    if (escluse.has(riga)) continue;
    const { testo } = riga;
    const trovato = trovaEditore(testo);
    const noto = trovato && parolaDelTitolo(trovato, riga, massimo) ? null : trovato;
    if (fuoriColonna.has(riga) || /^[.,;:)\]]/.test(testo)) continue;
    if (!titoloInCifre(riga, massimo, foto)) {
      if (lettere(testo) < 1 || PROMOZIONE.test(testo) || soloCitta(testo)) continue;
    }
    const persona = leggiPersona(testo)?.sicurezza === 1;
    if (noto?.daSolo || (noto && noto.quanto > 0.95 && !persona && testo.split(' ').length <= 5)) {
      continue;
    }
    if (diCollana.has(riga)) continue;
    if (sembraEditore(testo) && testo.split(' ').length <= 6 && riga.y > 0.3) {
      editoriIgnoti.push(fatto(nomeEditore(testo), 0.75, [riga], 'riga-editore'));
      continue;
    }
    // In fondo al frontespizio c'è l'editore, anche se il nome non lo dice.
    if (riga === ultima && foto === 'frontespizio' && riga.y > 0.7 && voci.length > 1) {
      if (testo.split(' ').length <= 4) {
        editoriIgnoti.push(fatto(nomeEditore(testo), 0.55, [riga], 'fondo-frontespizio'));
      }
      continue;
    }
    const persone = leggiPersone(testo);
    const nomi = persone.map((p) => riconosci(p.nome, contesto.autoriNoti) ?? p.nome);
    let personalita = persone.length ? Math.min(...persone.map((p) => p.sicurezza)) : 0;
    if (nomi.some((n) => riconosci(n, contesto.autoriNoti))) personalita = 1.4;
    else if (nomi.some((n) => riconosci(n, contesto.persone)))
      personalita = Math.max(1, personalita) + 0.3;
    voci.push({ riga, persone: nomi, personalita });
  }

  const ipotesi = ordinaIpotesi(voci, contesto, foto);
  const migliore = ipotesi[0];
  const titoli: Fatto<string>[] = [];
  const autori: Fatto<string[]>[] = [];
  const base = foto === 'frontespizio' ? 0.8 : 0.6;
  for (const i of ipotesi) {
    // La distanza dalla prima ipotesi dice quanto la scelta è contesa.
    const quanto = base - Math.min(0.5, 0.6 * ((migliore?.punti ?? 0) - i.punti));
    const testo = i.titolo.map((v) => v.riga.testo).join(' ');
    if (!titoli.some((t) => compatto(t.valore) === compatto(testo))) {
      titoli.push(fatto(testo, quanto, righeDi(i.titolo), 'caratteri-grandi'));
    }
    const nomi = i.autore?.persone ?? [];
    if (i.autore && !autori.some((a) => compatto(a.valore.join()) === compatto(nomi.join()))) {
      const forma = Math.min(1, 0.7 + 0.3 * i.autore.personalita);
      autori.push(fatto(nomi, quanto * forma, righeDi(i.autore.voci), 'nome-di-persona'));
    }
  }

  const sottotitoli = migliore ? sottotitolo(voci, migliore, foto, contesto) : [];
  const usate = new Set([...(migliore?.titolo ?? []), ...(migliore?.autore?.voci ?? [])]);
  const cima = voci[0];
  if (
    cima &&
    migliore &&
    !usate.has(cima) &&
    cima.riga.y < Math.min(...[...usate].map((v) => v.riga.y))
  ) {
    if (cima.riga.testo.split(' ').length <= 4 && lettere(cima.riga.testo) > 4) {
      testate.push(fatto(cima.riga.testo, 0.35, [cima.riga], 'testata'));
    }
  }
  return { righe, crediti, titoli, autori, sottotitoli, editoriIgnoti, testate };
}

const righeDi = (voci: Voce[]) => voci.map((v) => v.riga);

function fatto<T>(valore: T, peso: number, righe: Riga[], regola: string): Fatto<T> {
  const [prima, ...altre] = righe;
  if (!prima) throw new Error(`Nessuna riga per la regola ${regola}.`);
  return { valore, peso, regola, ...posto(prima, ...altre) };
}

/**
 * In copertina nome e cognome dell'autore possono stare su righe diverse, anche ai due lati del
 * titolo: se l'autore è già noto si rimettono insieme prima di unire le righe. `pezzi` dice quali
 * righe formano il nome, che da qui in poi sta tutto nella prima.
 */
function riunisciNome(
  ingresso: RigaIngresso[] | string,
  contesto: Contesto,
): { riunite: RigaIngresso[] | string; pezzi: number[] } {
  if (typeof ingresso === 'string') return { riunite: ingresso, pezzi: [] };
  for (const nome of [...contesto.persone, ...contesto.autoriNoti]) {
    const parole = perConfronto(nome).split(' ');
    const pezzi = parole.map((p) => ingresso.findIndex((r) => perConfronto(r.testo) === p));
    if (parole.length < 2 || pezzi.includes(-1) || new Set(pezzi).size < pezzi.length) continue;
    const riunite = ingresso.map((r, i) => {
      if (i === pezzi[0]) return { ...r, testo: nome };
      return pezzi.includes(i) ? { ...r, testo: '' } : r;
    });
    return { riunite, pezzi };
  }
  return { riunite: ingresso, pezzi: [] };
}

/** La grafia già nota di un nome, se è lo stesso a meno di qualche lettera. */
export function riconosci(nome: string, noti: string[]): string | null {
  const cercato = perConfronto(nome);
  let migliore = { quanto: 0.87, nome: null as string | null };
  for (const noto of noti) {
    const quanto = somiglianza(cercato, perConfronto(noto));
    if (quanto > migliore.quanto) migliore = { quanto, nome: noto };
  }
  return migliore.nome;
}

/**
 * Prova tutte le coppie titolo-autore formate da righe vicine e le ordina. Provarle insieme
 * risolve i casi in cui una riga sola inganna: un titolo che è un nome di persona, un autore
 * scritto più grande del titolo.
 */
function ordinaIpotesi(
  voci: Voce[],
  contesto: Contesto,
  foto: 'copertina' | 'frontespizio',
): Ipotesi[] {
  const massimo = Math.max(...voci.map((v) => v.riga.corpo), 0);
  if (!massimo) return [];
  // Le righe piccole lontano dal gioco non servono e moltiplicano le prove.
  const utili = voci.filter((v) => v.riga.corpo > massimo * 0.3).slice(0, 16);
  const altrove = compatto(contesto.altrove);
  const autori: (Autore | null)[] = [null];
  for (const [i, voce] of utili.entries()) {
    if (voce.personalita) autori.push({ ...voce, voci: [voce] });
    const dopo = utili[i + 1];
    if (!dopo || !vicine(voce.riga, dopo.riga) || proporzione(voce.riga, dopo.riga) < 0.7) continue;
    if (voce.personalita && dopo.personalita) {
      autori.push({
        voci: [voce, dopo],
        persone: [...voce.persone, ...dopo.persone],
        personalita: Math.min(voce.personalita, dopo.personalita),
      });
    }
    // Nome e cognome su due righe.
    const intero = leggiPersona(`${voce.riga.testo} ${dopo.riga.testo}`);
    if (!voce.personalita && !dopo.personalita && intero?.sicurezza === 1) {
      autori.push({ voci: [voce, dopo], persone: [intero.nome], personalita: 0.95 });
    }
  }
  const ipotesi: Ipotesi[] = [];
  for (let i = 0; i < utili.length; i++) {
    for (let n = 1; n <= 5 && i + n <= utili.length; n++) {
      const titolo = utili.slice(i, i + n);
      const testo = titolo.map((v) => v.riga.testo).join(' ');
      if (segni(testo) < 2) continue;
      const puntiTitolo = valutaTitolo(titolo, massimo, altrove, foto);
      for (const autore of autori) {
        if (autore?.voci.some((v) => titolo.includes(v))) continue;
        ipotesi.push({
          titolo,
          autore,
          punti: puntiTitolo + valutaCoppia(titolo, autore, utili, massimo, altrove),
        });
      }
    }
  }
  return ipotesi.sort((a, b) => b.punti - a.punti).slice(0, 12);
}

const proporzione = (a: Riga, b: Riga) => Math.min(a.corpo, b.corpo) / Math.max(a.corpo, b.corpo);
const vicine = (a: Riga, b: Riga) =>
  !a.conPosizione || b.y - (a.y + a.h) < 1.2 * Math.max(a.corpo, b.corpo);

/** Almeno metà della riga più corta sta sopra o sotto l'altra. */
const incolonnate = (a: Riga, b: Riga) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) >= 0.5 * Math.min(a.w, b.w);

function valutaTitolo(titolo: Voce[], massimo: number, altrove: string, foto: string): number {
  const righe = titolo.map((v) => v.riga);
  const testo = righe.map((r) => r.testo).join(' ');
  const grandezza = righe.reduce((t, r) => t + r.corpo, 0) / righe.length / massimo;
  let punti = 0.8 * grandezza - 2 * Math.max(0, 0.6 - grandezza);
  for (const [i, riga] of righe.entries()) {
    const sopra = righe[i - 1];
    if (!sopra) continue;
    punti -= 0.8 * (1 - proporzione(sopra, riga));
    if (!vicine(sopra, riga)) punti -= 0.5;
    if (!incolonnate(sopra, riga)) punti -= 0.5;
    // Le cifre non sono né maiuscole né minuscole.
    const conLettere = lettere(sopra.testo) > 0 && lettere(riga.testo) > 0;
    if (conLettere && tuttoMaiuscolo(sopra.testo) !== tuttoMaiuscolo(riga.testo)) punti -= 0.3;
    // Senza posizioni ogni riga è un'unità a sé, salvo prova contraria.
    const continua = TRONCO.test(sopra.testo) || /^\p{Ll}/u.test(riga.testo);
    if (continua) punti += 0.15;
    else if (/^(?:romanzo|racconti|storia|storie|con|poesie|saggi)\b/i.test(riga.testo))
      punti -= 0.35;
    else if (!riga.conPosizione) punti -= 0.3;
    if (!riga.conPosizione && /^(?:e altr[ie]|ovvero|ossia)\b/i.test(riga.testo)) punti -= 0.5;
  }
  if (TRONCO.test(testo)) punti -= 0.4;
  if (/^\p{Ll}/u.test(testo) && foto === 'frontespizio') punti -= 0.2;
  if (GENERE.test(testo)) punti -= 0.25;
  if (testo.length > 90) punti -= 0.4;
  if (altrove && compatto(testo).length >= 3) {
    const quanto = somiglianzaParziale(compatto(testo), altrove);
    if (quanto >= 0.88) punti += 0.35;
  }
  // Un titolo sta nella metà alta del frontespizio, in copertina può stare ovunque.
  if (foto === 'frontespizio' && righe[0]?.conPosizione && righe[0].y > 0.65) punti -= 0.3;
  if (titolo.length === 1 && (titolo[0]?.personalita ?? 0) > 0) punti -= 0.15;
  return punti;
}

function valutaCoppia(
  titolo: Voce[],
  autore: Autore | null,
  tutte: Voce[],
  massimo: number,
  altrove: string,
): number {
  let punti = 0;
  const primaDelTitolo = titolo[0];
  const primoAutore = autore?.voci[0];
  if (autore && primoAutore && primaDelTitolo) {
    punti += 0.75 * autore.personalita + (0.25 * primoAutore.riga.corpo) / massimo;
    if (primoAutore.riga.y < primaDelTitolo.riga.y) punti += 0.2;
    const nomi = compatto(autore.persone.join(' '));
    if (altrove && somiglianzaParziale(nomi, altrove) >= 0.88) punti += 0.25;
    if (autore.voci.length === 2) punti += 0.05;
  } else {
    punti += 0.3;
  }
  // Una riga grande che resta fuori dice che l'ipotesi non spiega la pagina.
  for (const voce of tutte) {
    if (titolo.includes(voce) || autore?.voci.includes(voce)) continue;
    punti -= 0.45 * (voce.riga.corpo / massimo) ** 2;
  }
  return punti;
}

/**
 * Il titolo insieme alle righe grandi che gli stanno attaccate, se ce ne sono che non si spiegano in
 * altro modo: forse ne è rimasta fuori una parte. Guarda anche le righe che `leggiPagina` scarta e
 * quelle lette con poca sicurezza, che sono il motivo più probabile di un titolo monco.
 */
export function titoloIntero(
  ingresso: RigaIngresso[] | string,
  titolo: Pick<Fatto<string>, 'valore' | 'righe'> | string,
  spiegate: string[],
): Fatto<string> | null {
  const righe = preparaRighe(ingresso, 0.5, true);
  const contiene = (testo: string, riga: Riga) => {
    const nudo = perConfronto(riga.testo);
    return Boolean(nudo) && ` ${perConfronto(testo)} `.includes(` ${nudo} `);
  };
  const sue = righe.filter((r) =>
    typeof titolo === 'string'
      ? contiene(titolo, r)
      : r.indici.some((i) => titolo.righe.includes(i)),
  );
  const [prima, ultima] = [sue[0], sue.at(-1)];
  if (!prima?.conPosizione || !ultima) return null;
  const corpo = sue.reduce((t, r) => t + r.corpo, 0) / sue.length;
  const ancora = (riga: Riga | undefined, vicina: Riga): riga is Riga => {
    if (!riga || riga.corpo < 0.6 * corpo || lettere(riga.testo) < 2) return false;
    const [sopra, sotto] = riga.y < vicina.y ? [riga, vicina] : [vicina, riga];
    if (!vicine(sopra, sotto) || !incolonnate(sopra, sotto)) return false;
    const { testo } = riga;
    const editore = trovaEditore(testo);
    return !(
      spiegate.some((s) => contiene(s, riga)) ||
      PROMOZIONE.test(testo) ||
      GENERE.test(testo) ||
      sembraCredito(testo) ||
      sembraEditore(testo) ||
      (editore?.daSolo && !editore.editore.ambiguo)
    );
  };
  let [da, a] = [righe.indexOf(prima), righe.indexOf(ultima)];
  const lunghezza = a - da;
  for (let r = righe[da - 1]; ancora(r, righe[da] ?? prima); r = righe[da - 1]) da--;
  for (let r = righe[a + 1]; ancora(r, righe[a] ?? ultima); r = righe[a + 1]) a++;
  const intero = righe.slice(da, a + 1);
  const testo = intero.map((r) => r.testo).join(' ');
  if (a - da === lunghezza || testo.length > 90) return null;
  return fatto(testo, 0.5, intero, 'titolo-intero');
}

/** Il blocco subito sotto il titolo, in caratteri più piccoli. */
function sottotitolo(
  voci: Voce[],
  { titolo, autore }: Ipotesi,
  foto: 'copertina' | 'frontespizio',
  contesto: Contesto,
): Fatto<string>[] {
  const ultima = titolo.at(-1);
  if (!ultima) return [];
  const corpo = titolo.reduce((t, v) => t + v.riga.corpo, 0) / titolo.length;
  const blocco: Voce[] = [];
  let sopra = ultima.riga;
  for (const voce of voci.slice(voci.indexOf(ultima) + 1)) {
    if (autore?.voci.includes(voce)) continue;
    const { riga } = voce;
    // In copertina nome e cognome possono stare su due righe attorno al titolo.
    const diAutore = contesto.persone
      .concat(contesto.autoriNoti)
      .some((p) => perConfronto(p).split(' ').includes(perConfronto(riga.testo)));
    if (diAutore || !incolonnate(ultima.riga, riga)) continue;
    const distanza = riga.y - (sopra.y + sopra.h);
    if (riga.conPosizione && distanza > 2.5 * corpo) break;
    if (GENERE.test(riga.testo) || voce.personalita >= 0.8 || lettere(riga.testo) < 5) break;
    if (riga.conPosizione && riga.corpo > 0.93 * corpo) break;
    if (blocco[0] && proporzione(blocco[0].riga, riga) < 0.8) break;
    blocco.push(voce);
    sopra = riga;
    if (blocco.length === 3) break;
  }
  if (!blocco.length) return [];
  const testo = blocco.map((v) => v.riga.testo).join(' ');
  if (
    testo.length > 100 ||
    compatto(titolo.map((v) => v.riga.testo).join('')).includes(compatto(testo))
  )
    return [];
  return [fatto(testo, foto === 'frontespizio' ? 0.65 : 0.5, righeDi(blocco), 'sotto-il-titolo')];
}
