import { dataInParole } from '../../dominio/date';
import { type DaGuardare, finisce, type Voce } from '../../dominio/importa';
import type { Destinazione, Libro } from '../../dominio/schemi';
import { autoriDi, edizioneDi, votoInTesto } from '../libreria/testi';

export const quanti = (n: number, uno: string, molti: string) => `${n} ${n === 1 ? uno : molti}`;
export const libri = (n: number) => quanti(n, 'libro', 'libri');

/** `a, b e c`. */
export const elenca = (parti: string[]) =>
  parti.length < 2 ? parti.join('') : `${parti.slice(0, -1).join(', ')} e ${parti.at(-1)}`;

export const titoloIntero = ({ titolo, sottotitolo }: Pick<Libro, 'titolo' | 'sottotitolo'>) =>
  sottotitolo ? `${titolo}: ${sottotitolo}` : titolo;

export const inBreve = (libro: Libro) =>
  [autoriDi(libro), edizioneDi(libro)].filter(Boolean).join(', ');

/** Che cosa arriva insieme al libro, se va in `dove`. */
export const conChe = ({ riga }: Voce, dove: Destinazione | null) =>
  [
    riga.voto && votoInTesto(riga.voto),
    riga.fine && (!dove || finisce(dove)) && `finito: ${dataInParole(riga.fine)}`,
    riga.recensione && (riga.spoiler ? 'recensione con spoiler' : 'recensione'),
    riga.etichette.length > 0 && `etichette: ${riga.etichette.join(', ')}`,
  ]
    .filter(Boolean)
    .join(' · ');

export const perche = ({ simili }: DaGuardare) =>
  simili.every(({ nelFile }) => nelFile) ? 'Nello stesso file c’è anche' : 'Tra i tuoi libri c’è';
