import { type CSSProperties, useId } from 'react';
import { emblemaDi, iniziali } from '../../dominio/emblemi';
import type { Utente } from '../../dominio/schemi';
import { useAspetto } from '../aspetto';
import { DISEGNI } from './disegni';
import { MOTIVI, TACCHE } from './motivi';
import './emblemi.css';

export type Persona = Pick<Utente, 'login' | 'nome' | 'emblema'>;

/** Sotto questa misura il motivo e il secondo filo del bordo confonderebbero il simbolo. */
const SEMPLICE = 40;
/** Sotto questa le tacche del bordo si toccherebbero tra loro. */
const CON_TACCHE = 64;

/** Più il medaglione è piccolo, più il simbolo è grande e il suo tratto spesso. */
function proporzioni(misura: number, piatto: boolean): { scala: number; tratto: number } {
  if (misura < SEMPLICE) return { scala: 1.16, tratto: 2.6 };
  if (misura < CON_TACCHE) return { scala: piatto ? 1.12 : 1.04, tratto: 2.1 };
  return { scala: piatto ? 1.1 : 0.98, tratto: 1.7 };
}

/**
 * L'emblema di una persona. Per chi ascolta non c'è: accanto va sempre scritto il nome, che dice già
 * chi è. `misura` è in px, e cresce con il testo.
 */
export function Medaglione({ persona, misura }: { persona: Persona; misura: number }) {
  const piatto = useAspetto() === 'vetrina';
  const ritaglio = useId();
  const { simbolo, colore, sfondo } = emblemaDi(persona);
  const { scala, tratto } = proporzioni(misura, piatto);
  const semplice = misura < SEMPLICE;
  const motivo = semplice || sfondo === 'unita' ? null : MOTIVI[sfondo];
  const angolo = 50 - 32 * scala;
  return (
    <span
      className="medaglione"
      data-tinta={colore}
      // Le scrive il CSS: se fossero testo, copiando «Anna» si copierebbe «AAnna».
      data-iniziali={simbolo ? undefined : iniziali(persona.nome, persona.login)}
      style={{ '--misura': `${misura / 16}rem` } as CSSProperties}
      aria-hidden="true"
    >
      <svg viewBox="0 0 100 100" focusable="false" aria-hidden="true">
        <circle className="medaglione-tondo" cx="50" cy="50" r="48.5" />
        {motivo && (
          <>
            <clipPath id={ritaglio}>
              <circle cx="50" cy="50" r={piatto ? 48 : 40} />
            </clipPath>
            <path
              className={`medaglione-motivo ${motivo.tipo}`}
              clipPath={`url(#${ritaglio})`}
              d={motivo.d}
            />
          </>
        )}
        {/* Le iniziali sono un testo: sotto non ci deve essere nulla. */}
        {motivo && !simbolo && <circle className="medaglione-targa" cx="50" cy="50" r="27" />}
        {!piatto && !semplice && <circle className="medaglione-filo" cx="50" cy="50" r="40.5" />}
        {!piatto && misura >= CON_TACCHE && <path className="medaglione-filo" d={TACCHE} />}
        {simbolo && (
          <g
            className="medaglione-segno"
            transform={`translate(${angolo.toFixed(2)} ${angolo.toFixed(2)}) scale(${scala})`}
            strokeWidth={tratto}
          >
            {DISEGNI[simbolo]}
          </g>
        )}
      </svg>
    </span>
  );
}
