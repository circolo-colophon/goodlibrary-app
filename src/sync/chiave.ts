import { z } from '../dominio/zod';
import { tokenPlausibile } from './github';
import { daBase64url, inBase64url } from './invito';

// La chiave nuova si lascia nella repository cifrata con quella vecchia: chi ha la vecchia la
// trova da solo. La vecchia è un token casuale molto lungo, quindi basta HKDF, senza rallentarlo.

/** La chiave del circolo, conservata solo sui dispositivi di chi amministra. */
export const chiaveDelCircolo = z.object({
  chiave: z.string().refine(tokenPlausibile),
  /** Ultimo giorno in cui vale, es. `2027-12-29`. */
  scadenza: z.iso.date(),
});
export type Chiave = z.infer<typeof chiaveDelCircolo>;

const base64url = z.string().regex(/^[A-Za-z0-9_-]+$/);
export const IMPRONTA = /^[0-9a-f]{16}$/;

export const rinnovo = z.object({
  /** Impronta della chiave che apre questo rinnovo. */
  da: z.string().regex(IMPRONTA),
  sale: base64url,
  iv: base64url,
  cifrato: base64url,
});
export type Rinnovo = z.infer<typeof rinnovo>;

const testo = (valore: string) => new TextEncoder().encode(valore);

const materiale = (chiave: string) =>
  crypto.subtle.importKey('raw', testo(chiave), 'HKDF', false, ['deriveBits', 'deriveKey']);

const derivazione = (sale: Uint8Array<ArrayBuffer>, uso: string) => ({
  name: 'HKDF',
  hash: 'SHA-256',
  salt: sale,
  info: testo(`goodlibrary/${uso}/1`),
});

/** Dice quale chiave si usa senza rivelarla. Con lo stesso scopo non si deriva altro. */
export async function impronta(chiave: string): Promise<string> {
  const bit = await crypto.subtle.deriveBits(
    derivazione(new Uint8Array(), 'impronta'),
    await materiale(chiave),
    64,
  );
  return Array.from(new Uint8Array(bit), (n) => n.toString(16).padStart(2, '0')).join('');
}

const cifrario = async (chiave: string, sale: Uint8Array<ArrayBuffer>) =>
  crypto.subtle.deriveKey(
    derivazione(sale, 'rinnovo'),
    await materiale(chiave),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );

export async function cifra(vecchia: string, nuova: Chiave): Promise<Rinnovo> {
  const sale = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const byte = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await cifrario(vecchia, sale),
    testo(JSON.stringify(nuova)),
  );
  return {
    da: await impronta(vecchia),
    sale: inBase64url(sale),
    iv: inBase64url(iv),
    cifrato: inBase64url(new Uint8Array(byte)),
  };
}

/** `null` se la chiave non è quella giusta o il rinnovo è stato manomesso. */
async function decifra({ sale, iv, cifrato }: Rinnovo, vecchia: string): Promise<Chiave | null> {
  try {
    const byte = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: daBase64url(iv) },
      await cifrario(vecchia, daBase64url(sale)),
      daBase64url(cifrato),
    );
    return chiaveDelCircolo.parse(JSON.parse(new TextDecoder().decode(byte)));
  } catch {
    return null;
  }
}

/** L'ultima chiave raggiungibile da questa: chi è rimasto indietro può averne saltata qualcuna. */
export async function segui(rinnovi: Rinnovo[], chiave: string): Promise<Chiave | null> {
  let trovata: Chiave | null = null;
  let attuale = chiave;
  // Un giro in tondo non può nascere da qui, ma il file si può modificare a mano.
  for (let passi = 0; passi < rinnovi.length; passi++) {
    const qui = await impronta(attuale);
    const prossimo = rinnovi.find(({ da }) => da === qui);
    const nuova = prossimo && (await decifra(prossimo, attuale));
    if (!nuova) break;
    trovata = nuova;
    attuale = nuova.chiave;
  }
  return trovata;
}
