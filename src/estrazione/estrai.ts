import {
  minuscoloDaTitolo,
  perConfronto,
  perConfrontoOcr,
  somiglianza,
  tuttoMaiuscolo,
} from '../dominio/normalizza';
import { annoDellaScheda, type Colophon, type Fatto, leggiColophon } from './colophon';
import type { Credito } from './crediti';
import {
  type CollanaTrovata,
  EDITORI,
  type Editore,
  nomeEditore,
  parolaDelTitolo,
  sembraEditore,
  stessaLinea,
  trovaCollana,
  trovaEditore,
} from './editori';
import { leggiPersone } from './nomi';
import { soloData } from './numeri';
import { leggiPagina, type PaginaLetta, riconosci, titoloIntero } from './pagina';
import { posto, preparaRighe, type Riga } from './righe';
import {
  CAMPI_ESTRATTI,
  type CampoLibro,
  type Candidato,
  type Estrazione,
  type Noti,
  type Pagine,
  type Precompilati,
  type TipoFoto,
} from './tipi';

/** Sotto questo punteggio il campo resta vuoto: meglio vuoto che sbagliato. */
export const SOGLIA = 0.4;
/**
 * Tra le due soglie il campo si compila, ma va segnalato come incerto. Sopra non è "sicuro": nel
 * piano 2 nessuno dei valori sbagliati era sotto questa soglia.
 */
export const SOGLIA_INCERTO = 0.65;

interface Voto<T> extends Fatto<T> {
  foto: TipoFoto;
}

const compatto = (testo: string) => perConfrontoOcr(testo).replaceAll(' ', '');

export function estrai(pagine: Pagine, noti: Noti = {}): Estrazione {
  const righe = {
    copertina: preparaRighe(pagine.copertina ?? [], 0.75, true),
    frontespizio: preparaRighe(pagine.frontespizio ?? [], 0.75, true),
    colophon: preparaRighe(pagine.colophon ?? [], 0.5),
    finito: preparaRighe(pagine.finito ?? [], 0.5),
  };
  const colophon = leggiColophon(righe.colophon);
  const finito = leggiColophon(righe.finito);
  const note: [TipoFoto, Colophon][] = [
    ['colophon', colophon],
    ['finito', finito],
  ];

  const editore = scegliEditore(pagine, righe, colophon, finito, noti);
  const collaneNote = [
    ...(noti.collane ?? []),
    ...(editore.scheda ? collaneDi(editore.scheda) : []),
  ];
  const personeNelColophon = [
    ...note.flatMap(([, c]) => c.copyright.flatMap((x) => autoriDelCopyright(x.intestatario))),
    ...note.flatMap(([, c]) => c.autori.flatMap((a) => a.valore)),
  ];
  const testoDi = (tipo: TipoFoto) => righe[tipo].map((r) => r.testo).join(' ');
  const contesto = (altra: TipoFoto) => ({
    persone: personeNelColophon,
    autoriNoti: noti.autori ?? [],
    altrove: `${testoDi(altra)} ${testoDi('colophon')}`,
    collane: collaneNote,
  });
  const frontespizio = leggiPagina(
    'frontespizio',
    pagine.frontespizio ?? [],
    contesto('copertina'),
  );
  // In copertina autore e titolo si riconoscono meglio sapendo già chi è l'autore.
  const autoreProbabile = frontespizio.autori[0]?.valore ?? [];
  const copertina = leggiPagina('copertina', pagine.copertina ?? [], {
    ...contesto('frontespizio'),
    persone: [...personeNelColophon, ...autoreProbabile],
  });

  const nomi = nomiVisti(Object.values(righe).flat());
  const titolo = combinaTesti(
    [
      ...voti('frontespizio', frontespizio.titoli),
      ...voti('copertina', copertina.titoli),
      ...voti('colophon', colophon.titoli),
    ],
    (t) => titoloLeggibile(t, nomi),
  );
  const titoloScelto = titolo[0]?.valore ?? '';
  // Chi si legge sulle pagine come autore, se si legge.
  const sullePagine = [frontespizio, copertina].flatMap((p) => p.autori[0]?.valore ?? []);
  const autori = combinaPersone(
    [
      ...voti('frontespizio', frontespizio.autori),
      ...voti('copertina', copertina.autori),
      ...voti('colophon', colophon.autori),
      ...voti('colophon', autoriDaCopyright(colophon, sullePagine)),
    ],
    noti.autori ?? [],
  );
  const originali = colophon.titoliOriginali.length ? colophon : finito;

  const estrazione: Estrazione = {
    titolo,
    sottotitolo: combinaTesti(
      [
        ...voti('frontespizio', frontespizio.sottotitoli),
        ...voti('copertina', copertina.sottotitoli),
      ],
      (t) => titoloLeggibile(t, nomi),
    ).filter((c) => !ripete(c.valore, titoloScelto)),
    autori,
    ...crediti(frontespizio, copertina, note),
    editore: editore.candidati,
    ...collana(righe, frontespizio, copertina, note, editore.scheda, noti),
    titoloOriginale: combinaTesti(
      voti(originali === colophon ? 'colophon' : 'finito', originali.titoliOriginali),
      (t) => titoloLeggibile(t, nomi),
    ),
    isbn: combina(
      note.flatMap(([foto, c]) => voti(foto, c.isbn)).concat(isbnDi(righe.copertina)),
      (v) => v.replace(/\D/g, ''),
    ),
  };
  Object.assign(estrazione, edizione(righe, note, frontespizio, editore, estrazione.collana ?? []));
  controllaTitolo(estrazione, pagine, { frontespizio, copertina }, (t) => titoloLeggibile(t, nomi));

  for (const campo of CAMPI_ESTRATTI) if (!estrazione[campo]?.length) delete estrazione[campo];
  return estrazione;
}

