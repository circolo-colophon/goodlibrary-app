import { DESTINAZIONI, type Destinazione } from '../../dominio/schemi';
import { NOMI_STATI } from '../libreria/testi';
import { SceltaVoto } from '../Voto';

/** A che punto si è con un libro appena aggiunto, e il voto. Tutto facoltativo. */
export function SceltaLettura({
  stato,
  voto,
  scegli,
}: {
  stato: Destinazione | null;
  voto: number | null;
  scegli: (stato: Destinazione | null, voto: number | null) => void;
}) {
  return (
    <>
      <label>
        A che punto sei (facoltativo)
        <select
          value={stato ?? ''}
          onChange={(evento) => {
            const nuovo = DESTINAZIONI.find((s) => s === evento.target.value) ?? null;
            scegli(nuovo, nuovo && voto);
          }}
        >
          <option value="">Non lo indico</option>
          {DESTINAZIONI.map((s) => (
            <option key={s} value={s}>
              {NOMI_STATI[s]}
            </option>
          ))}
        </select>
      </label>
      {stato && <SceltaVoto voto={voto} scegli={(nuovo) => scegli(stato, nuovo)} />}
    </>
  );
}
