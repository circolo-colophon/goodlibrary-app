import { useState } from 'react';
import { CopertinaPronta } from '../copertina/CopertinaPronta';
import { BORDI_DUBBI, RITOCCO_INIZIALE } from '../copertina/ritocco';
import { useSync } from '../dati';
import { testiDellaFonte } from './bozza';
import { idCampo } from './Campo';
import { useSessioneAttuale } from './contesto';
import { BarraSalva, type Lettura, Riga, useCampi } from './modulo';
import { SceltaLettura } from './SceltaLettura';
import { type CampoScheda, componi, correzioni, interpreta, raggruppa } from './scheda';
import type { StatoSessione } from './sessione';

const QUI: CampoScheda[] = ['titolo', 'autori'];
const diQui = ({ campo }: { campo: CampoScheda }) => QUI.includes(campo);

/** Si può salvare in fretta quando c'è solo la copertina, e se ne leggono titolo e autori. */
export function sipuoVeloce({ bozza, inArrivo }: StatoSessione, { viste }: Lettura): boolean {
  const { copertina, ...altre } = bozza.foto;
  return (
    copertina?.stato === 'letta' &&
    !inArrivo.length &&
    !Object.keys(altre).length &&
    !bozza.testo.trim() &&
    viste.filter(diQui).every((v) => v.testo.trim())
  );
}

/** Solo titolo e autori, dalla copertina. Gli altri dati si aggiungono quando si vuole. */
export function PassoVeloce({ stato, lettura }: { stato: StatoSessione; lettura: Lettura }) {
  const sessione = useSessioneAttuale();
  const { bozza, immagini, fase, errore } = stato;
  const { io } = useSync();
  const { rendi, vaiA, restano } = useCampi(bozza, lettura);
  const [mostraErrori, setMostraErrori] = useState(false);
  const viste = lettura.viste.filter(diQui);
  const { valori, errori } = interpreta(viste);
  const proposte = componi(lettura.estrazione, {}).filter(diQui);
  const daVedere = restano.filter((campo) => QUI.includes(campo));

  function salva() {
    const { titolo, autori } = valori;
    if (!titolo) {
      setMostraErrori(true);
      document.getElementById(idCampo('titolo'))?.focus();
      return;
    }
    const esito = {
      proposti: proposte.filter((v) => v.testo).length,
      correzioni: correzioni(lettura.estrazione, viste, (f) => testiDellaFonte(bozza, f)),
    };
    void sessione.salva({ titolo, autori: autori ?? [] }, io, esito, true);
  }

  return (
    <div className="scheda-libro" aria-busy={fase === 'salvo'}>
      <p>
        Controlla titolo e autori. Il libro resta tra quelli da completare: potrai aggiungere il
        resto con le foto, quando vuoi.
      </p>
      <section aria-label="Titolo e autori">
        {raggruppa(proposte).map((gruppo) => (
          <Riga key={gruppo.campi[0]} gruppo={gruppo} viste={viste} bozza={bozza}>
            {gruppo.campi.map((nome) =>
              rendi(nome, gruppo, mostraErrori ? errori[nome] : undefined),
            )}
          </Riga>
        ))}
      </section>
      <div className="veloce-resto">
        {immagini.copertina && (
          <CopertinaPronta
            foto={immagini.copertina}
            ritocco={bozza.ritocco ?? RITOCCO_INIZIALE}
            altezza={7}
            alt="La copertina come sarà salvata"
          />
        )}
        {io && (
          <div className="modulo">
            <SceltaLettura
              stato={bozza.lettura.stato}
              voto={bozza.lettura.voto}
              scegli={(punto, voto) => sessione.imposta({ lettura: { stato: punto, voto } })}
            />
          </div>
        )}
      </div>
      {bozza.ritocco?.dubbi && <p className="avviso-foto">{BORDI_DUBBI}</p>}
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
      <BarraSalva
        restano={daVedere.length}
        vaiAlPrimo={() => daVedere[0] && vaiA(daVedere[0])}
        occupate={false}
        salvo={fase === 'salvo'}
        salva={salva}
      >
        <button
          type="button"
          className="secondario"
          onClick={() => sessione.imposta({ passo: 'foto' })}
        >
          Torna alle foto
        </button>
      </BarraSalva>
    </div>
  );
}
