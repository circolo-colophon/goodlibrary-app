import { STATI } from '../../dominio/schemi';
import { sessione, useSync } from '../dati';
import { NOMI_STATI } from '../libreria/testi';
import { SceltaVoto } from '../Voto';
import type { Salvato } from './sessione';

/** Si chiede quando il libro è già salvato: chi non vuole rispondere non perde tempo. */
export function MiaLettura({ salvato, errore }: { salvato: Salvato; errore: string | null }) {
  const { login } = useSync();
  const { lettura } = salvato;
  return (
    <section aria-labelledby="mia-lettura" className="modulo">
      <h2 id="mia-lettura">La tua lettura</h2>
      {login ? (
        <>
          <label>
            A che punto sei (facoltativo)
            <select
              value={lettura?.stato ?? ''}
              onChange={(evento) => {
                const stato = STATI.find((s) => s === evento.target.value) ?? null;
                void sessione.valuta(stato, lettura?.voto ?? null, login);
              }}
            >
              <option value="">Non lo indico</option>
              {STATI.map((s) => (
                <option key={s} value={s}>
                  {NOMI_STATI[s]}
                </option>
              ))}
            </select>
          </label>
          {lettura && (
            <SceltaVoto
              voto={lettura.voto}
              scegli={(voto) => void sessione.valuta(lettura.stato, voto, login)}
            />
          )}
          <p className="nota">Si salva appena scegli.</p>
        </>
      ) : (
        <p>
          Per indicare a che punto sei e dare un voto,{' '}
          <a href="#/impostazioni">collega prima GitHub</a> e poi torna qui.
        </p>
      )}
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
    </section>
  );
}