/**
 * Se accanto al titolo scelto c'è altro testo grande, il titolo va controllato e la versione
 * completa diventa il primo suggerimento. Non la si sceglie da soli: può essere uno slogan.
 */
function controllaTitolo(
  estrazione: Estrazione,
  pagine: Pagine,
  lette: { frontespizio: PaginaLetta; copertina: PaginaLetta },
  sistema: (testo: string) => string,
): void {
  const [scelto, ...altri] = estrazione.titolo ?? [];
  if (!scelto || scelto.punteggio < SOGLIA) return;
  const { autori, curatori, traduttori, sottotitolo, collana: serie } = estrazione;
  const spiegate = [
    ...[autori, curatori, traduttori].flatMap((c) => c?.[0]?.valore ?? []),
    ...[sottotitolo, serie].flatMap((c) => c?.[0]?.valore ?? []),
  ];
  const interi = (['frontespizio', 'copertina'] as const).flatMap((foto) => {
    const suo = lette[foto].titoli.find((t) => compatto(t.valore) === compatto(scelto.valore));
    const intero = titoloIntero(pagine[foto] ?? [], suo ?? scelto.valore, spiegate);
    if (!intero) return [];
    const { riga, righe, regola } = intero;
    return [{ valore: sistema(intero.valore), prova: { foto, riga, righe, regola } }];
  });
  const nuovi = interi.filter(
    (i, n) => interi.findIndex((x) => compatto(x.valore) === compatto(i.valore)) === n,
  );
  if (!nuovi.length) return;
  const punteggio = Math.min(scelto.punteggio, SOGLIA_INCERTO - 0.05);
  const secondo = arrotonda(punteggio - 0.01);
  estrazione.titolo = [
    { ...scelto, punteggio },
    ...nuovi.map((n) => ({ ...n, punteggio: secondo })),
    ...altri
      .filter((a) => !nuovi.some((n) => compatto(n.valore) === compatto(a.valore)))
      .map((a) => ({ ...a, punteggio: Math.min(a.punteggio, secondo) })),
  ];
}

/** I valori con cui riempire la scheda, e quali di questi vanno controllati con più attenzione. */
export function precompila(estrazione: Estrazione): {
  valori: Precompilati;
  incerti: CampoLibro[];
} {
  const scelti = CAMPI_ESTRATTI.flatMap((campo) => {
    const primo = estrazione[campo]?.[0];
    return primo && primo.punteggio >= SOGLIA ? [{ campo, ...primo }] : [];
  });
  return {
    valori: Object.fromEntries(scelti.map((c) => [c.campo, c.valore])) as Precompilati,
    incerti: scelti.filter((c) => c.punteggio < SOGLIA_INCERTO).map((c) => c.campo),
  };
}

