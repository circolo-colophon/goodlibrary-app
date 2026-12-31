import type { Citazione, Lettura, Libro, Utente } from '../dominio/schemi';

export type Azione = 'aggiunge' | 'aggiorna' | 'cancella';

export type Modificato =
  | { azione: Azione; tipo: 'libri'; dati: Pick<Libro, 'titolo' | 'id'> }
  /** `titolo` è quello del libro letto, se si conosce. */
  | { azione: Azione; tipo: 'letture'; dati: Pick<Lettura, 'id'>; titolo: string | null }
  /** Il testo non si scrive mai qui. */
  | { azione: Azione; tipo: 'citazioni'; dati: Pick<Citazione, 'id'>; titolo: string | null }
  | { azione: Azione; tipo: 'utenti'; dati: Pick<Utente, 'login'> }
  | { azione: Azione; tipo: 'copertine'; dati: { id: string }; titolo: string | null };

const NOMI = {
  libri: 'libri',
  letture: 'letture',
  citazioni: 'citazioni',
  utenti: 'profili',
  copertine: 'copertine',
} as const;
const AZIONI = ['aggiunge', 'aggiorna', 'cancella'] as const;

/** Messaggio del commit, leggibile nella cronologia: `aggiunge "Il faro di carta", aggiorna 3 letture`. */
export function messaggio(modifiche: Modificato[]): string {
  // Una copertina che viaggia con il suo libro è scontata: la si nomina solo se è da sola.
  const libri = new Set(modifiche.filter((m) => m.tipo === 'libri').map((m) => m.dati.id));
  const parti: string[] = [];
  for (const tipo of ['libri', 'letture', 'citazioni', 'copertine', 'utenti'] as const) {
    for (const azione of AZIONI) {
      const gruppo = modifiche.filter(
        (m) =>
          m.tipo === tipo &&
          m.azione === azione &&
          !(m.tipo === 'copertine' && libri.has(m.dati.id)),
      );
      const [sola] = gruppo;
      if (!sola) continue;
      parti.push(`${azione} ${gruppo.length > 1 ? `${gruppo.length} ${NOMI[tipo]}` : una(sola)}`);
    }
  }
  return parti.join(', ') || 'allinea la struttura';
}

function una(modifica: Modificato): string {
  switch (modifica.tipo) {
    case 'libri':
      return tra(modifica.dati.titolo);
    case 'letture':
      return modifica.titolo ? `una lettura di ${tra(modifica.titolo)}` : 'una lettura';
    case 'citazioni':
      return modifica.titolo ? `una citazione da ${tra(modifica.titolo)}` : 'una citazione';
    case 'copertine':
      return modifica.titolo ? `la copertina di ${tra(modifica.titolo)}` : 'una copertina';
    case 'utenti':
      return `il profilo di ${modifica.dati.login}`;
  }
}

function tra(titolo: string): string {
  const pulito = titolo.replace(/\s+/g, ' ');
  return `"${pulito.length > 60 ? `${pulito.slice(0, 59).trimEnd()}…` : pulito}"`;
}
