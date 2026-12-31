import { dallaPiuRecente } from './libreria';
import { perConfronto } from './normalizza';
import type { Lettura, Libro } from './schemi';

/** Un libro letto fino in fondo da chi usa l'app. Gli abbandonati non ci sono. */
export interface Finita {
  libro: Libro;
  lettura: Lettura;
  /** Lo aveva già finito un'altra volta. */
  rilettura: boolean;
}

/**
 * Le letture finite di `login`, dalla più recente. Una data parziale viene dopo quelle più precise:
 * `2026-03` in fondo a marzo, `2026` in fondo all'anno. Chi non ha data va per ultimo.
 */
export function lettureFinite(libri: Libro[], letture: Lettura[], login: string | null): Finita[] {
  const perId = new Map(libri.map((libro) => [libro.id, libro]));
  const perLibro = new Map<Libro, Lettura[]>();
  for (const lettura of letture) {
    const libro = perId.get(lettura.libroId);
    if (!libro || lettura.utente !== login || lettura.stato !== 'letto') continue;
    perLibro.set(libro, [...(perLibro.get(libro) ?? []), lettura]);
  }
  const quando = ({ lettura }: Finita) => lettura.fine ?? '';
  return [...perLibro]
    .flatMap(([libro, sue]) =>
      dallaPiuRecente(sue).map((lettura, i) => ({ libro, lettura, rilettura: i < sue.length - 1 })),
    )
    .sort((a, b) => {
      if (quando(a) !== quando(b)) return quando(a) < quando(b) ? 1 : -1;
      return a.lettura.id < b.lettura.id ? 1 : -1;
    });
}

export const annoDi = ({ lettura }: Finita): number | null =>
  lettura.fine ? Number(lettura.fine.slice(0, 4)) : null;

/** Da 0 a 11; `null` se la data non dice il mese. */
export const meseDi = ({ lettura }: Finita): number | null =>
  lettura.fine && lettura.fine.length > 4 ? Number(lettura.fine.slice(5, 7)) - 1 : null;

export interface AnnoDiario {
  /** `null` per le letture senza data. */
  anno: number | null;
  mesi: { mese: number | null; finite: Finita[] }[];
}

/** Divide per anno e mese letture già in ordine. */
export function perAnnoEMese(finite: Finita[]): AnnoDiario[] {
  const anni: AnnoDiario[] = [];
  for (const finita of finite) {
    const [anno, mese] = [annoDi(finita), meseDi(finita)];
    let suo = anni.at(-1);
    if (!suo || suo.anno !== anno) {
      suo = { anno, mesi: [] };
      anni.push(suo);
    }
    const ultimo = suo.mesi.at(-1);
    if (ultimo && ultimo.mese === mese) ultimo.finite.push(finita);
    else suo.mesi.push({ mese, finite: [finita] });
  }
  return anni;
}

/** Quante letture finite per anno, dal più recente; quelle senza data in fondo, con `null`. */
export function contaPerAnno(finite: Finita[]): Map<number | null, number> {
  const conti = new Map<number | null, number>();
  for (const finita of finite) {
    const anno = annoDi(finita);
    conti.set(anno, (conti.get(anno) ?? 0) + 1);
  }
  return conti;
}

/**
 * Gli anni che si possono guardare, dal più recente: quelli con letture finite, quello in corso anche
 * se è ancora vuoto, e quelli in `altri`.
 */
export function anniDaGuardare(finite: Finita[], corrente: number, altri: number[] = []): number[] {
  const conLetture = finite.map(annoDi).filter((anno) => anno !== null);
  return [...new Set([corrente, ...conLetture, ...altri])].sort((a, b) => b - a);
}

export interface Classifica {
  primi: { nome: string; quanti: number }[];
  /** Quanti nomi restano fuori. */
  altri: number;
}

export interface Statistiche {
  /** Letture finite: un libro riletto conta ogni volta. */
  letti: number;
  riletture: number;
  pagine: number;
  /** Letture di libri di cui non si sa il numero di pagine. */
  senzaPagine: number;
  votoMedio: number | null;
  conVoto: number;
  /** Dodici numeri, da gennaio. */
  mesi: number[];
  senzaMese: number;
  autori: Classifica;
  editori: Classifica;
  generi: Classifica;
}

export function statistiche(finite: Finita[]): Statistiche {
  const pagine = finite.flatMap(({ libro }) => libro.pagine ?? []);
  const voti = finite.flatMap(({ lettura }) => lettura.voto ?? []);
  const mesi = Array.from({ length: 12 }, () => 0);
  let senzaMese = 0;
  for (const finita of finite) {
    const mese = meseDi(finita);
    if (mese === null) senzaMese++;
    else mesi[mese] = (mesi[mese] ?? 0) + 1;
  }
  const somma = (numeri: number[]) => numeri.reduce((a, b) => a + b, 0);
  return {
    letti: finite.length,
    riletture: finite.filter(({ rilettura }) => rilettura).length,
    pagine: somma(pagine),
    senzaPagine: finite.length - pagine.length,
    votoMedio: voti.length ? somma(voti) / voti.length : null,
    conVoto: voti.length,
    mesi,
    senzaMese,
    autori: classifica(finite.map(({ libro }) => libro.autori)),
    editori: classifica(finite.map(({ libro }) => (libro.editore ? [libro.editore] : []))),
    generi: classifica(finite.map(({ libro }) => libro.generi)),
  };
}

const QUANTI = 5;
const alfabeto = new Intl.Collator('it', { sensitivity: 'base' });

/** I nomi più frequenti. Due grafie dello stesso nome contano insieme, e si mostra la più usata. */
function classifica(elenchi: string[][]): Classifica {
  const gruppi = new Map<string, Map<string, number>>();
  for (const elenco of elenchi) {
    const visti = new Set<string>();
    for (const nome of elenco) {
      const chiave = perConfronto(nome) || nome;
      if (visti.has(chiave)) continue;
      visti.add(chiave);
      const grafie = gruppi.get(chiave) ?? new Map<string, number>();
      grafie.set(nome, (grafie.get(nome) ?? 0) + 1);
      gruppi.set(chiave, grafie);
    }
  }
  const tutti = [...gruppi.values()]
    .map((grafie) => {
      const [prima] = [...grafie].sort(([a, n], [b, m]) => m - n || alfabeto.compare(a, b));
      const quanti = [...grafie.values()].reduce((a, b) => a + b, 0);
      return { nome: prima?.[0] ?? '', quanti };
    })
    .sort((a, b) => b.quanti - a.quanti || alfabeto.compare(a.nome, b.nome));
  return { primi: tutti.slice(0, QUANTI), altri: Math.max(0, tutti.length - QUANTI) };
}

/** L'inizio di un testo su una riga sola, senza spezzare le parole. */
export function primeParole(testo: string, massimo = 140): string {
  const unito = testo.replace(/\s+/g, ' ').trim();
  if (unito.length <= massimo) return unito;
  const tagliato = unito.slice(0, massimo);
  const spazio = tagliato.lastIndexOf(' ');
  // Una parola lunghissima si taglia comunque, ma non a metà di un'emoji.
  const inizio =
    spazio > massimo / 2 ? tagliato.slice(0, spazio) : [...tagliato].slice(0, -1).join('');
  return `${inizio.replace(/[\s,;:.–-]+$/, '')}…`;
}
