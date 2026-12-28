import { Archivio } from '../src/archivio/archivio';
import { esporta, importa } from '../src/archivio/copia';
import { DepositoDexie } from '../src/archivio/depositoDexie';
import { creaMiniatura } from '../src/archivio/miniatura';
import { creaLettura, creaLibro, creaUtente } from '../src/dominio/crea';

/** Il codice senza interfaccia, a disposizione dei test nel browser come `window.banco`. */
const banco = {
  apri: (nome?: string) => new Archivio(new DepositoDexie(nome)),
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
