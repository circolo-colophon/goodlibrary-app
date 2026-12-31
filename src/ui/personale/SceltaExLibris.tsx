import { useEffect, useRef, useState } from 'react';
import {
  conExLibris,
  DISEGNI_EXLIBRIS,
  type DisegnoExLibris,
  exlibrisDi,
  type ExLibris as Scelta,
  TUTTI_I_DISEGNI,
} from '../../dominio/personale';
import type { Utente } from '../../dominio/schemi';
import { Comandi } from '../Condividi';
import { archivio } from '../dati';
import { Finestra } from '../Finestra';
import { ExLibris } from './ExLibris';
import { inFile } from './immagine';
import { useSalva } from './salva';

/** Il mio ex libris: quale disegno, se gli amici lo vedono, e il file da stampare. */
export function SceltaExLibris({ io, chiudi }: { io: Utente; chiudi: () => void }) {
  // Ciò che si vede cambia al tocco, senza aspettare l'archivio.
  const [mio, setMio] = useState(io);
  const { disegno, mostra } = exlibrisDi(mio);
  const { salva, errore } = useSalva();
  const nodi = useRef(new Map<DisegnoExLibris, SVGSVGElement>());
  const { file, problema } = useFile(() => nodi.current.get(disegno), `${disegno} ${mio.nome}`);

  const cambia = (parte: Partial<Scelta>) => {
    setMio((prima) => conExLibris(prima, parte));
    salva(() => archivio.cambiaExLibris(parte));
  };

  return (
    <Finestra titolo="Il tuo ex libris" chiudi={chiudi}>
      <div className="scelta-exlibris">
        <p>
          Un ex libris è l’etichetta che dice di chi è un libro: si stampa e si incolla dentro la
          copertina. Il tuo nasce dal tuo emblema e dal tuo nome.
        </p>
        <fieldset>
          <legend className="nascosto">Disegno</legend>
          <div className="exlibris-opzioni">
            {TUTTI_I_DISEGNI.map((uno) => (
              <label key={uno}>
                <input
                  type="radio"
                  name="disegno-exlibris"
                  checked={uno === disegno}
                  onChange={() => cambia({ disegno: uno })}
                />
                <Riquadro persona={mio} disegno={uno} nodi={nodi.current} />
                <span>{DISEGNI_EXLIBRIS[uno]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="opzione">
          <input
            type="checkbox"
            checked={mostra}
            onChange={(evento) => cambia({ mostra: evento.target.checked })}
          />
          <span>Mostralo nella tua pagina</span>
        </label>
        <p className="nota">Se lo mostri, lo vedono gli amici e chi gestisce il circolo.</p>
        {(errore ?? problema) && (
          <p role="alert" className="errore">
            {errore ?? problema}
          </p>
        )}
        <Comandi file={file} />
        <p className="nota">Si stampa bene fino a 20 × 28 centimetri.</p>
        <div className="azioni personale-fondo">
          <button type="button" className="secondario" onClick={chiudi}>
            Fatto
          </button>
        </div>
      </div>
    </Finestra>
  );
}

function Riquadro({
  persona,
  disegno,
  nodi,
}: {
  persona: Utente;
  disegno: DisegnoExLibris;
  nodi: Map<DisegnoExLibris, SVGSVGElement>;
}) {
  const nodo = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (nodo.current) nodi.set(disegno, nodo.current);
    return () => void nodi.delete(disegno);
  }, [nodi, disegno]);
  return <ExLibris persona={persona} disegno={disegno} nodo={nodo} muto />;
}

/** Il file dev'essere pronto prima del tocco su «Condividi»: vedi `Comandi`. */
function useFile(svg: () => SVGSVGElement | undefined, chiave: string) {
  const [pronto, setPronto] = useState<{ chiave: string; file: File } | null>(null);
  const [problema, setProblema] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `chiave` dice già quale disegno è.
  useEffect(() => {
    let attuale = true;
    setProblema(null);
    const disegna = async () => {
      // Il nome si dispone dopo che il carattere è arrivato: due disegni bastano.
      await document.fonts?.ready;
      await new Promise((fatto) => requestAnimationFrame(() => requestAnimationFrame(fatto)));
      const nodo = svg();
      if (!attuale || !nodo) return;
      const file = await inFile(nodo, 'ex-libris.png');
      if (attuale) setPronto({ chiave, file });
    };
    disegna().catch(
      (errore: unknown) =>
        attuale && setProblema(errore instanceof Error ? errore.message : 'Immagine non riuscita.'),
    );
    return () => {
      attuale = false;
    };
  }, [chiave]);
  return { file: pronto?.chiave === chiave ? pronto.file : null, problema };
}
