import { dividiData, MESI, oggi, type PartiData } from '../../dominio/date';

/** Tre campi, perché di molte letture si ricorda solo il mese o l'anno. */
export function CampoData({
  nome,
  parti,
  errore,
  cambia,
}: {
  nome: string;
  parti: PartiData;
  errore: string | null;
  cambia: (parti: PartiData) => void;
}) {
  const id = `errore-${nome.toLowerCase()}`;
  const comuni = {
    'aria-describedby': errore ? id : undefined,
    'aria-invalid': errore ? true : undefined,
  };
  const scrivi = (parte: Partial<PartiData>) => cambia({ ...parti, ...parte });
  return (
    <fieldset className="campo-data">
      <legend>{nome}</legend>
      <div>
        <label>
          Giorno
          <input
            {...comuni}
            inputMode="numeric"
            autoComplete="off"
            maxLength={2}
            value={parti.giorno}
            onChange={(evento) => scrivi({ giorno: evento.target.value })}
          />
        </label>
        <label>
          Mese
          <select
            {...comuni}
            value={parti.mese}
            onChange={(evento) => scrivi({ mese: evento.target.value })}
          >
            <option value="">Non so</option>
            {MESI.map((mese, i) => (
              <option key={mese} value={String(i + 1).padStart(2, '0')}>
                {mese}
              </option>
            ))}
          </select>
        </label>
        <label>
          Anno
          <input
            {...comuni}
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={parti.anno}
            onChange={(evento) => scrivi({ anno: evento.target.value })}
          />
        </label>
        <button
          type="button"
          className="secondario"
          aria-label={`${nome}: oggi`}
          onClick={() => cambia(dividiData(oggi()))}
        >
          Oggi
        </button>
      </div>
      {errore && (
        <p id={id} role="alert" className="errore">
          {errore}
        </p>
      )}
    </fieldset>
  );
}
