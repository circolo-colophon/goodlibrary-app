import { z } from '../dominio/zod';
import type { Tabelle } from './deposito';

/** Riga di `meta` con il token e di chi è. */
export const ACCESSO = 'accesso';
/** Chi si è scollegato: i libri rimasti qui sono ancora suoi. */
export const ULTIMO_LOGIN = 'ultimo-login';

/** Com'era GitHub all'ultima sincronizzazione. Lo scrive `sync/locale.ts`. */
export const STATO_SYNC = 'sync';

const conLogin = z.object({ login: z.string() });

/**
 * Chi usa questo dispositivo, `null` se non si è mai collegato. Si legge dentro la transazione che
 * scrive: chi chiama non può dichiararsi un altro, e un'altra scheda può aver appena cambiato tutto.
 */
export async function chiUsa(t: Pick<Tabelle, 'meta'>): Promise<string | null> {
  const accesso = conLogin.safeParse((await t.meta.leggi(ACCESSO))?.valore).data;
  if (accesso) return accesso.login;
  return z.string().safeParse((await t.meta.leggi(ULTIMO_LOGIN))?.valore).data ?? null;
}
