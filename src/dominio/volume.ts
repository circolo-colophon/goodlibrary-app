import { perConfronto } from './normalizza';

const ORDINALI = ['prim', 'second', 'terz', 'quart', 'quint', 'sest', 'settim', 'ottav', 'non'];
const NUMERO = '(\\d{1,2}|[ivx]{1,5}|(?:prim|second|terz|quart|quint|sest|settim|ottav|non)[oa])';
const DOPO = new RegExp(`\\b(?:vol|volume|tomo|parte|libro) ${NUMERO}\\b`);
const PRIMA = new RegExp(`\\b${NUMERO} (?:vol|volume|tomo|parte|libro)\\b`);
/** Un numero in fondo a un titolo, che non sia tutto il titolo: `Il ciclo del sale II`. */
const IN_FONDO = /\p{L}.* (\d{1,2}|[ivx]{1,5})$/u;

/**
 * Quale volume di una serie è, se un testo lo dice: `vol. 1`, `II`, `parte seconda`. Due numeri
 * diversi sono due libri diversi. `inFondo` accetta anche un numero da solo alla fine di un titolo.
 */
export function volumeDi(testo: string, inFondo = false): number | null {
  const pulito = perConfronto(testo);
  const trovato = DOPO.exec(pulito) ?? PRIMA.exec(pulito) ?? (inFondo && IN_FONDO.exec(pulito));
  return (trovato && inNumero(trovato[1] ?? '')) || null;
}

function inNumero(testo: string): number | null {
  if (/^\d+$/.test(testo)) return Number(testo);
  const ordinale = ORDINALI.indexOf(testo.slice(0, -1));
  if (ordinale >= 0) return ordinale + 1;
  if (!/^(?:x{0,3})(?:ix|iv|v?i{0,3})$/.test(testo)) return null;
  const valori: Record<string, number> = { i: 1, v: 5, x: 10 };
  const cifre = [...testo].map((c) => valori[c] ?? 0);
  return cifre.reduce((t, v, i) => t + (v < (cifre[i + 1] ?? 0) ? -v : v), 0);
}