/** Un sottotitolo già contenuto nel titolo, o uguale a meno di qualche lettera, non dice nulla. */
export function ripete(sottotitolo: string, titolo: string): boolean {
  const [s, t] = [compatto(sottotitolo), compatto(titolo)];
  return Boolean(s) && (t.includes(s) || somiglianza(s, t) >= 0.88);
}

const voti = <T>(foto: TipoFoto, fatti: Fatto<T>[]): Voto<T>[] =>
  fatti.map((f) => ({ ...f, foto }));

/**
 * Raggruppa i voti con la stessa chiave. Fonti diverse si rafforzano: due concordi valgono più
 * di una sola molto sicura. Più righe della stessa foto invece contano una volta sola.
 */
function combina<T>(tutti: Voto<T>[], chiave: (valore: T) => string, simili = 1): Candidato<T>[] {
  const gruppi: { chiave: string; voti: Voto<T>[] }[] = [];
  for (const voto of tutti.filter((v) => v.peso > 0).toSorted((a, b) => b.peso - a.peso)) {
    const sua = chiave(voto.valore);
    if (!sua) continue;
    const gruppo = gruppi.find(
      (g) => g.chiave === sua || (simili < 1 && somiglianza(g.chiave, sua) >= simili),
    );
    if (gruppo) gruppo.voti.push(voto);
    else gruppi.push({ chiave: sua, voti: [voto] });
  }
  return gruppi
    .flatMap(({ voti: suoi }) => {
      const primo = suoi[0];
      if (!primo) return [];
      const perFoto = new Map<TipoFoto, number>();
      for (const v of suoi) perFoto.set(v.foto, Math.max(perFoto.get(v.foto) ?? 0, v.peso));
      const dubbio = [...perFoto.values()].reduce((d, p) => d * (1 - p), 1);
      const { foto, riga, righe, regola, valore } = primo;
      const punteggio = arrotonda(Math.min(0.99, 1 - dubbio));
      return [{ valore, punteggio, prova: { foto, riga, righe, regola } }];
    })
    .sort((a, b) => b.punteggio - a.punteggio);
}

const arrotonda = (n: number) => Math.round(n * 1000) / 1000;

/** Come `combina`, ma tra le grafie dello stesso testo tiene quella con più accenti e spazi. */
function combinaTesti(tutti: Voto<string>[], sistema: (t: string) => string): Candidato<string>[] {
  const sistemati = tutti.map((v) => ({ ...v, valore: sistema(v.valore) }));
  return combina(sistemati, compatto, 0.88).map((c) => ({
    ...c,
    valore: grafiaMigliore(
      c.valore,
      sistemati.map((v) => v.valore),
    ),
  }));
}

function combinaPersone(tutti: Voto<string[]>[], noti: string[]): Candidato<string[]>[] {
  const sistemati = tutti.map((v) => ({
    ...v,
    valore: v.valore.map((nome) => riconosci(nome, noti) ?? nome),
    peso: v.valore.some((nome) => riconosci(nome, noti)) ? Math.min(0.95, v.peso + 0.15) : v.peso,
  }));
  const singoli = sistemati.flatMap((v) => v.valore);
  return combina(sistemati, (nomi) => compatto(nomi.join(' ')), 0.85).map((c) => ({
    ...c,
    valore: c.valore.map((nome) => grafiaMigliore(nome, singoli)),
  }));
}

/** L'OCR perde accenti e spazi più spesso di quanto ne inventi. */
function grafiaMigliore(testo: string, altre: string[]): string {
  const ricchezza = (t: string) =>
    (t.normalize('NFD').match(/\p{M}/gu)?.length ?? 0) * 2 +
    (t.match(/ /g)?.length ?? 0) +
    (tuttoMaiuscolo(t) ? -5 : 0);
  const chiave = perConfronto(testo).replaceAll(' ', '');
  return altre
    .filter((t) => perConfronto(t).replaceAll(' ', '') === chiave)
    .reduce((a, b) => (ricchezza(b) > ricchezza(a) ? b : a), testo);
}

