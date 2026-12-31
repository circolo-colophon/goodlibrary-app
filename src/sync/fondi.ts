import { shaCopertina } from '../archivio/copertine';
import type { Voce, VoceCopertina } from '../archivio/deposito';
import { fondiAmicizie } from '../dominio/amicizie';
import {
  AUTOMATICI,
  campiDiversi,
  ErroreDati,
  leggi,
  solaLettura,
  stessoValore,
} from '../dominio/formato';
import { fondiObiettivi } from '../dominio/obiettivo';
import type { Dati, Tipo, Utente } from '../dominio/schemi';

// Fusione a tre: `base` è l'ultima versione che questo dispositivo ha visto su GitHub, `locale`
// quella di questo dispositivo, `remoto` quella che c'è ora su GitHub. Codice puro: niente rete,
// niente archivio.

type Oggetto = Record<string, unknown>;

export interface Conflitto {
  campo: string;
  locale: unknown;
  remoto: unknown;
}

export interface Fusione<D> {
  dati: D;
  /** Vuoto se la fusione è riuscita. Altrimenti `dati` contiene i valori locali di quei campi. */
  conflitti: Conflitto[];
}

/** Insiemi compilati a mano: due aggiunte da dispositivi diversi non sono un conflitto. */
const INSIEMI: Record<Tipo, string[]> = {
  libri: ['generi', 'uniti', 'distintoDa'],
  letture: ['etichette'],
  citazioni: [],
  utenti: ['copie', 'dispositivi', 'svuotata'],
};

/** Non si chiedono: vale la modifica più recente. */
const PIU_RECENTI: Record<Tipo, string[]> = {
  libri: ['copertinaDa', 'copertinaDritta', 'daCompletare'],
  // Cambia solo unendo due doppioni: dopo, uno vale l'altro.
  letture: ['libroId'],
  citazioni: [],
  utenti: [],
};

/** Del profilo: ciò che si sceglie per la propria pagina. */
const DI_CHI_ARRIVA = ['emblema', 'cinque', 'exlibris'];

export function fondi<T extends Tipo>(
  tipo: T,
  base: Dati[T] | null,
  locale: Dati[T],
  remoto: Dati[T],
): Fusione<Dati[T]> {
  const [b, l, r] = [(base ?? {}) as Oggetto, locale as Oggetto, remoto as Oggetto];
  const dati: Oggetto = { ...r, ...l };
  const conflitti: Conflitto[] = [];
  for (const campo of new Set([...Object.keys(l), ...Object.keys(r)])) {
    if (AUTOMATICI.includes(campo)) continue;
    if (tipo === 'utenti' && campo === 'amicizie') {
      const [prima, mie, sue] = [base, locale, remoto] as [Utente | null, Utente, Utente];
      dati[campo] = fondiAmicizie(prima, mie.amicizie, sue.amicizie);
    } else if (tipo === 'utenti' && campo === 'obiettivi') {
      const obiettivi = fondiObiettivi(b[campo], l[campo], r[campo]);
      metti(campo, obiettivi === undefined ? {} : { obiettivi });
    } else if (INSIEMI[tipo].includes(campo))
      dati[campo] = fondiInsieme(b[campo], l[campo], r[campo]);
    else if (stessoValore(l[campo], r[campo]) || invariato(b[campo], r[campo])) metti(campo, l);
    else if (invariato(b[campo], l[campo])) metti(campo, r);
    // Della copertina si chiede solo quale delle due immagini tenere.
    else if (PIU_RECENTI[tipo].includes(campo)) metti(campo, piuRecente(l, r));
    // La stessa citazione corretta in due posti: due correzioni della stessa parola sono uguali, e
    // se non lo sono vale l'ultima.
    else if (tipo === 'citazioni') metti(campo, piuRecente(l, r));
    // Non valgono una domanda: resta la scelta di chi arriva per ultimo, cioè di qui.
    else if (tipo === 'utenti' && DI_CHI_ARRIVA.includes(campo)) metti(campo, l);
    else conflitti.push({ campo, locale: l[campo], remoto: r[campo] });
  }
  fondiAutomatici(dati, l, r);
  // Ogni campo può andare bene da solo ma non insieme agli altri, es. una fine che ora precede
  // l'inizio. Allora si sceglie su tutto ciò che è diverso: le due versioni intere sono valide.
  const con = (lato: 'locale' | 'remoto') => ({
    ...dati,
    ...Object.fromEntries(conflitti.map((conflitto) => [conflitto.campo, conflitto[lato]])),
  });
  if (!valido(tipo, con('locale')) || !valido(tipo, con('remoto'))) {
    const diversi = campiDiversi(l, r);
    return {
      dati: locale,
      conflitti: diversi.map((campo) => ({ campo, locale: l[campo], remoto: r[campo] })),
    };
  }
  return { dati: conflitti.length ? (dati as Dati[T]) : leggi(tipo, dati), conflitti };

  /** Un campo sconosciuto può esserci da una parte sola: se vince chi non ce l'ha, sparisce. */
  function metti(campo: string, da: Oggetto): void {
    if (campo in da) dati[campo] = da[campo];
    else delete dati[campo];
  }
}

