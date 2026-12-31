import { type ComponentProps, useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { NomeTabella } from '../archivio/deposito';
import { eMio } from '../dominio/stesso';
import { ApriAggiungi } from './ApriAggiungi';
import { useLargo } from './aspetto';
import { useDati, useSync, visibili } from './dati';
import { Icona } from './Icona';
import { spostaSegno } from './passaggio';
import type { Rotta } from './rotte';
import { useRichieste } from './visibili';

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

/** Che posto ha una pagina nel menu, o -1. Sul telefono l'ingranaggio sta in alto a destra: è l'ultimo. */
export function postoNelMenu(rotta: Rotta | null, largo: boolean): number {
  const voci = (largo ? SU_COMPUTER : SU_TELEFONO).map((voce) => voce.rotta);
  if (!largo) voci.push('impostazioni');
  return rotta ? voci.indexOf(rotta) : -1;
}

const TABELLE: NomeTabella[] = ['libri'];

/** Dove sta la scheda di un libro: `amici` se è di un altro, `undefined` finché non si sa. */
function useMadreDelLibro(libroId: string | null): Rotta | undefined {
  const { io, fase } = useSync();
  const carica = useCallback(
    async () => ({ libroId, libro: libroId ? await visibili.libro(libroId) : null }),
    [libroId],
  );
  const letto = useDati(carica, TABELLE);
  // Subito dopo aver cambiato pagina qui c'è ancora il libro di prima.
  if (!letto || letto.libroId !== libroId || fase === 'avvio') return undefined;
  return letto.libro && !eMio(letto.libro, io) ? 'amici' : 'libri';
}

export function Navigazione({
  attuale,
  libroId,
}: {
  attuale: Rotta | null;
  libroId: string | null;
}) {
  const largo = useLargo();
  const voci = largo ? SU_COMPUTER : SU_TELEFONO;
  const richieste = useRichieste();
  const madreDelLibro = useMadreDelLibro(libroId);
  // La scheda di un libro sta con la libreria di chi lo ha; su telefono le Statistiche nel Diario,
  // e l'anno in libri dove sono le Statistiche.
  const madri: Partial<Record<Rotta, Rotta>> = {
    amico: 'amici',
    inviti: 'amici',
    anno: largo ? 'statistiche' : 'diario',
    citazioni: 'diario',
    // È sempre un libro mio; se non lo è si vede la sua scheda, con la sua voce.
    citazione: 'libri',
    ...(!largo && { statistiche: 'diario' }),
  };
  const trovata = attuale === 'libro' ? madreDelLibro : attuale && (madri[attuale] ?? attuale);
  // Finché non si sa di chi è il libro resta accesa quella di prima, senza lampeggiare.
  const [accesa, setAccesa] = useState<Rotta | null>(null);
  if (trovata !== undefined && trovata !== accesa) setAccesa(trovata);
  const nodo = useRef<HTMLElement>(null);
  const prima = useRef(accesa);
  useLayoutEffect(() => {
    const voceDi = (rotta: Rotta | null) =>
      nodo.current?.querySelector<HTMLElement>(`a[href="#/${rotta}"]`);
    const [da, a] = [voceDi(prima.current), voceDi(accesa)];
    if (da && a && da !== a) spostaSegno(da, a);
    prima.current = accesa;
  }, [accesa]);
  return (
    <nav ref={nodo} className="navigazione" aria-label="Pagine">
      {voci.map(({ rotta, nome, icona }) => {
        const corrente = rotta === accesa ? 'page' : undefined;
        const contenuto = (
          <>
            <Icona nome={icona} />
            <span>{nome}</span>
          </>
        );
        if (rotta === 'aggiungi') {
          return (
            <ApriAggiungi key={rotta} aria-current={corrente}>
              {contenuto}
            </ApriAggiungi>
          );
        }
        return (
          <a key={rotta} href={`#/${rotta}`} aria-current={corrente}>
            {contenuto}
            {rotta === 'amici' && richieste > 0 && (
              <span className="richieste">
                {richieste}
                <span className="nascosto">
                  {richieste === 1 ? ' richiesta di amicizia' : ' richieste di amicizia'}
                </span>
              </span>
            )}
          </a>
        );
      })}
    </nav>
  );
}
