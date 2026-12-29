import { shaDiGit } from '../dominio/sha';
import type { Tabelle, VoceCopertina } from './deposito';

/** Senza byte l'immagine è quella di `base`, già nota a GitHub. */
export function shaCopertina(voce: VoceCopertina): string | null {
  return voce.dati ? shaDiGit(voce.dati) : (voce.base?.sha ?? null);
}

export function nelRamo(voce: VoceCopertina): boolean {
  return voce.base !== null && !voce.base.tolta;
}

/** Annulla la cancellazione, anche di un'immagine che si trova solo su GitHub. */
export async function ripristinaCopertina(t: Tabelle, id: string): Promise<void> {
  const voce = await t.copertine.leggi(id);
  if (!voce?.cancellato) return;
  const modificato = !nelRamo(voce) || shaCopertina(voce) !== voce.base?.sha;
  await t.copertine.scrivi({ ...voce, cancellato: false, modificato });
}

/**
 * La stessa immagine per un altro libro. Se è già su GitHub basta il suo SHA: non serve scaricarla
 * né inviarla di nuovo, e resta anche quando l'originale si cancella.
 */
export async function copiaCopertina(t: Tabelle, voce: VoceCopertina, id: string): Promise<void> {
  const sha = shaCopertina(voce);
  const nota = sha !== null && sha === voce.base?.sha;
  const base = nota ? { sha, tolta: true } : null;
  await t.copertine.scrivi({ id, dati: voce.dati, base, modificato: true, cancellato: false });
}
