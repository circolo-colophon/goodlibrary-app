/** Come si chiamano i campi, quando si mettono a confronto due versioni. */
const CAMPI: Record<string, string> = {
  titolo: 'Titolo',
  sottotitolo: 'Sottotitolo',
  autori: 'Autori',
  curatori: 'Curatori',
  traduttori: 'Traduttori',
  editore: 'Editore',
  collana: 'Collana',
  numeroCollana: 'Numero nella collana',
  annoEdizione: 'Anno dell’edizione',
  annoPrimaEdizione: 'Anno della prima edizione',
  edizione: 'Edizione',
  ristampa: 'Ristampa',
  annoStampa: 'Anno di stampa',
  titoloOriginale: 'Titolo originale',
  pagine: 'Pagine',
  isbn: 'ISBN',
  altro: 'Altro',
  generi: 'Generi',
  copertina: 'Ha la copertina',
  daCompletare: 'Da completare',
  uniti: 'Doppioni uniti',
  distintoDa: 'Libri diversi da questo',
  libroId: 'Libro',
  stato: 'Stato',
  desiderato: 'Nella lista dei desideri',
  importata: 'Importata',
  inizio: 'Inizio',
  fine: 'Fine',
  voto: 'Voto',
  recensione: 'Recensione',
  spoiler: 'Contiene spoiler',
  etichette: 'Etichette',
  testo: 'Testo',
  pagina: 'Pagina',
  nome: 'Nome',
  emblema: 'Emblema',
  obiettivi: 'Obiettivi di lettura',
  cinque: 'I libri che ti rappresentano',
  exlibris: 'Ex libris',
};

export const nomeCampo = (campo: string): string => CAMPI[campo] ?? campo;

export function valoreCampo(valore: unknown): string {
  if (Array.isArray(valore)) return valore.length ? valore.join(', ') : '(vuoto)';
  if (valore === null || valore === undefined || valore === '') return '(vuoto)';
  if (typeof valore === 'boolean') return valore ? 'Sì' : 'No';
  return typeof valore === 'object'
    ? JSON.stringify(valore)
    : typeof valore === 'number'
      ? String(valore).replace('.', ',')
      : String(valore);
}
