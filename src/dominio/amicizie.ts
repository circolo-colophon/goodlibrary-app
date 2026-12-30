import { stessoValore } from './formato';
import type { Amicizie, Parola, Utente } from './schemi';

// Ognuno scrive nel proprio profilo che cosa ha deciso verso ciascun altro; se due persone sono
// amiche si ricava guardando i due lati. Codice puro.

/**
 * Come sta una persona con un'altra, visto da lei. Chi ha chiesto e ha ricevuto un rifiuto resta a
 * `inviata`: non deve accorgersene.
 */
export type Relazione = 'nessuna' | 'inviata' | 'ricevuta' | 'amici';

type Profilo = Pick<Utente, 'login'> &
  Partial<Pick<Utente, 'amicizie' | 'copie' | 'dispositivi' | 'svuotata'>>;

const NULLA: Parola = { detto: 'tolta', volta: 0, chiuse: 0 };
const DA_SEMPRE: Parola = { detto: 'si', volta: 1, chiuse: 0 };

/** Il primo «sì», per chi entra già amico di qualcuno. */
export const amicoDi = (altri: string[]): Amicizie => ({
  diPrima: false,
  verso: Object.fromEntries(altri.map((login) => [login, DA_SEMPRE])),
});

/**
 * Un invito mai usato. `attivi` è chi ha almeno un libro o una lettura: può essere entrato con un
 * proprio token, che non lascia traccia nei `dispositivi`. Chi ha cancellato la sua libreria c'era.
 */
export const maiEntrato = (
  { login, dispositivi = [], copie = [], svuotata = [] }: Profilo,
  attivi: ReadonlySet<string | null>,
): boolean => !dispositivi.length && !copie.length && !svuotata.length && !attivi.has(login);

/** Solo di chi non lo dice il profilo serve sapere se ha dei libri. */
export const incerto = (profilo: Profilo): boolean =>
  !profilo.amicizie && maiEntrato(profilo, new Set());

/** Usava l'app quando tutti vedevano tutti. */
const diPrima = (profilo: Profilo, attivi: ReadonlySet<string | null>): boolean =>
  profilo.amicizie ? profilo.amicizie.diPrima : !maiEntrato(profilo, attivi);

const scritta = ({ amicizie }: Profilo, verso: string): Parola | undefined =>
  // Un login può essere `constructor`: non va cercato tra ciò che ogni oggetto eredita.
  amicizie && Object.hasOwn(amicizie.verso, verso) ? amicizie.verso[verso] : undefined;

function parole(a: Profilo, b: Profilo, attivi: ReadonlySet<string | null>): [Parola, Parola] {
  // Tra persone di prima, chi non ha mai deciso nulla ha già detto di sì.
  const taciuta = diPrima(a, attivi) && diPrima(b, attivi) ? DA_SEMPRE : NULLA;
  return [scritta(a, b.login) ?? taciuta, scritta(b, a.login) ?? taciuta];
}

/** Un «sì» vale finché l'altro non lo chiude, rifiutandolo o togliendo l'amicizia. */
const vale = (parola: Parola, altra: Parola): boolean =>
  parola.detto === 'si' && parola.volta > altra.chiuse;

function traParole(mia: Parola, sua: Parola): Relazione {
  if (vale(sua, mia)) return vale(mia, sua) ? 'amici' : 'ricevuta';
  if (vale(mia, sua) || (mia.detto === 'si' && sua.detto === 'rifiuto')) return 'inviata';
  return 'nessuna';
}

/** Senza contare chi amministra: per quello c'è `cerchia`. */
export function relazione(
  io: Profilo,
  altro: Profilo,
  attivi: ReadonlySet<string | null> = new Set(),
): Relazione {
  return traParole(...parole(io, altro, attivi));
}

/**
 * Il mio profilo dopo un «sì» (chiedere o accettare) o un «no» (rifiutare, annullare o togliere).
 * `volta` cresce a ogni nuovo «sì», `chiuse` ricorda fino a quale «sì» dell'altro si è detto di no:
 * così un «sì» rimasto scritto non sembra una richiesta nuova, e una richiesta nuova si riconosce.
 */