function valido(tipo: Tipo, dati: Oggetto): boolean {
  try {
    leggi(tipo, dati);
    return true;
  } catch {
    return false;
  }
}

/** Costruisce la versione decisa dall'utente. `scelte` dice, per ogni campo, quale valore tenere. */
export function applicaScelte<T extends Tipo>(
  tipo: T,
  base: Dati[T] | null,
  locale: Dati[T],
  remoto: Dati[T],
  scelte: Record<string, 'locale' | 'remoto'>,
): Dati[T] {
  const { dati, conflitti } = fondi(tipo, base, locale, remoto);
  const decisi: Oggetto = { ...dati };
  for (const conflitto of conflitti) {
    const scelta = scelte[conflitto.campo];
    if (!scelta) throw new Error('Manca la scelta per un campo.');
    const valore = conflitto[scelta];
    if (valore === undefined) delete decisi[conflitto.campo];
    else decisi[conflitto.campo] = valore;
  }
  return leggi(tipo, decisi);
}

/** Senza base (due copie nate separatamente) un campo vuoto conta come mai compilato. */
function invariato(base: unknown, valore: unknown): boolean {
  if (base !== undefined) return stessoValore(base, valore);
  return (
    valore === undefined ||
    valore === null ||
    valore === '' ||
    valore === false ||
    (Array.isArray(valore) && valore.length === 0)
  );
}

function fondiInsieme(base: unknown, locale: unknown, remoto: unknown): unknown[] {
  const [b, l, r] = [base, locale, remoto].map((v) => (Array.isArray(v) ? (v as unknown[]) : []));
  if (!b || !l || !r) return [];
  if (stessoValore(b, r)) return l;
  if (stessoValore(b, l)) return r;
  // Prima l'ordine di GitHub, che è lo stesso per tutti, poi le aggiunte di qui.
  const rimaste = r.filter((voce) => l.includes(voce) || !b.includes(voce));
  return [...rimaste, ...l.filter((voce) => !r.includes(voce) && !b.includes(voce))];
}

const testo = (valore: unknown) => (typeof valore === 'string' ? valore : '');

function piuRecente(l: Oggetto, r: Oggetto): Oggetto {
  const chiave = (o: Oggetto) => `${testo(o.modificatoIl)} ${testo(o.modificatoDa)}`;
  return chiave(l) > chiave(r) ? l : r;
}

function fondiAutomatici(dati: Oggetto, l: Oggetto, r: Oggetto): void {
  const recente = piuRecente(l, r);
  const origine = testo(l.creatoIl) && testo(l.creatoIl) < testo(r.creatoIl) ? l : r;
  for (const [campo, da] of [
    ['schema', r],
    ['creatoDa', origine],
    ['creatoIl', origine],
    ['modificatoDa', recente],
    ['modificatoIl', recente],
  ] as const) {
    if (campo in da) dati[campo] = da[campo];
  }
  // Dipende dalla recensione che resta: se c'è, vale la prima volta che è comparsa.
  if ('recensitoIl' in l || 'recensitoIl' in r) {
    const [prima] = [testo(l.recensitoIl), testo(r.recensitoIl)].filter(Boolean).sort();
    dati.recensitoIl = (testo(dati.recensione).trim() && prima) || null;
  }
}

// Che cosa fare di una riga dell'archivio quando si conosce la versione su GitHub

type VoceDati<T extends Tipo> = Voce<Dati[T]>;

export const pulita = <D, B>(id: string, dati: D, base: B): Voce<D, B> => ({
  id,
  dati,
  base,
  modificato: false,
  cancellato: false,
});

