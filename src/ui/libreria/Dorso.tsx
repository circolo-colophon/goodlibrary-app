import type { CSSProperties } from 'react';
import { inchiostroSu } from '../../dominio/colori';
import { cartoncinoDi, type Dorso } from '../../dominio/forme';
import type { Libro } from '../../dominio/schemi';
import type { Colori } from './colori';

export const idDorso = (id: string) => `dorso-${id}`;

/** Misure e colori di un dorso: uguali sulla mensola e in volo. */
export function coloriDorso(libro: Libro, dorso: Dorso, colori: Colori | null) {
  return {
    'data-cartoncino': colori ? undefined : cartoncinoDi(libro.id),
    style: {
      '--larghezza': `${dorso.larghezza}rem`,
      '--altezza': `${dorso.altezza}rem`,
      '--corpo': `${dorso.corpo}rem`,
      ...(colori && {
        '--copertina': colori.fondo,
        '--inchiostro': inchiostroSu(colori.fondo),
        '--fascia': colori.fascia,
      }),
    } as CSSProperties,
  };
}

export function TitoloDorso({ dorso }: { dorso: Dorso }) {
  return (
    <span className="dorso-titolo">
      {dorso.righe.map((riga, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: due righe possono essere uguali.
        <span key={i} className="dorso-riga">
          {riga}
        </span>
      ))}
    </span>
  );
}