export function decidi(
  mio: Utente,
  altro: Profilo,
  si: boolean,
  attivi: ReadonlySet<string | null> = new Set(),
): Utente {
  const [mia, sua] = parole(mio, altro, attivi);
  const ora = traParole(mia, sua);
  if (si ? ora === 'amici' || ora === 'inviata' : ora === 'nessuna') return mio;
  const nuova: Parola = si
    ? { ...mia, detto: 'si', volta: Math.max(mia.volta, sua.chiuse) + 1 }
    : {
        ...mia,
        detto: ora === 'ricevuta' ? 'rifiuto' : 'tolta',
        chiuse: Math.max(mia.chiuse, sua.volta),
      };
  const amicizie = mio.amicizie ?? { diPrima: diPrima(mio, attivi), verso: {} };
  return {
    ...mio,
    amicizie: { ...amicizie, verso: { ...amicizie.verso, [altro.login]: nuova } },
  };
}

/** Due dispositivi della stessa persona: si fonde una voce per volta, e non è mai un conflitto. */
export function fondiAmicizie(
  /** `null` se le due copie sono nate separate, come dopo aver ripristinato una copia vecchia. */
  base: { amicizie?: Amicizie | undefined } | null,
  locale: Amicizie | undefined,
  remoto: Amicizie | undefined,
): Amicizie | undefined {
  if (!locale || !remoto) return locale ?? remoto;
  const prima = base?.amicizie?.verso ?? {};
  const verso: Record<string, Parola> = { ...locale.verso, ...remoto.verso };
  for (const [login, r] of Object.entries(remoto.verso)) {
    const l = Object.hasOwn(locale.verso, login) ? locale.verso[login] : undefined;
    const b = Object.hasOwn(prima, login) ? prima[login] : undefined;
    if (!l || !base || stessoValore(b, l)) continue;
    verso[login] = stessoValore(b, r) ? l : traDecisioni(l, r);
  }
  return { ...locale, ...remoto, diPrima: locale.diPrima && remoto.diPrima, verso };
}

/** Decisioni diverse sulla stessa persona: nel dubbio vince il «no», che si può sempre rifare. */
const traDecisioni = (l: Parola, r: Parola): Parola => ({
  ...l,
  ...r,
  detto: (['tolta', 'rifiuto'] as const).find((no) => l.detto === no || r.detto === no) ?? 'si',
  volta: Math.max(l.volta, r.volta),
  chiuse: Math.max(l.chiuse, r.chiuse),
});

export interface Cerchia {
  io: string | null;
  /** Chi amministra il circolo, se si sa. */
  gestisce: string | null;
  relazione(login: string): Relazione;
  /** L'unica domanda da fare prima di mostrare qualcosa: è mio, o di un amico? */
  vede(login: string | null): boolean;
}

/** Chi può vedere chi, dal punto di vista di chi usa il dispositivo. */
export function cerchia({
  io,
  gestisce,
  profili,
  attivi,
}: {
  io: string | null;
  gestisce: string | null;
  /**
   * `null` per un profilo che questa versione non sa leggere. Come per chi non è nell'elenco, non si
   * sa che cosa abbia deciso, e nel dubbio non si vede nulla: durante uno scaricamento i libri di
   * una persona possono arrivare prima del suo profilo.
   */
  profili: ReadonlyMap<string, Profilo | null>;
  attivi: ReadonlySet<string | null>;
}): Cerchia {
  const note = new Map<string, Relazione>();
  const calcola = (login: string): Relazione => {
    if (!io || login === io) return 'nessuna';
    // Chi amministra è amico di tutti, qualunque cosa dicano i due lati.
    if (gestisce === io || gestisce === login) return 'amici';
    const [mio, suo] = [profili.get(io), profili.get(login)];
    return mio && suo ? relazione(mio, suo, attivi) : 'nessuna';
  };
  const conMe = (login: string) => {
    const nota = note.get(login) ?? calcola(login);
    note.set(login, nota);
    return nota;
  };
  return {
    io,
    gestisce,
    relazione: conMe,
    // Un libro senza nome è nato qui, prima di collegarsi.
    vede: (login) => !login || login === io || conMe(login) === 'amici',
  };
}