/**
 * Riga dopo aver visto `remoto`, che è `null` se il file non c'è più. `undefined`: nessuna riga.
 *
 * `mio` dice se questo dispositivo può inviare modifiche a quell'oggetto. Per ciò che è degli altri
 * vale sempre quello che c'è su GitHub.
 */
export function allinea<T extends Tipo>(
  tipo: T,
  id: string,
  voce: VoceDati<T> | undefined,
  remoto: { sha: string; dati: Dati[T] } | null,
  mio: boolean,
): VoceDati<T> | undefined {
  if (!remoto) return allineaCancellata(tipo, voce, mio);
  if (!voce?.modificato || !mio) return pulita(id, remoto.dati, remoto);
  const { conflitto: _, ...senza } = voce;
  if (stessoValore(voce.base?.dati ?? null, remoto.dati)) return { ...senza, base: remoto };
  if (solaLettura(remoto.dati)) {
    throw new ErroreDati('versione-futura', 'Per sincronizzare le tue modifiche aggiorna l’app.');
  }
  if (voce.cancellato) {
    // Senza base la cancellazione vale solo se riguarda proprio ciò che c'è su GitHub.
    if (!voce.base && stessoValore(voce.dati, remoto.dati)) return { ...senza, base: remoto };
    // Una citazione eliminata resta eliminata, anche se altrove intanto la si è corretta.
    if (tipo === 'citazioni') return { ...senza, base: remoto };
    return { ...voce, conflitto: { remoto } };
  }
  const { dati, conflitti } = fondi(tipo, voce.base?.dati ?? null, voce.dati, remoto.dati);
  if (conflitti.length) return { ...voce, conflitto: { remoto } };
  const modificato = !stessoValore(dati, remoto.dati);
  return { ...senza, dati: modificato ? dati : remoto.dati, base: remoto, modificato };
}

function allineaCancellata<T extends Tipo>(
  tipo: T,
  voce: VoceDati<T> | undefined,
  mio: boolean,
): VoceDati<T> | undefined {
  if (!voce) return undefined;
  const { conflitto, ...senza } = voce;
  if (!voce.base) return conflitto ? senza : voce;
  if (voce.modificato && !voce.cancellato && mio && tipo !== 'citazioni') {
    return { ...voce, conflitto: { remoto: null } };
  }
  return lapide(tipo, voce);
}

/**
 * Di un libro cancellato resta la riga, invisibile: se poi salta fuori una lettura che lo usa si
 * può ripristinare. Degli altri oggetti non resta nulla.
 */
export function lapide<T extends Tipo>(tipo: T, voce: VoceDati<T>): VoceDati<T> | undefined {
  if (tipo !== 'libri') return undefined;
  return { id: voce.id, dati: voce.dati, base: null, modificato: false, cancellato: true };
}

/**
 * Come `allinea`, per una copertina: qui non c'è nulla da fondere, conta solo quale immagine è.
 * Se il libro era cancellato qui e altrove è cambiata la copertina, questa torna: il chiamante
 * ripristina anche il libro. Per i libri degli altri, come in `allinea`, vale ciò che c'è su GitHub.
 */
export function allineaCopertina(
  id: string,
  voce: VoceCopertina | undefined,
  sha: string | null,
  mia = true,
): VoceCopertina | undefined {
  if (!voce) return sha ? pulita(id, null, { sha }) : undefined;
  if (!mia && voce.modificato) {
    // Di chi usava prima questo dispositivo: si tiene finché su GitHub non cambia nulla.
    const nota = voce.base && !voce.base.tolta ? voce.base.sha : null;
    if (sha === nota) return voce;
    return sha ? pulita(id, null, { sha }) : undefined;
  }
  const { conflitto: _, ...senza } = voce;
  if (!sha) {
    const base = voce.base && { ...voce.base, tolta: true };
    if (!voce.modificato || voce.cancellato) {
      return { ...senza, base, modificato: false, cancellato: true };
    }
    return { ...senza, base };
  }
  if (!voce.modificato) return pulita(id, voce.base?.sha === sha ? voce.dati : null, { sha });
  const qui = shaCopertina(voce);
  if (voce.cancellato) {
    const stessa = voce.base?.sha === sha || qui === sha;
    return stessa ? { ...senza, base: { sha } } : pulita(id, null, { sha });
  }
  if (qui === sha) return pulita(id, voce.dati, { sha });
  if (voce.base?.sha === sha) return { ...senza, base: { sha } };
  return voce.dati ? { ...voce, conflitto: { remoto: { sha } } } : pulita(id, null, { sha });
}
