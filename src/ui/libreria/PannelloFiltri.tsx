import {
  type Filtri,
  NESSUN_FILTRO,
  type Opzioni,
  quantiAttivi,
  type Scelta,
} from '../../dominio/filtri';
import { Finestra } from '../Finestra';
import { quantiLibri } from './testi';

const numero = (voto: number) => String(voto).replace('.', ',');

/** I filtri oltre allo stato. Valgono subito: la libreria dietro cambia mentre si sceglie. */
export function PannelloFiltri({
  filtri,
  opzioni,
  trovati,
  cambia,
  chiudi,
}: {
  filtri: Filtri;
  opzioni: Opzioni;
  /** Quanti libri restano. */
  trovati: number;
  cambia: (filtri: Filtri) => void;
  chiudi: () => void;
}) {
  const { voti, anni, generi, etichette, daCompletare } = opzioni;
  const metti = (parte: Partial<Filtri>) => cambia({ ...filtri, ...parte });
  return (
    <Finestra titolo="Filtri" chiudi={chiudi}>
      <div className="modulo">
        <Menu
          nome="Voto"
          tutti="Qualsiasi voto"
          valore={filtri.voto === null ? null : String(filtri.voto)}
          scelte={voti.map((voto) => ({
            valore: String(voto),
            nome: voto === 5 ? '5 su 5' : `${numero(voto)} o più`,
          }))}
          cambia={(valore) => metti({ voto: valore === null ? null : Number(valore) })}
        />
        <Menu
          nome="Anno di lettura"
          tutti="Qualsiasi anno"
          valore={filtri.anno}
          scelte={anni.map((anno) => ({ valore: anno, nome: anno }))}
          cambia={(anno) => metti({ anno })}
        />
        <Menu
          nome="Genere"
          tutti="Tutti i generi"
          valore={filtri.genere}
          scelte={generi}
          cambia={(genere) => metti({ genere })}
        />
        <Menu
          nome="Etichetta"
          tutti="Tutte le etichette"
          valore={filtri.etichetta}
          scelte={etichette}
          cambia={(etichetta) => metti({ etichetta })}
        />
        {daCompletare && (
          <label className="opzione">
            <input
              type="checkbox"
              checked={filtri.daCompletare}
              onChange={(evento) => metti({ daCompletare: evento.target.checked })}
            />
            <span>Solo i libri da completare</span>
          </label>
        )}
        <p role="status">{trovati ? quantiLibri(trovati) : 'Nessun libro con queste scelte.'}</p>
      </div>
      <div className="azioni">
        <button type="button" onClick={chiudi}>
          {trovati ? 'Mostra i libri' : 'Chiudi'}
        </button>
        {/* Resta al suo posto anche quando non serve: sparendo porterebbe via il fuoco. */}
        <button
          type="button"
          className="secondario"
          aria-disabled={!quantiAttivi(filtri)}
          onClick={() => cambia(NESSUN_FILTRO)}
        >
          Togli i filtri
        </button>
      </div>
    </Finestra>
  );
}

function Menu({
  nome,
  tutti,
  valore,
  scelte,
  cambia,
}: {
  nome: string;
  tutti: string;
  valore: string | null;
  scelte: Scelta[];
  cambia: (valore: string | null) => void;
}) {
  if (!scelte.length) return null;
  return (
    <label>
      {nome}
      <select value={valore ?? ''} onChange={(evento) => cambia(evento.target.value || null)}>
        <option value="">{tutti}</option>
        {scelte.map((scelta) => (
          <option key={scelta.valore} value={scelta.valore}>
            {scelta.nome}
          </option>
        ))}
      </select>
    </label>
  );
}
