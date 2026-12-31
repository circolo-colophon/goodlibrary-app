import { Dexie } from 'dexie';
import { Archivio } from '../src/archivio/archivio';
import { esporta, importa } from '../src/archivio/copia';
import { DepositoDexie } from '../src/archivio/depositoDexie';
import { creaMiniatura } from '../src/archivio/miniatura';
import { creaCitazione, creaLettura, creaLibro, creaUtente } from '../src/dominio/crea';

/** L'archivio come lo apre una versione dell'app di prima delle citazioni. */
function apriDiPrima(nome: string) {
  const db = new Dexie(nome);
  db.version(1).stores(
    Object.fromEntries(
      ['libri', 'letture', 'utenti', 'copertine', 'bozze', 'meta'].map((tabella) => [
        tabella,
        'id',
      ]),
    ),
  );
  return db;
}

/** Il codice senza interfaccia, a disposizione dei test nel browser come `window.banco`. */
const banco = {
  apriDiPrima,
  apri: (nome?: string) => new Archivio(new DepositoDexie(nome)),
  creaCitazione,
  creaLettura,
  creaLibro,
  creaMiniatura,
  creaUtente,
  esporta,
  importa,
};

declare global {
  interface Window {
    banco: typeof banco;
  }
}
window.banco = banco;
