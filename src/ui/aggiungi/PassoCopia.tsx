import { useState } from 'react';
import { CopertinaPronta } from '../copertina/CopertinaPronta';
import { BORDI_DUBBI, RITOCCO_INIZIALE } from '../copertina/ritocco';
import { fonte } from '../dati';
import { Copertina } from '../libreria/Copertina';
import { useVisibili } from '../visibili';
import { daLeggere } from './bozza';
import { useSessioneAttuale } from './contesto';
import { DatiEdizione } from './GiaPresente';
import { BarraSalva } from './modulo';
import { SceltaLettura } from './SceltaLettura';
import type { StatoSessione } from './sessione';

/** È lo stesso libro di un amico: restano da scegliere la copertina e a che punto si è. */
export function PassoCopia({
  stato,
  nomeDi,
}: {
  stato: StatoSessione;
  nomeDi: (login: string | null) => string;
}) {
  const sessione = useSessioneAttuale();
  const { bozza, immagini, inArrivo, fase, errore } = stato;
  const dati = useVisibili();
  const [sua, setSua] = useState(false);
  const libro = dati?.libri.find((l) => l.id === bozza.libroId);
  const torna = (
    <button
      type="button"
      className="secondario"
      onClick={() => sessione.imposta({ passo: 'foto', libroId: null })}
    >
      Torna alle foto
    </button>
  );
  if (!dati) return null;
  // L'amicizia può finire mentre si è qui: del suo libro non deve restare nulla.
  if (!libro) {
    return (
      <>
        <p role="status">Questo libro non si può più copiare. Puoi continuare con le tue foto.</p>
        {torna}
      </>
    );
  }
  const nome = nomeDi(libro.creatoDa);
  const mia = immagini.copertina;
  const usaSua = !mia || (sua && libro.copertina);
  const { stato: punto, voto } = bozza.lettura;
  return (
    <section aria-labelledby="copia" className="passo-copia">
      <h2 id="copia">Come il libro di {nome}</h2>
      <p>Prendo i suoi dati. Numero di ristampa e anno di stampa restano vuoti.</p>
      <DatiEdizione libro={libro} />
      {mia && libro.copertina ? (
        <fieldset className="scelta-copertina">
          <legend>Quale copertina?</legend>
          <label>
            <CopertinaPronta
              foto={mia}
              ritocco={bozza.ritocco ?? RITOCCO_INIZIALE}
              altezza={9}
              alt="La copertina che hai fotografato"
            />
            <span>
              <input
                type="radio"
                name="copertina"
                checked={!usaSua}
                onChange={() => setSua(false)}
              />{' '}
              La tua foto
            </span>
          </label>
          <label>
            <Copertina libro={libro} fonte={fonte} />
            <span>
              <input type="radio" name="copertina" checked={usaSua} onChange={() => setSua(true)} />{' '}
              Quella di {nome}
            </span>
          </label>
        </fieldset>
      ) : (
        mia && (
          <CopertinaPronta
            foto={mia}
            ritocco={bozza.ritocco ?? RITOCCO_INIZIALE}
            altezza={9}
            alt="La copertina come sarà salvata"
          />
        )
      )}
      {!usaSua && bozza.ritocco?.dubbi && <p className="avviso-foto">{BORDI_DUBBI}</p>}
      <div className="modulo">
        <SceltaLettura
          stato={punto}
          voto={voto}
          scegli={(nuovo, suo) => sessione.imposta({ lettura: { stato: nuovo, voto: suo } })}
        />
      </div>
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
      <BarraSalva
        restano={0}
        vaiAlPrimo={() => {}}
        occupate={inArrivo.includes('copertina') || daLeggere(bozza.foto.copertina)}
        salvo={fase === 'salvo'}
        salva={() => void sessione.copia(libro.id, usaSua ? 'sua' : 'mia')}
      >
        {torna}
      </BarraSalva>
    </section>
  );
}