/** Parole viste con la maiuscola a metà di una riga in forma mista: nomi propri. */
function nomiVisti(righe: Riga[]): Set<string> {
  const visti = new Set<string>();
  for (const { testo } of righe) {
    if (!/\p{Ll}{3}/u.test(testo) || sembraEditore(testo)) continue;
    for (const m of testo.matchAll(/(?<=\p{Ll}[ '])\p{Lu}\p{Ll}{2,}/gu)) visti.add(m[0]);
  }
  return visti;
}

function titoloLeggibile(testo: string, nomi: Set<string>): string {
  const pulito = testo.replace(/^[\s"«]+(?=[^"»]*$)|(?<=^[^"«]*)[\s"»]+$|[\s,:;–—-]+$/g, '');
  const persone = tuttoMaiuscolo(pulito) ? leggiPersone(pulito) : [];
  if (persone.length === 1 && persone[0]?.sicurezza === 1) return persone[0].nome;
  return minuscoloDaTitolo(pulito, nomi);
}

const EREDI = /\b(?:estate|heirs?|eredi|the late|erben|h[ée]ritiers|herederos)\b/i;

function autoriDelCopyright(intestatario: string): string[] {
  if (sembraEditore(intestatario) || trovaEditore(intestatario)?.quanto === 1) return [];
  if (/traduzion|introduzion|prefazion|postfazion|\bnot[ae]\b/i.test(intestatario)) return [];
  const testo = intestatario
    .replace(/^(?:the )?(?:literary )?(?:estate|heirs) of (?:the late )?/i, '')
    .replace(/^(?:gli )?eredi (?:di )?/i, '')
    .replace(/\s+(?:estate|heirs)$/i, '')
    .split(/,|\s[-–—]\s/)[0];
  return leggiPersone(testo ?? '').map((p) => p.nome);
}

/**
 * Chi firma il ©, se è una persona. Un erede non è l'autore: si propone solo se sulle pagine non si
 * legge nessun altro nome, perché `Estate of ...` nomina a volte l'autore e a volte chi gli succede.
 */
function autoriDaCopyright(colophon: Colophon, sullePagine: string[]): Fatto<string[]>[] {
  const traduttori = new Set(colophon.crediti.flatMap((c) => c.nomi).map(compatto));
  return colophon.copyright.flatMap(({ intestatario, riga, righe }) => {
    const valore = autoriDelCopyright(intestatario);
    if (!valore.length || valore.some((n) => traduttori.has(compatto(n)))) return [];
    const altri = sullePagine.length > 0 && !valore.some((n) => riconosci(n, sullePagine));
    if (altri && EREDI.test(intestatario)) return [];
    return [{ valore, peso: 0.55, riga, righe, regola: 'copyright-persona' }];
  });
}

interface EditoreScelto {
  candidati: Candidato<string>[];
  scheda: Editore | null;
}

const schedaDi = (nome: string | undefined) => EDITORI.find((e) => e.nome === nome) ?? null;

const PESO_EDITORE = { frontespizio: 0.85, copertina: 0.75, colophon: 0.6, finito: 0.3 };

/**
 * Vince il nome sul frontespizio: il © può essere del gruppo, o di chi ha ceduto i diritti.
 * L'ISBN conferma un editore già trovato e non ne propone mai uno.
 */
function scegliEditore(
  pagine: Pagine,
  righe: Record<TipoFoto, Riga[]>,
  colophon: Colophon,
  finito: Colophon,
  noti: Noti,
): EditoreScelto {
  const isbn = (colophon.isbn[0] ?? finito.isbn[0])?.valore.replace(/\D/g, '') ?? '';
  const tutti: Voto<string>[] = [];
  for (const foto of ['frontespizio', 'copertina', 'colophon', 'finito'] as const) {
    const massimo = Math.max(0, ...righe[foto].map((r) => r.corpo));
    const suPagina = foto === 'frontespizio' || foto === 'copertina';
    for (const r of righe[foto]) {
      const nominato = trovaEditore(r.testo);
      const nelTitolo = suPagina && nominato && parolaDelTitolo(nominato, r, massimo);
      const trovato = nelTitolo ? null : nominato;
      const conosciuto = noti.editori?.find((e) => {
        const parola = perConfronto(e);
        return parola.length > 2 && ` ${perConfronto(r.testo)} `.includes(` ${parola} `);
      });
      const nome = trovato?.editore.nome ?? conosciuto;
      if (!nome) continue;
      let peso = PESO_EDITORE[foto];
      if (foto === 'colophon' || foto === 'finito') {
        // Nel colophon contano il © e il sito; il resto può parlare di chiunque.
        if (/©|\(c\)|copyright/i.test(r.testo)) peso = 0.6;
        else if (/licenza|per conto|pubblicato (?:da|per)|^per |distribu/i.test(r.testo))
          peso = 0.2;
        else peso = 0.4;
      } else if (trovato && !trovato.daSolo) peso -= 0.3;
      if (trovato) peso *= trovato.quanto;
      if (conosciuto) peso = Math.min(0.95, peso + 0.1);
      const prefisso = trovato?.editore.isbn?.replace(/\D/g, '');
      const conferma = prefisso && (isbn.startsWith(prefisso) || `978${isbn}`.startsWith(prefisso));
      if (conferma) peso = Math.min(0.95, peso + 0.1);
      tutti.push({ valore: nome, peso, foto, ...posto(r), regola: 'editore-noto' });
    }
  }
  for (const c of colophon.copyright) {
    if (trovaEditore(c.intestatario) || !sembraEditore(c.intestatario)) continue;
    const nome = nomeEditore(c.intestatario);
    // Una società senza altro indizio può essere l'agenzia o il gruppo.
    const dichiarato = /\b(?:edizioni|editore|editori|editrice)\b/i.test(c.intestatario);
    const peso = dichiarato ? 0.6 : 0.38;
    const { riga, righe: usate } = c;
    tutti.push({
      valore: nome,
      peso,
      foto: 'colophon',
      riga,
      righe: usate,
      regola: 'copyright-editore',
    });
  }
  // L'editore fuori elenco si cerca nelle pagine solo con le regole generali.
  const vuoto = {
    persone: [],
    autoriNoti: noti.autori ?? [],
    altrove: '',
    collane: noti.collane ?? [],
  };
  for (const foto of ['frontespizio', 'copertina'] as const) {
    const pagina = leggiPagina(foto, pagine[foto] ?? [], vuoto);
    const suoi =
      foto === 'frontespizio'
        ? pagina.editoriIgnoti
        : pagina.editoriIgnoti.map((e) => ({ ...e, peso: 0.5 }));
    tutti.push(...voti(foto, suoi));
  }
  const candidati = combina(
    tutti,
    (v) =>
      compatto(v.replace(/\b(?:edizioni|editore|editrice|editori|casa)\b/gi, '')) || compatto(v),
    0.88,
  );
  // Un marchio nominato sulle pagine vince sul gruppo, che compare quasi sempre accanto.
  const primo = candidati[0];
  const marchio = candidati.find(
    (c) =>
      schedaDi(c.valore)?.gruppo === primo?.valore &&
      tutti.some((v) => v.valore === c.valore && /copertina|frontespizio/.test(v.foto)),
  );
  if (primo && marchio) {
    candidati.splice(candidati.indexOf(marchio), 1);
    candidati.unshift({ ...marchio, punteggio: primo.punteggio });
    primo.punteggio = Math.min(primo.punteggio, SOGLIA - 0.05);
  }
  return { candidati, scheda: schedaDi(candidati[0]?.valore) };
}

const collaneDi = (editore: Editore) =>
  Object.entries(editore.collane).flatMap(([n, v]) => [n, ...v]);

function crediti(
  frontespizio: PaginaLetta,
  copertina: PaginaLetta,
  note: [TipoFoto, Colophon][],
): Pick<Estrazione, 'traduttori' | 'curatori'> {
  const fonti: [TipoFoto, Credito[], number][] = [
    ['frontespizio', frontespizio.crediti, 0.88],
    ['copertina', copertina.crediti, 0.8],
    ...note.map(([foto, c]): [TipoFoto, Credito[], number] => [foto, c.crediti, 0.85]),
  ];
  const di = (ruolo: 'traduttori' | 'curatori') =>
    combinaPersone(
      fonti.flatMap(([foto, elenco, peso]) =>
        elenco
          .filter((c) => c.ruoli.includes(ruolo))
          .map((c) => ({
            valore: c.nomi,
            peso: c.secondario ? 0.3 : peso,
            foto,
            ...posto(...c.frase.righe),
            regola: ruolo === 'traduttori' ? 'traduzione-di' : 'a-cura-di',
          })),
      ),
      [],
    );
  return { traduttori: di('traduttori'), curatori: di('curatori') };
}

function collana(
  righe: Record<TipoFoto, Riga[]>,
  frontespizio: PaginaLetta,
  copertina: PaginaLetta,
  note: [TipoFoto, Colophon][],
  editore: Editore | null,
  noti: Noti,
): Pick<Estrazione, 'collana' | 'numeroCollana'> {
  const tutti: Voto<CollanaTrovata>[] = [];
  const canonica = (nome: string): string | null => {
    const nota = editore && trovaCollana(nome, editore)?.nome;
    return nota || riconosci(nome, noti.collane ?? []);
  };
  for (const [foto, pagina] of [
    ['frontespizio', frontespizio],
    ['copertina', copertina],
  ] as const) {
    // Una collana può andare a capo (`UNIVERSALE / ECONOMICA`): si cercano anche coppie di righe.
    for (const [i, r] of righe[foto].entries()) {
      const dopo = righe[foto][i + 1];
      const prove = [r.testo, ...(dopo ? [`${r.testo} ${dopo.testo}`] : [])];
      const intera = editore && prove[1] ? trovaCollana(prove[1], editore)?.nome : undefined;
      for (const [n, testo] of prove.entries()) {
        const trovata = editore && trovaCollana(testo, editore);
        const nota = noti.collane?.find((c) => perConfronto(testo) === perConfronto(c));
        const valore = trovata ?? (nota ? { nome: nota, numero: null } : null);
        if (!valore) continue;
        // `OSCAR` è solo l'inizio se sotto c'è `CLASSICI`.
        if (n === 0 && intera?.startsWith(`${valore.nome} `)) continue;
        // Il nome può comparire per caso dentro il titolo: conta di più se è quasi tutta la riga.
        const quota = compatto(valore.nome).length / Math.max(1, compatto(testo).length);
        const peso = (quota > 0.5 ? 0.8 : 0.45) - n * 0.02;
        const usate = posto(r, ...(n && dopo ? [dopo] : []));
        tutti.push({ valore, peso, foto, ...usate, regola: 'collana-nota' });
      }
    }
    // Una testata uguale in copertina e frontespizio è una collana anche se non è nell'elenco.
    for (const t of pagina.testate) {
      const altra = foto === 'copertina' ? frontespizio.testate : copertina.testate;
      const conferma = altra.some((a) => compatto(a.valore) === compatto(t.valore));
      const nome = maiuscolaIniziale(minuscoloDaTitolo(t.valore));
      tutti.push({ ...t, valore: { nome, numero: null }, peso: conferma ? 0.4 : 0.2, foto });
    }
  }
  for (const [foto, c] of note) {
    for (const { valore, ...resto } of c.collane) {
      tutti.push({
        ...resto,
        foto,
        valore: { ...valore, nome: canonica(valore.nome) ?? valore.nome },
      });
    }
    const datate = c.edizioni.filter((e) => e.valore.collana);
    const recente = Math.max(...datate.map((e) => e.valore.anno ?? 0));
    for (const e of datate) {
      const nome = e.valore.collana ?? '';
      const nota = canonica(nome);
      if (!nota && trovaEditore(nome)?.daSolo) continue;
      // Senza data, o con una più vecchia, è la collana di un'edizione precedente.
      const attuale = e.valore.anno !== null && e.valore.anno === recente;
      const peso = attuale ? 0.75 : 0.25;
      tutti.push({
        valore: { nome: nota ?? nome, numero: null },
        peso,
        foto,
        riga: e.riga,
        righe: e.righe,
        regola: 'edizione-nella-collana',
      });
    }
    // `Tredicesima edizione BUR Classici moderni: maggio 2025`
    if (editore) {
      for (const r of righe[foto]) {
        const trovata = /edizione|ristampa/i.test(r.testo) && trovaCollana(r.testo, editore);
        const gia = c.edizioni.some((e) => e.riga === r.indice);
        if (trovata && !gia && trovata.nome.length > 5) {
          tutti.push({
            valore: { ...trovata, numero: null },
            peso: 0.6,
            foto,
            ...posto(r),
            regola: 'collana-della-tiratura',
          });
        }
      }
    }
  }
  const collane = combina(tutti, (v) => compatto(v.nome), 0.9);
  const prima = collane[0];
  const numeri = tutti.flatMap((v) =>
    v.valore.numero && prima && v.valore.nome === prima.valore.nome
      ? [{ ...v, valore: v.valore.numero }]
      : [],
  );
  return {
    collana: collane.map((c) => ({ ...c, valore: c.valore.nome })),
    numeroCollana: combina(numeri, (v) => v),
  };
}

const maiuscolaIniziale = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function edizione(
  righe: Record<TipoFoto, Riga[]>,
  note: [TipoFoto, Colophon][],
  frontespizio: PaginaLetta,
  editore: EditoreScelto,
  collane: Candidato<string>[],
): Estrazione {
  const edizioni = note.flatMap(([foto, c]) => voti(foto, c.edizioni));
  const tirature = note.flatMap(([foto, c]) => voti(foto, c.tirature));
  const nome = editore.candidati[0]?.valore ?? '';

  // Il © vale come prima edizione solo se è intestato all'editore del libro.
  const copyright = note.flatMap(([foto, c]) =>
    c.copyright.flatMap(({ anni, intestatario, riga, righe: usate }): Voto<number>[] => {
      if (!anni.length || !nome) return [];
      const quale = trovaEditore(intestatario)?.editore;
      const stesso = editore.scheda
        ? quale?.nome === nome
        : !quale && stessoNome(nomeEditore(intestatario), nome);
      const gruppo = quale !== undefined && quale.nome === editore.scheda?.gruppo;
      if (!stesso && !gruppo) return [];
      const peso = stesso ? 0.8 : 0.3;
      return [
        {
          valore: Math.min(...anni),
          peso,
          foto,
          riga,
          righe: usate,
          regola: 'copyright-editore',
        },
      ];
    }),
  );
  const datate = edizioni.flatMap((e): Voto<number>[] =>
    e.valore.anno === null || (e.valore.genere === 'nuova' && edizioni.length > 1)
      ? []
      : [{ ...e, valore: e.valore.anno }],
  );
  const scheda = note.flatMap(([foto, c]) => {
    const anno = c && annoDellaScheda(righe[foto]);
    return anno ? [{ ...anno, foto }] : [];
  });

  // La più vecchia vince, anche se un'altra è più sicura: è la definizione del campo.
  // Una `Prima edizione` di cui non si legge la data potrebbe essere la più vecchia.
  const senzaData = edizioni.some((e) => e.valore.genere === 'prima' && e.valore.anno === null);
  const prime = combina([...datate, ...copyright, ...scheda], String).map((c) => ({
    ...c,
    punteggio: senzaData ? Math.min(c.punteggio, 0.55) : c.punteggio,
  }));
  const credibili = prime.filter((c) => c.punteggio >= SOGLIA).sort((a, b) => a.valore - b.valore);
  const annoPrimaEdizione = credibili[0]
    ? [
        credibili[0],
        ...prime
          .filter((c) => c !== credibili[0])
          .map((c) => ({ ...c, punteggio: arrotonda(Math.min(c.punteggio, SOGLIA - 0.05)) })),
      ]
    : prime;

  // L'edizione in mano è l'ultima elencata, purché sia della collana del libro.
  const attuale =
    collane[0]?.punteggio && collane[0].punteggio >= SOGLIA ? collane[0].valore : null;
  const recente = Math.max(0, ...edizioni.map((e) => e.valore.anno ?? 0));
  const inMano = edizioni.flatMap((e) => {
    const { anno, collana } = e.valore;
    if (anno === null) return [];
    const altra =
      attuale !== null &&
      collana !== null &&
      !trovaEditore(collana)?.daSolo &&
      !stessaCollana(collana, attuale, editore.scheda);
    // Una collana ribattezzata è la stessa edizione, ma resta da controllare.
    const linea = altra && editore.scheda !== null && stessaLinea(collana, attuale, editore.scheda);
    if (anno < recente || (altra && !linea)) return [{ ...e, anno, peso: 0.3 }];
    return [{ ...e, anno, peso: linea ? Math.min(e.peso, 0.5) : e.peso }];
  });
  // `Milano 1987` sotto il nome dell'editore, com'era d'uso nei libri vecchi.
  const inFondo = frontespizio.righe
    .filter((r) => !r.conPosizione || r.y > 0.6)
    .flatMap((r): Voto<number>[] => {
      const anno = soloData(r.testo.replace(/[\p{L}' ]+[,\s-]+(?=\d{4}$)/u, ''));
      if (!anno || !/^[\p{L}' ,-]*\d{4}$/u.test(r.testo)) return [];
      return [
        {
          valore: anno.anno,
          peso: 0.5,
          foto: 'frontespizio',
          ...posto(r),
          regola: 'anno-frontespizio',
        },
      ];
    });
  const annoEdizione = combina(
    [
      ...inMano.map((e) => ({ ...e, valore: e.anno })),
      ...scheda,
      ...(edizioni.length ? [] : inFondo),
    ],
    String,
  );

  // Tra più tirature elencate vale l'ultima.
  const numerate = tirature
    .filter((t) => t.valore.numero !== null)
    .sort((a, b) => (b.valore.numero ?? 0) - (a.valore.numero ?? 0));
  const massima = numerate.find((t) => t.valore.certo) ?? numerate[0];
  const pesoTiratura = (t: Voto<Colophon['tirature'][number]['valore']>) =>
    !t.valore.certo ? 0.35 : t === massima ? t.peso : 0.3;
  const ristampa = combina(
    numerate.map((t) => ({ ...t, valore: t.valore.numero ?? 0, peso: pesoTiratura(t) })),
    String,
  );
  const annoStampa = combina(
    [
      ...tirature.flatMap((t): Voto<number>[] =>
        t.valore.anno === null
          ? []
          : [{ ...t, valore: t.valore.anno, peso: t === massima || !massima ? t.peso : 0.3 }],
      ),
      ...note.flatMap(([foto, c]) => voti(foto, c.finito)),
    ],
    String,
  );

  // `Prima edizione` descrive la copia solo se non risultano tirature successive.
  const dette = numerate.flatMap((t): Voto<string>[] =>
    t.valore.etichetta ? [{ ...t, valore: t.valore.etichetta, peso: pesoTiratura(t) }] : [],
  );
  const conTirature = numerate.some(
    (t) => (t.valore.numero ?? 0) > 1 || t.regola !== 'sequenza-tirature',
  );
  const proprie = inMano.flatMap((e): Voto<string>[] => {
    const { genere, etichetta } = e.valore;
    if (!etichetta || (genere === 'prima' && conTirature)) return [];
    return [{ ...e, valore: etichetta }];
  });
  return {
    annoPrimaEdizione,
    annoEdizione,
    edizione: combina([...dette, ...proprie], perConfronto),
    ristampa,
    annoStampa,
  };
}

function stessoNome(a: string, b: string): boolean {
  const nudo = (t: string) =>
    compatto(t.replace(/\b(?:edizioni|editore|editrice|editori|casa|libri)\b/gi, '')) ||
    compatto(t);
  return somiglianza(nudo(a), nudo(b)) >= 0.85;
}

function stessaCollana(a: string, b: string, editore: Editore | null): boolean {
  const nota = editore && trovaCollana(a, editore)?.nome;
  return nota === b || somiglianza(compatto(a), compatto(b)) >= 0.85;
}

function isbnDi(righe: Riga[]): Voto<string>[] {
  return leggiColophon(righe).isbn.map((f) => ({ ...f, foto: 'copertina' }));
}
