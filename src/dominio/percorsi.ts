import { ErroreDati, leggiJson } from './formato';
import { ID_LETTURA, ID_LIBRO, LOGIN } from './id';
import type { Citazione, Dati, Lettura, Libro, Tipo, Utente } from './schemi';

/** File che dichiara la versione della struttura, alla radice della repository dei dati. */
export const FILE_SCHEMA = 'schema.json';

export type Riferimento =
  | { tipo: 'libri' | 'utenti' | 'copertine'; id: string }
  | { tipo: 'letture' | 'citazioni'; id: string; utente: string };

export function idDi<T extends Tipo>(tipo: T, dati: Dati[T]): string {
  return tipo === 'utenti' ? (dati as Utente).login : (dati as Libro | Lettura | Citazione).id;
}

export function percorsoCopertina(libroId: string): string {
  return verificato(`copertine/${libroId}.jpg`);
}

export function percorsoDi<T extends Tipo>(tipo: T, dati: Dati[T]): string {
  // Letture e citazioni stanno nella cartella di chi le ha scritte.
  const cartella =
    tipo === 'letture' || tipo === 'citazioni'
      ? `${tipo}/${(dati as Lettura | Citazione).utente}`
      : tipo;
  return verificato(`${cartella}/${idDi(tipo, dati)}.json`);
}

function verificato(percorso: string): string {
  if (!analizzaPercorso(percorso)) throw new ErroreDati('non-valido', 'Percorso non valido.');
  return percorso;
}

/** `null` per tutto ciò che non ha esattamente la forma prevista. */
export function analizzaPercorso(percorso: string): Riferimento | null {
  const parti = percorso.split('/');
  const [cartella, seconda = '', terza = ''] = parti;
  if (cartella === 'letture' || cartella === 'citazioni') {
    const id = senzaEstensione(terza, '.json');
    const valido = parti.length === 3 && LOGIN.test(seconda) && ID_LETTURA.test(id);
    return valido ? { tipo: cartella, utente: seconda, id } : null;
  }
  if (parti.length !== 2) return null;
  if (cartella === 'libri' || cartella === 'copertine') {
    const id = senzaEstensione(seconda, cartella === 'libri' ? '.json' : '.jpg');
    return ID_LIBRO.test(id) ? { tipo: cartella, id } : null;
  }
  if (cartella === 'utenti') {
    const id = senzaEstensione(seconda, '.json');
    return LOGIN.test(id) ? { tipo: 'utenti', id } : null;
  }
  return null;
}

/** Senza l'estensione giusta restituisce una stringa vuota, che nessun id accetta. */
function senzaEstensione(nome: string, estensione: string): string {
  return nome.endsWith(estensione) ? nome.slice(0, -estensione.length) : '';
}

/** Legge un file della repository e controlla che il contenuto corrisponda al suo percorso. */
export function leggiFile<T extends Tipo>(tipo: T, percorso: string, testo: string): Dati[T] {
  const dati = leggiJson(tipo, testo);
  if (percorsoDi(tipo, dati) !== percorso) {
    throw new ErroreDati('non-valido', 'Il contenuto non corrisponde al nome del file.');
  }
  return dati;
}
