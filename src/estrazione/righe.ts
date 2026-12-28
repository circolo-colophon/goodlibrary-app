import type { RigaIngresso } from './tipi';

export interface Riga {
  testo: string;
  /** Posizione nell'elenco ricevuto; se la riga unisce più pezzi, quella del primo. */
  indice: number;
  /** Le posizioni di tutti i pezzi che formano la riga. */
  indici: number[];
  confidenza: number;
  /** Bordi da 0 a 1. Senza posizioni le righe occupano fasce uguali, una sotto l'altra. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Dimensione stimata dei caratteri: confrontabile solo tra righe della stessa foto. */
  corpo: number;
  conPosizione: boolean;
}

/** Dove si legge un valore: la riga principale e tutte quelle che servono a ricavarlo. */
export function posto(...righe: [Riga, ...Riga[]]): { riga: number; righe: number[] } {
  return { riga: righe[0].indice, righe: [...new Set(righe.flatMap((r) => r.indici))] };
}

/** Uniforma spazi e segni che l'OCR attacca alle parole. */
export function pulisciTesto(testo: string): string {
  return testo
    .normalize('NFC')
    .replace(/[’‘`´]/g, "'")
    .replace(/[“”„]/g, '"')
    .replace(/\s*©\s*/g, ' © ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Larghezza media di una lettera rispetto all'altezza della riga, in una foto verticale 3:4. */
const ASPETTO = { maiuscole: 1.3, minuscole: 1.8 };

/** L'altezza che la riga avrebbe a giudicare dalla larghezza delle sue lettere. */
function altezzaAttesa(testo: string, w: number): number {
  const maiuscole = testo.match(/\p{Lu}/gu)?.length ?? 0;
  const minuscole = testo.match(/\p{Ll}/gu)?.length ?? 0;
  const aspetto = maiuscole > minuscole ? ASPETTO.maiuscole : ASPETTO.minuscole;
  return (aspetto * w) / Math.max(1, testo.length);
}

/**
 * Pendenza delle righe. Un riquadro dritto attorno a una riga storta è più alto del testo, ma non
 * dice da che parte pende: si sceglie il verso in cui le righe si sovrappongono meno.
 */
function pendenza(righe: Riga[]): number {
  const eccessi = righe
    .filter((r) => r.w > 0.2 && r.testo.length > 12)
    .map((r) => Math.max(0, r.h - altezzaAttesa(r.testo, r.w)) / r.w)
    .sort((a, b) => a - b);
  const quanto = eccessi[eccessi.length >> 1] ?? 0;
  if (eccessi.length < 3 || quanto < 0.015) return 0;
  const sovrapposizione = (p: number) => {
    let totale = 0;
    for (const [i, a] of righe.entries()) {
      for (const b of righe.slice(i + 1)) {
        const da = Math.max(a.x, b.x);
        const fino = Math.min(a.x + a.w, b.x + b.w);
        if (fino - da < 0.3 * Math.min(a.w, b.w)) continue;
        const mezzo = (da + fino) / 2;
        const altezza = (r: Riga) => r.y + r.h / 2 + p * (mezzo - r.x - r.w / 2);
        const spessore = 0.8 * Math.min(a.corpo, b.corpo);
        totale += Math.max(0, spessore - Math.abs(altezza(a) - altezza(b)));
      }
    }
    return totale;
  };
  const [su, giu] = [sovrapposizione(-quanto), sovrapposizione(quanto)];
  if (su === giu) return 0;
  return su < giu ? -quanto : quanto;
}

/**
 * Mette le righe in ordine di lettura e unisce i pezzi della stessa riga. Con `ripulisci` toglie
 * prima il testo della pagina accanto, che altrimenti si attaccherebbe alle righe vere.
 */
export function preparaRighe(
  ingresso: RigaIngresso[] | string,
  confidenzaMinima = 0,
  ripulisci = false,
): Riga[] {
  const elenco: RigaIngresso[] =
    typeof ingresso === 'string' ? ingresso.split('\n').map((testo) => ({ testo })) : ingresso;
  const conPosizione = elenco.length > 0 && elenco.every((r) => r.box);
  const passo = 1 / Math.max(1, elenco.length);
  const lette = elenco
    .map((r, indice): Riga => {
      const testo = pulisciTesto(r.testo);
      const box = r.box ?? { x: 0.1, y: indice * passo, w: 0.8, h: passo };
      // Media tra altezza e larghezza delle lettere: la prima cresce se la riga è storta, la
      // seconda se le lettere sono spaziate.
      const corpo =
        conPosizione && testo.length > 3
          ? Math.sqrt(box.h * Math.min(altezzaAttesa(testo, box.w), 2 * box.h))
          : box.h;
      const confidenza = r.confidenza ?? 1;
      return { testo, indice, indici: [indice], confidenza, ...box, corpo, conPosizione };
    })
    .filter((r) => r.testo && r.confidenza >= confidenzaMinima);
  if (!conPosizione) return lette;
  const righe = ripulisci ? senzaPaginaAccanto(lette) : lette;

  const p = pendenza(righe);
  const quota = (r: Riga) => r.y + r.h / 2 - p * (r.x + r.w / 2 - 0.5);
  const inOrdine = righe.toSorted((a, b) => quota(a) - quota(b));
  const unite: { riga: Riga; ultima: Riga; quota: number }[] = [];
  for (const riga of inOrdine) unite.push({ riga, ultima: riga, quota: quota(riga) });
  // I pezzi di una riga hanno quasi la stessa quota ma arrivano in ordine qualunque.
  for (let i = 0; i < unite.length; i++) {
    for (let j = 0; j < unite.length; j++) {
      const [a, b] = [unite[i], unite[j]];
      if (!a || !b || a === b) continue;
      const distanza = b.riga.x - (a.ultima.x + a.ultima.w);
      const spessore = (a.ultima.corpo + b.riga.corpo) / 2;
      const simili =
        rapporto(a.ultima.h, b.riga.h) < 1.6 || rapporto(a.ultima.corpo, b.riga.corpo) < 1.35;
      if (!simili || Math.abs(a.quota - b.quota) > 0.45 * spessore) continue;
      if (distanza < -0.4 * a.ultima.w || distanza > 0.05 || b.riga.x <= a.ultima.x) continue;
      a.riga = unisci(a.riga, b.riga);
      a.ultima = b.ultima;
      unite.splice(j, 1);
      // Ricomincia dalla riga allungata: può proseguire ancora.
      i = -1;
      break;
    }
  }
  return unite.map((u) => u.riga);
}

const rapporto = (a: number, b: number) => Math.max(a, b) / Math.max(1e-6, Math.min(a, b));

function unisci(a: Riga, b: Riga): Riga {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    ...a,
    testo: `${a.testo} ${b.testo}`,
    indici: [...a.indici, ...b.indici],
    confidenza: Math.min(a.confidenza, b.confidenza),
    x,
    y,
    w: Math.max(a.x + a.w, b.x + b.w) - x,
    h: Math.max(a.y + a.h, b.y + b.h) - y,
    corpo: Math.max(a.corpo, b.corpo),
  };
}

/**
 * Toglie il testo della pagina accanto, che entra nella foto dal bordo: una colonna di righe
 * tronche. Le righe più interne della stessa colonna si riconoscono perché le si sovrappongono.
 */
function senzaPaginaAccanto(righe: Riga[]): Riga[] {
  let restanti = righe;
  for (const lato of ['sinistra', 'destra'] as const) {
    const inizio = (r: Riga) => (lato === 'sinistra' ? r.x : 1 - r.x - r.w);
    const alBordo = restanti.filter((r) => inizio(r) < 0.015 && r.w < 0.35);
    if (alBordo.length < 3) continue;
    let confine = Math.max(...alBordo.map((r) => inizio(r) + r.w));
    for (let cambiato = true; cambiato; ) {
      cambiato = false;
      for (const r of restanti) {
        const fine = inizio(r) + r.w;
        if (inizio(r) < confine && fine > confine && r.w < 0.2) {
          confine = fine;
          cambiato = true;
        }
      }
    }
    const interne = restanti.filter((r) => inizio(r) >= confine);
    if (interne.some((r) => r.testo.length >= 4)) restanti = interne;
  }
  return restanti;
}
