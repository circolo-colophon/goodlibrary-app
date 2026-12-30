import type { VoceLibreria } from './libreria';
import { perConfronto } from './normalizza';

// I filtri oltre allo stato: stanno in un pannello, e si combinano tra loro.

export interface Filtri {
  /** Da questo voto in su. */
  voto: number | null;
  /** Finito almeno una volta in quest'anno. */
  anno: string | null;
  /** Genere ed etichetta sono scritti come li confronta `perConfronto`. */
  genere: string | null;
  etichetta: string | null;
  daCompletare: boolean;
}
export const NESSUN_FILTRO: Filtri = {
  voto: null,
  anno: null,
  genere: null,
  etichetta: null,
  daCompletare: false,
};

export interface Scelta {
  valore: string;
  nome: string;
}
/** Ciò che c'è da scegliere: un filtro senza scelte non si mostra. */
export interface Opzioni {
  voti: number[];
  anni: string[];
  generi: Scelta[];
  etichette: Scelta[];
  daCompletare: boolean;
}

const alfabeto = new Intl.Collator('it', { numeric: true, sensitivity: 'base' });

/** `Giallo` e `giallo` sono lo stesso genere: si mostra come lo si è scritto più spesso. */
function scelte(testi: string[]): Scelta[] {
  const volte = new Map<string, number>();
  for (const testo of testi) volte.set(testo, (volte.get(testo) ?? 0) + 1);
  const nomi = new Map<string, string>();
  // A pari merito la maiuscola: nell'ordine dei caratteri viene prima.
  for (const [nome] of [...volte].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1))) {
    const valore = perConfronto(nome);
    if (valore && !nomi.has(valore)) nomi.set(valore, nome);
  }
  return [...nomi]
    .map(([valore, nome]) => ({ valore, nome }))
    .sort((a, b) => alfabeto.compare(a.nome, b.nome));
}

/** Come nel Diario: conta quando si è finito, e un libro riletto sta in più anni. */
const anniDi = ({ letture }: VoceLibreria): string[] =>
  letture.flatMap(({ stato, fine }) => (stato === 'letto' && fine ? [fine.slice(0, 4)] : []));
const etichetteDi = ({ letture }: VoceLibreria): string[] =>
  letture.flatMap(({ etichette }) => etichette);

export function opzioni(voci: VoceLibreria[]): Opzioni {
  return {
    voti: [...new Set(voci.flatMap(({ voto }) => voto ?? []))].sort((a, b) => b - a),
    anni: [...new Set(voci.flatMap(anniDi))].sort().reverse(),
    generi: scelte(voci.flatMap(({ libro }) => libro.generi)),
    etichette: scelte(voci.flatMap(etichetteDi)),
    daCompletare: voci.some(({ libro }) => libro.daCompletare),
  };
}

export const daFiltrare = ({ daCompletare, ...elenchi }: Opzioni): boolean =>
  daCompletare || Object.values(elenchi).some((elenco) => elenco.length > 0);

/** Toglie ciò che non si può più scegliere, per esempio un genere corretto nel frattempo. */
export function ancoraValidi(filtri: Filtri, { voti, anni, ...altre }: Opzioni): Filtri {
  const { voto, anno, genere, etichetta } = filtri;
  const tra = (elenco: Scelta[], valore: string | null) =>
    elenco.some((scelta) => scelta.valore === valore) ? valore : null;
  return {
    voto: voto !== null && voti.includes(voto) ? voto : null,
    anno: anno !== null && anni.includes(anno) ? anno : null,
    genere: tra(altre.generi, genere),
    etichetta: tra(altre.etichette, etichetta),
    daCompletare: filtri.daCompletare && altre.daCompletare,
  };
}

export const quantiAttivi = (filtri: Filtri): number =>
  Object.values(filtri).filter((valore) => valore !== null && valore !== false).length;

export function conFiltri(voci: VoceLibreria[], filtri: Filtri): VoceLibreria[] {
  if (!quantiAttivi(filtri)) return voci;
  const { voto, anno, genere, etichetta, daCompletare } = filtri;
  const ha = (testi: string[], valore: string) =>
    testi.some((testo) => perConfronto(testo) === valore);
  return voci.filter(
    (voce) =>
      (voto === null || (voce.voto ?? 0) >= voto) &&
      (anno === null || anniDi(voce).includes(anno)) &&
      (genere === null || ha(voce.libro.generi, genere)) &&
      (etichetta === null || ha(etichetteDi(voce), etichetta)) &&
      (!daCompletare || voce.libro.daCompletare),
  );
}
