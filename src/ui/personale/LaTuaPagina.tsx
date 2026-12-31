import { useState } from 'react';
import type { VoceLibreria } from '../../dominio/libreria';
import type { Libro, Utente } from '../../dominio/schemi';
import { SceltaCinque } from './SceltaCinque';
import { SceltaExLibris } from './SceltaExLibris';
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
  const [aperta, setAperta] = useState<'cinque' | 'exlibris' | null>(null);
  const chiudi = () => setAperta(null);
  return (
    <aside className="la-tua-pagina" aria-label="Solo per te">
      <p>Così ti vedono gli amici. Questo riquadro lo vedi solo tu.</p>
      <div className="azioni">
        {voci.length > 0 && (
          <button type="button" className="secondario" onClick={() => setAperta('cinque')}>
            Scegli i tuoi libri
          </button>
        )}
        <button type="button" className="secondario" onClick={() => setAperta('exlibris')}>
          Il tuo ex libris
        </button>
      </div>
      <p>
        <a className="alle-impostazioni" href="#/impostazioni">
          Torna alle impostazioni
        </a>
      </p>
      {aperta === 'cinque' && <SceltaCinque voci={voci} cinque={cinque} chiudi={chiudi} />}
      {aperta === 'exlibris' && <SceltaExLibris io={io} chiudi={chiudi} />}
    </aside>
  );
}
