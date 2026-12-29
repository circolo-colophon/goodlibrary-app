import type { ComponentProps } from 'react';
import { useLargo } from './aspetto';
import { Icona } from './Icona';
import type { Rotta } from './rotte';

interface Voce {
  rotta: Rotta;
  nome: string;
  icona: ComponentProps<typeof Icona>['nome'];
}

const LIBRERIA: Voce = { rotta: 'libri', nome: 'Libreria', icona: 'libreria' };
const AMICI: Voce = { rotta: 'amici', nome: 'Amici', icona: 'amici' };
const DIARIO: Voce = { rotta: 'diario', nome: 'Diario', icona: 'diario' };

/** Su telefono ce ne stanno quattro: Impostazioni ha l'ingranaggio, Statistiche sta nel Diario. */
const SU_TELEFONO: Voce[] = [
  LIBRERIA,
  { rotta: 'aggiungi', nome: 'Aggiungi', icona: 'aggiungi' },
  AMICI,
  DIARIO,
];
/** «Aggiungi un libro» qui è un pulsante a parte. */
const SU_COMPUTER: Voce[] = [
  LIBRERIA,
  DIARIO,
  { rotta: 'statistiche', nome: 'Statistiche', icona: 'diario' },
  AMICI,
  { rotta: 'impostazioni', nome: 'Impostazioni', icona: 'impostazioni' },
];

export function Navigazione({ attuale }: { attuale: Rotta | null }) {
  const largo = useLargo();
  const voci = largo ? SU_COMPUTER : SU_TELEFONO;
  // La scheda di un libro fa parte della Libreria e, su telefono, le Statistiche del Diario.
  const madri: Partial<Record<Rotta, Rotta>> = {
    libro: 'libri',
    amico: 'amici',
    ...(!largo && { statistiche: 'diario' }),
  };
  const accesa = attuale && (madri[attuale] ?? attuale);
  return (
    <nav className="navigazione" aria-label="Pagine">
      {voci.map(({ rotta, nome, icona }) => (
        <a key={rotta} href={`#/${rotta}`} aria-current={rotta === accesa ? 'page' : undefined}>
          <Icona nome={icona} />
          <span>{nome}</span>
        </a>
      ))}
    </nav>
  );
}
