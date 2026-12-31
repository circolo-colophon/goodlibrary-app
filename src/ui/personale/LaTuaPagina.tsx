import { useState } from 'react';
import type { VoceLibreria } from '../../dominio/libreria';
import type { Libro, Utente } from '../../dominio/schemi';
import { SceltaEmblema } from '../emblemi/SceltaEmblema';
import { SceltaCinque } from './SceltaCinque';
import { SceltaExLibris } from './SceltaExLibris';
import { SceltaNome } from './SceltaNome';
import './personale.css';

/** Sopra la mia pagina: ciò che vedo solo io. Tutto il resto è com'è per gli amici. */
export function LaTuaPagina({
  io,
  voci,
  cinque,
}: {
  io: Utente;
  /** I miei libri, senza quelli che desidero soltanto. */
  voci: VoceLibreria[];
  cinque: Libro[];
}) {
  const [aperta, setAperta] = useState<'emblema' | 'nome' | 'cinque' | 'exlibris' | null>(null);
  const chiudi = () => setAperta(null);
  return (
    <aside className="la-tua-pagina" aria-label="Solo per te">
      <p>Così ti vedono gli amici. Qui, dove vedi solo tu, puoi cambiare:</p>
      <div className="cambia">
        <button type="button" className="secondario" onClick={() => setAperta('emblema')}>
          Emblema
        </button>
        <button type="button" className="secondario" onClick={() => setAperta('nome')}>
          Nome
        </button>
        {voci.length > 0 && (
          <button type="button" className="secondario" onClick={() => setAperta('cinque')}>
            Cinque libri
          </button>
        )}
        <button type="button" className="secondario" onClick={() => setAperta('exlibris')}>
          Ex libris
        </button>
      </div>
      <p>
        <a className="torna-agli-amici" href="#/amici">
          Torna agli amici
        </a>
      </p>
      {aperta === 'emblema' && <SceltaEmblema io={io} chiudi={chiudi} />}
      {aperta === 'nome' && <SceltaNome io={io} chiudi={chiudi} />}
      {aperta === 'cinque' && <SceltaCinque voci={voci} cinque={cinque} chiudi={chiudi} />}
      {aperta === 'exlibris' && <SceltaExLibris io={io} chiudi={chiudi} />}
    </aside>
  );
}
