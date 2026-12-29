import { LOGIN } from '../dominio/id';
import { sha1 } from '../dominio/sha';
import { z } from '../dominio/zod';
import { tokenPlausibile } from './github';

/** Ciò che serve per entrare senza un account: la chiave del circolo e chi si è. */
export interface Invito {
  token: string;
  id: string;
  nome: string;
}

const VERSIONE = 1;
export const NOME_MASSIMO = 40;
/** Un nome lungo e pieno di accenti resta comunque sotto: oltre non è un nostro codice. */
const CODICE_MASSIMO = 1_000;

const contenuto = z.tuple([
  z.literal(VERSIONE),
  z.string().refine(tokenPlausibile),
  z.string().regex(LOGIN),
  z.string().trim().min(1).max(NOME_MASSIMO),
  z.string(),
]);

/** Riconosce un codice copiato male prima di provarlo in rete. Non è una firma. */
const controllo = (parti: unknown[]): string =>
  sha1(new TextEncoder().encode(JSON.stringify(parti))).slice(0, 8);

export function scriviInvito({ token, id, nome }: Invito): string {
  const parti = [VERSIONE, token, id, nome];
  return inBase64url(new TextEncoder().encode(JSON.stringify([...parti, controllo(parti)])));
}

/** Il codice dentro ciò che si è incollato: il codice da solo, il link o l'intero messaggio. */
export function trovaCodice(testo: string): string {
  const nelLink = /#\/?invito\/([^\s/?&#]+)/.exec(testo);
  return nelLink?.[1] ?? testo.replace(/\s+/g, '');
}

/** `null` se non è un invito intero: non si dice perché, chi lo riceve può solo chiederne un altro. */
export function leggiInvito(testo: string): Invito | null {
  const codice = trovaCodice(testo);
  if (!codice || codice.length > CODICE_MASSIMO) return null;
  try {
    const letto = new TextDecoder('utf-8', { fatal: true }).decode(daBase64url(codice));
    const [versione, token, id, nome, somma] = contenuto.parse(JSON.parse(letto));
    return somma === controllo([versione, token, id, nome]) ? { token, id, nome } : null;
  } catch {
    return null;
  }
}

export function inBase64url(byte: Uint8Array): string {
  const testo = btoa(String.fromCharCode(...byte));
  return testo.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function daBase64url(testo: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]*$/.test(testo)) throw new Error('Non è base64url.');
  const byte = atob(testo.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(byte, (c) => c.charCodeAt(0));
}
