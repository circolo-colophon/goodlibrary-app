// Copia di sicurezza dell'intera repository dei dati: tutti i rami e la cronologia in un solo file.
//
//   npm run copia                 una copia adesso; non viene mai cancellata da sola
//   npm run copia -- --va-bene    una copia segnata «da controllare» è giusta così
//   npm run copia:prova           apre l'ultima copia e dice che cosa contiene
//
// `--automatica` è ciò che lancia il Mac ogni ora: vedi `installa.mjs`, che copia questo file fuori
// dalla Scrivania, dove macOS non lascia entrare i programmi automatici. Per questo sta tutto qui e
// usa solo Node e git. Non stampa mai titoli o nomi, e non vede nessuna chiave: l'accesso a GitHub è
// quello che git ha già su questo computer.
import { spawn } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import {
  chmod,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ORIGINE = 'https://github.com/circolo-colophon/goodlibrary.git';
const CARTELLA = join(homedir(), 'GoodLibrary-copie');
/** Solo qui dentro si cancella qualcosa. Ciò che sta fuori lo ha voluto una persona, e resta. */
const AUTOMATICHE = 'automatiche';
const RAMO = 'main';

export const OGNI_GIORNI = 7;
export const TROPPI_GIORNI = 15;
const SETTIMANALI = 8;
/** Una copia con meno di questa parte dei libri di prima è sospetta. */
const PARTE_MINIMA = 0.8;

const NOME = /^goodlibrary-(\d{4})-(\d\d)-(\d\d)-(\d\d)(\d\d)(-da-controllare)?\.bundle$/;
const TEMPORANEA = '.in-corso-';
const DIECI_MINUTI = 600_000;
const GIORNO = 86_400_000;

/** Un problema da raccontare a chi usa il Mac. `motivo` serve a non ripeterlo a ogni giro. */
export class ErroreCopia extends Error {
  constructor(motivo, messaggio) {
    super(messaggio);
    this.motivo = motivo;
  }
}

// Git

/** Un indirizzo può contenere un accesso, se git è configurato così: nei messaggi non deve uscire. */
const senzaChiavi = (testo) =>
  testo.replace(/:\/\/[^@/\s]*@/g, '://').replace(/\b(github_pat_|gh[a-z]_)\w+/g, '***');

function interpreta(testo) {
  if (/resolve host|connect|timed out|network|unreachable|SSL|RPC failed|early EOF/i.test(testo)) {
    return new ErroreCopia('rete', 'GitHub non è raggiungibile.');
  }
  if (
    /authentication|could not read (username|password)|terminal prompts|\b40[13]\b/i.test(testo)
  ) {
    return new ErroreCopia('accesso', 'GitHub non riconosce più l’accesso di questo Mac.');
  }
  if (/repository .*not found|\b404\b|does not (appear to be|exist)/i.test(testo)) {
    return new ErroreCopia('non-visibile', 'La repository dei dati non c’è più, o non si vede.');
  }
  if (/no space left/i.test(testo)) return new ErroreCopia('spazio', 'Il disco è pieno.');
  return new ErroreCopia('git', 'Git ha dato un errore inatteso.');
}

function git(argomenti, { cwd, ammessi = [0] } = {}) {
  return new Promise((risolvi, rifiuta) => {
    const processo = spawn('git', argomenti, {
      cwd,
      // Senza terminale non c'è nessuno a cui chiedere una password: meglio un errore subito.
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' },
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: DIECI_MINUTI,
    });
    let [uscita, errori] = ['', ''];
    processo.stdout.on('data', (parte) => {
      uscita += parte;
    });
    processo.stderr.on('data', (parte) => {
      errori += parte;
    });
    processo.on('error', () => rifiuta(new ErroreCopia('git', 'Su questo Mac non trovo git.')));
    processo.on('close', (codice, segnale) => {
      if (ammessi.includes(codice)) return risolvi({ codice, uscita });
      const errore = segnale
        ? new ErroreCopia('rete', 'GitHub ci ha messo troppo tempo.')
        : interpreta(errori);
      errore.dettagli = senzaChiavi(errori).trim().split('\n').at(-1);
      rifiuta(errore);
    });
  });
}

const rami = async (repository) =>
  (await git(['for-each-ref', '--format=%(refname) %(objectname)'], { cwd: repository })).uscita;

/** Quanto contiene il ramo dei dati, solo in numeri. `null` se il ramo non c'è. */
async function conta(repository) {
  const ramo = `refs/heads/${RAMO}`;
  const esiste = await git(['rev-parse', '--verify', '--quiet', ramo], {
    cwd: repository,
    ammessi: [0, 1],
  });
  if (esiste.codice) return null;
  const { uscita } = await git(['ls-tree', '-r', '-z', '--name-only', ramo], { cwd: repository });
  const file = uscita.split('\0');
  const quanti = (modello) => file.filter((nome) => modello.test(nome)).length;
  const data = await git(['log', '-1', '--format=%cI', ramo], { cwd: repository });
  return {
    commit: esiste.uscita.trim(),
    ultimaModifica: new Date(data.uscita.trim()),
    libri: quanti(/^libri\/.+\.json$/),
    letture: quanti(/^letture\/.+\.json$/),
    citazioni: quanti(/^citazioni\/.+\.json$/),
    copertine: quanti(/^copertine\/.+\.jpg$/),
    persone: quanti(/^utenti\/.+\.json$/),
  };
}

// La cartella delle copie

/**
 * Dentro ci sono anche i dati degli amici: la legge solo il mio utente, e non deve stare dove il Mac
 * o un altro programma la manderebbe in rete.
 */
export async function preparaCartella(cartella, casa = homedir()) {
  await mkdir(cartella, { recursive: true, mode: 0o700 });
  const vera = realpathSync(cartella);
  const [dentro] = relative(realpathSync(casa), vera).split(sep);
  // Scrivania e Documenti possono finire in iCloud da un momento all'altro, con un'impostazione.
  const inRete = /\/Library\/(Mobile Documents|CloudStorage)(\/|$)/.test(vera);
  if (inRete || ['Desktop', 'Documents'].includes(dentro)) {
    throw new ErroreCopia('icloud', 'La cartella delle copie finirebbe in iCloud: spostala.');
  }
  if ((await stat(cartella)).uid !== process.getuid()) {
    throw new ErroreCopia('permessi', 'La cartella delle copie è di un altro utente.');
  }
  await chmod(cartella, 0o700);
  for (const voce of await readdir(cartella, { withFileTypes: true })) {
    const percorso = join(cartella, voce.name);
    if (voce.isFile() && NOME.test(voce.name)) await chmod(percorso, 0o600);
    // Rimasta da una copia interrotta, per esempio spegnendo il Mac.
    if (voce.isDirectory() && voce.name.startsWith(TEMPORANEA)) {
      if (Date.now() - (await stat(percorso)).mtimeMs > GIORNO) {
        await rm(percorso, { recursive: true });
      }
    }
  }
}

function leggiNome(nome) {
  const parti = NOME.exec(nome);
  if (!parti) return null;
  const [anno, mese, giorno, ore, minuti] = parti.slice(1, 6).map(Number);
  const quando = new Date(anno, mese - 1, giorno, ore, minuti);
  return { nome, quando, mese: `${parti[1]}-${parti[2]}`, sospetta: Boolean(parti[6]) };
}

/** Le copie riuscite di una cartella, dalla più recente. Hanno questo nome solo dopo i controlli. */
async function elenca(cartella) {
  const nomi = existsSync(cartella) ? await readdir(cartella) : [];
  return nomi
    .flatMap((nome) => leggiNome(nome) ?? [])
    .map((copia) => ({ ...copia, percorso: join(cartella, copia.nome) }))
    .sort((a, b) => b.quando - a.quando || (a.nome < b.nome ? 1 : -1));
}

/** Tutte, sia quelle fatte a mano sia quelle automatiche. */
const tutte = async (cartella) =>
  [...(await elenca(cartella)), ...(await elenca(join(cartella, AUTOMATICHE)))].sort(
    (a, b) => b.quando - a.quando,
  );

/** Giorni di calendario: una copia di lunedì alle 12:31 ne ha 7 il lunedì dopo, a qualsiasi ora. */
export function giorniDa(quando, adesso) {
  const mezzogiorno = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((mezzogiorno(adesso) - mezzogiorno(quando)) / GIORNO);
}

/** Restano le ultime 8 e la prima di ogni mese. Una da controllare non si tocca. */
export function daTogliere(nomi) {
  const copie = nomi.flatMap((nome) => leggiNome(nome) ?? []).filter((copia) => !copia.sospetta);
  copie.sort((a, b) => b.quando - a.quando);
  const prime = new Map(copie.map((copia) => [copia.mese, copia.nome]));
  return copie
    .slice(SETTIMANALI)
    .flatMap(({ nome, mese }) => (prime.get(mese) === nome ? [] : [nome]));
}

const dueCifre = (n) => String(n).padStart(2, '0');
const nomeDi = (d, sospetta) =>
  `goodlibrary-${d.getFullYear()}-${dueCifre(d.getMonth() + 1)}-${dueCifre(d.getDate())}-` +
  `${dueCifre(d.getHours())}${dueCifre(d.getMinutes())}${sospetta ? '-da-controllare' : ''}.bundle`;

// La copia

/**
 * L'ultima copia buona che si apre, per il confronto. Una rovinata sul disco non deve impedire di
 * farne di nuove: si salta, e si dice quale.
 */
async function apriUltima(copie, lavoro) {
  const rovinate = [];
  for (const { nome, percorso } of copie) {
    const aperta = join(lavoro, `prima-${rovinate.length}.git`);
    try {
      await git(['clone', '--quiet', '--mirror', percorso, aperta]);
      return { era: await conta(aperta), rovinate };
    } catch {
      rovinate.push(nome);
    }
  }
  return { era: null, rovinate };
}

/** Che cosa c'è di strano rispetto all'ultima copia buona; `null` se niente. */
async function confronta(nuova, dopo, era) {
  if (!dopo) return `Nella repository manca il ramo «${RAMO}».`;
  if (!era) return null;
  if (dopo.libri < era.libri * PARTE_MINIMA) {
    return `Ci sono ${dopo.libri} libri, nella copia di prima erano ${era.libri}.`;
  }
  const { codice } = await git(['merge-base', '--is-ancestor', era.commit, dopo.commit], {
    cwd: nuova,
    // 128: quel commit non esiste più.
    ammessi: [0, 1, 128],
  });
  return codice
    ? 'La cronologia è stata riscritta: manca ciò che c’era nella copia di prima.'
    : null;
}

/**
 * Scarica, chiude in un file, riapre il file e controlla che ci sia tutto. Solo allora la copia prende
 * il suo nome: una interrotta a metà non si può scambiare per buona.
 */
export async function faiCopia({
  origine = ORIGINE,
  cartella = CARTELLA,
  automatica = false,
  adesso = new Date(),
} = {}) {
  await preparaCartella(cartella);
  const destinazione = automatica ? join(cartella, AUTOMATICHE) : cartella;
  if (automatica) await preparaCartella(destinazione);
  const buone = (await tutte(cartella)).filter((copia) => !copia.sospetta);
  const lavoro = await mkdtemp(join(cartella, TEMPORANEA));
  try {
    const [nuova, riaperta] = [join(lavoro, 'nuova.git'), join(lavoro, 'riaperta.git')];
    const file = join(lavoro, 'copia.bundle');
    await git(['clone', '--quiet', '--mirror', origine, nuova]);
    await git(['bundle', 'create', '--quiet', file, '--all'], { cwd: nuova });
    await git(['bundle', 'verify', '--quiet', file], { cwd: nuova });
    await git(['clone', '--quiet', '--mirror', file, riaperta]);
    await git(['fsck', '--full', '--no-progress'], { cwd: riaperta });
    if ((await rami(nuova)) !== (await rami(riaperta))) {
      throw new ErroreCopia('git', 'La copia, riaperta, non è uguale all’originale.');
    }
    const contenuto = await conta(riaperta);
    const { era, rovinate } = await apriUltima(buone, lavoro);
    const strano = await confronta(nuova, contenuto, era);
    const nome = nomeDi(adesso, Boolean(strano));
    const percorso = join(destinazione, nome);
    if (existsSync(percorso)) throw new ErroreCopia('nome', 'C’è già una copia di questo minuto.');
    await chmod(file, 0o600);
    await rename(file, percorso);
    const tolte =
      automatica && !strano && !rovinate.length ? daTogliere(await readdir(destinazione)) : [];
    for (const vecchia of tolte) await rm(join(destinazione, vecchia));
    return { percorso, contenuto, strano, rovinate, tolte: tolte.length };
  } finally {
    await rm(lavoro, { recursive: true, force: true });
  }
}

/** Toglie il segno «da controllare»: da qui in poi si confronta con questa. */
export async function vaBene(cartella = CARTELLA) {
  const sospette = (await tutte(cartella)).filter((copia) => copia.sospetta);
  for (const { percorso } of sospette) {
    const buono = percorso.replace('-da-controllare', '');
    if (existsSync(buono)) throw new ErroreCopia('nome', 'C’è già una copia con quel nome.');
    await rename(percorso, buono);
  }
  return sospette.length;
}

/** Apre l'ultima copia in una cartella temporanea e la controlla. */
export async function provaCopia({ cartella = CARTELLA, adesso = new Date() } = {}) {
  const [ultima] = await tutte(cartella);
  if (!ultima) return null;
  const lavoro = await mkdtemp(join(cartella, TEMPORANEA));
  try {
    const aperta = join(lavoro, 'aperta.git');
    await git(['clone', '--quiet', '--mirror', ultima.percorso, aperta]);
    await git(['fsck', '--full', '--no-progress'], { cwd: aperta });
    return {
      ...ultima,
      giorni: giorniDa(ultima.quando, adesso),
      contenuto: await conta(aperta),
      quante: (await tutte(cartella)).length,
    };
  } finally {
    await rm(lavoro, { recursive: true, force: true });
  }
}

// Il giro automatico

function notifica(titolo, testo) {
  // I testi passano come argomenti: dentro lo script nessuna virgoletta può fare danni.
  const suono = titolo === 'GoodLibrary' ? '' : ' sound name "Basso"';
  const script = [
    'on run {titolo, testo}',
    `display notification testo with title titolo${suono}`,
    'end run',
  ];
  return new Promise((risolvi) => {
    const argomenti = [...script.flatMap((riga) => ['-e', riga]), titolo, testo];
    const processo = spawn('/usr/bin/osascript', argomenti, { stdio: 'ignore' });
    processo.on('error', () => risolvi(false));
    processo.on('close', (codice) => risolvi(codice === 0));
  });
}

export const giornoDi = (d) =>
  `${d.getFullYear()}-${dueCifre(d.getMonth() + 1)}-${dueCifre(d.getDate())}`;
const giorniFa = (n) => (n === 0 ? 'di oggi' : n === 1 ? 'di ieri' : `di ${n} giorni fa`);

/**
 * Lo chiama il Mac ogni ora e a ogni accesso: quasi sempre non c'è nulla da fare. Lo stesso problema
 * si segnala una volta al giorno. Restituisce `false` se qualcosa non va.
 */
export async function giroAutomatico({
  origine = ORIGINE,
  cartella = CARTELLA,
  stato,
  adesso = new Date(),
  avvisa = notifica,
  scrivi = (riga) => console.log(riga),
  attendi = (ms) => new Promise((fatto) => setTimeout(fatto, ms)),
}) {
  const noto = await readFile(stato, 'utf8')
    .then(JSON.parse)
    .catch(() => ({}));
  const detti = noto.detti ?? {};
  const conserva = (nuovo) => writeFile(stato, `${JSON.stringify(nuovo)}\n`, { mode: 0o600 });
  const di = async (motivo, titolo, testo) => {
    if (detti[motivo] === giornoDi(adesso)) return;
    detti[motivo] = giornoDi(adesso);
    // Il giorno si annota solo se la notifica è partita: altrimenti si riprova tra un'ora.
    if (await avvisa(titolo, testo)) await conserva({ ...noto, detti });
    else scrivi(`${adesso.toISOString()} la notifica non è partita (${motivo})`);
  };

  let problema = null;
  try {
    await preparaCartella(cartella);
    const [ultima] = await elenca(join(cartella, AUTOMATICHE));
    // Una data nel futuro viene da un orologio sbagliato: non deve fermare le copie.
    const eta = ultima ? giorniDa(ultima.quando, adesso) : null;
    if (eta === null || eta < 0 || eta >= OGNI_GIORNI) {
      const esito = await riprovando(
        () => faiCopia({ origine, cartella, automatica: true, adesso }),
        attendi,
      );
      scrivi(`${adesso.toISOString()} copia riuscita, ${esito.contenuto?.libri ?? 0} libri`);
      if (esito.strano) {
        scrivi(`${adesso.toISOString()} da controllare: ${esito.strano}`);
        delete detti.sospetta;
        const testo = `${esito.strano} La copia c’è, e nessuna di prima è stata tolta.`;
        await di('sospetta', 'GoodLibrary: copia da controllare', testo);
      } else if (!noto.iniziata) {
        const testo = `La prima copia automatica è riuscita: ${esito.contenuto.libri} libri.`;
        await di('inizio', 'GoodLibrary', testo);
      } else if (noto.fallita) {
        await di('ripresa', 'GoodLibrary', 'La copia di sicurezza ora è riuscita.');
      }
      if (esito.rovinate.length) {
        scrivi(`${adesso.toISOString()} non si aprono più: ${esito.rovinate.join(', ')}`);
        const testo = `Non si apre più ${esito.rovinate[0]}. Quella nuova è riuscita.`;
        await di('rovinata', 'GoodLibrary: una copia vecchia è rovinata', testo);
      }
      await conserva({ iniziata: true, detti: { ...detti, copia: undefined } });
    }
  } catch (errore) {
    problema =
      errore instanceof ErroreCopia ? errore : new ErroreCopia('interno', 'Errore inatteso.');
    const dettagli = problema.dettagli ?? (problema === errore ? '' : senzaChiavi(String(errore)));
    scrivi(`${adesso.toISOString()} non riuscita (${problema.motivo}) ${dettagli}`.trim());
    noto.fallita = true;
    await conserva({ ...noto, detti });
  }

  const [ultima] = await tutte(cartella).catch(() => []);
  const giorni = ultima ? giorniDa(ultima.quando, adesso) : null;
  const vecchia = giorni === null || giorni > TROPPI_GIORNI;
  if (problema) {
    const quando = ultima ? `L’ultima riuscita è ${giorniFa(giorni)}.` : 'Non ce n’è nessuna.';
    const testo = `${problema.message} ${quando} Riprovo tra un’ora.`;
    const titolo = vecchia ? 'GoodLibrary: copie ferme' : 'GoodLibrary: copia non riuscita';
    await di('copia', titolo, testo);
  } else if (vecchia) {
    await di('vecchia', 'GoodLibrary: copie ferme', `L’ultima copia è ${giorniFa(giorni ?? 0)}.`);
  }
  return !problema;
}

/** Appena acceso o risvegliato, il Mac può non avere ancora la rete. */
async function riprovando(lavoro, attendi) {
  for (let tentativo = 1; ; tentativo++) {
    try {
      return await lavoro();
    } catch (errore) {
      if (errore.motivo !== 'rete' || tentativo === 4) throw errore;
      await attendi(45_000);
    }
  }
}

// Dal terminale

const perPersone = new Intl.DateTimeFormat('it-IT', { dateStyle: 'long', timeStyle: 'short' });

function racconta({ libri, copertine, letture, citazioni, persone, ultimaModifica }) {
  console.log(`  libri      ${libri}`);
  console.log(`  copertine  ${copertine}`);
  console.log(`  letture    ${letture}`);
  console.log(`  citazioni  ${citazioni}`);
  console.log(`  persone    ${persone}`);
  console.log(`  ultima modifica: ${perPersone.format(ultimaModifica)}`);
}

async function daTerminale(comando) {
  if (comando === '--automatica') {
    const stato = join(dirname(fileURLToPath(import.meta.url)), 'stato.json');
    // 3: chi usa il Mac lo sa già. Ogni altro codice lo segnala chi ha lanciato questo script.
    if (!(await giroAutomatico({ stato }))) process.exitCode = 3;
  } else if (comando === '--va-bene') {
    const quante = await vaBene();
    console.log(quante ? `Segnate come buone: ${quante}.` : 'Non c’è nulla da controllare.');
  } else if (comando === '--prova') {
    const copia = await provaCopia();
    if (!copia) throw new ErroreCopia('nessuna', 'Non c’è ancora nessuna copia: npm run copia');
    console.log(`Ultima copia: ${perPersone.format(copia.quando)}, ${giorniFa(copia.giorni)}.`);
    console.log('Si apre ed è integra.');
    if (copia.contenuto) racconta(copia.contenuto);
    else console.log(`  Manca il ramo «${RAMO}».`);
    if (copia.sospetta) console.log('DA CONTROLLARE: se è giusta così, npm run copia -- --va-bene');
    if (copia.giorni > TROPPI_GIORNI) console.log(`ATTENZIONE: ha più di ${TROPPI_GIORNI} giorni.`);
    console.log(`Copie conservate in tutto: ${copia.quante}.`);
  } else if (comando) {
    throw new ErroreCopia('uso', 'Comando sconosciuto: si può usare --va-bene oppure --prova.');
  } else {
    const { percorso, contenuto, strano, rovinate } = await faiCopia();
    console.log(`Copia riuscita e controllata: ${percorso}`);
    if (contenuto) racconta(contenuto);
    for (const nome of rovinate) console.log(`Una copia vecchia non si apre più: ${nome}`);
    if (strano) {
      console.log(`DA CONTROLLARE: ${strano}`);
      console.log('Nessuna copia è stata tolta. Se è giusta così: npm run copia -- --va-bene');
    }
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.umask(0o077);
  daTerminale(process.argv[2]).catch((errore) => {
    console.error(errore instanceof ErroreCopia ? errore.message : errore);
    if (errore.dettagli) console.error(errore.dettagli);
    process.exitCode = 1;
  });
}
