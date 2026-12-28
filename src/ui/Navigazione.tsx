import type { Rotta } from './rotte';

const VOCI: { rotta: Rotta; nome: string; disegno: string }[] = [
  { rotta: 'libri', nome: 'Libreria', disegno: 'M4 4v16M9 4v16M13 5l5 15M4 20h16' },
  { rotta: 'aggiungi', nome: 'Aggiungi', disegno: 'M12 5v14M5 12h14' },
  {
    rotta: 'amici',
    nome: 'Amici',
    disegno:
      'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6.5 6.5 0 0 1 3.5 5.5',
  },
  {
    rotta: 'impostazioni',
    nome: 'Impostazioni',
    disegno: 'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4',
  },
];

export function Navigazione({ attuale }: { attuale: Rotta | null }) {
  return (
    <nav className="navigazione" aria-label="Pagine">
      {VOCI.map(({ rotta, nome, disegno }) => (
        <a key={rotta} href={`#/${rotta}`} aria-current={rotta === attuale ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={disegno} />
          </svg>
          <span>{nome}</span>
        </a>
      ))}
    </nav>
  );
}
