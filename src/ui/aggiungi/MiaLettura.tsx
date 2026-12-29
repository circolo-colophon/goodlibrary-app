import { STATI, type Stato } from '../../dominio/schemi';
import { sessione, useSync } from '../dati';
import type { Salvato } from './sessione';

const NOMI_STATI: Record<Stato, string> = {
  'da-leggere': 'Da leggere',
  'in-lettura': 'In lettura',
  letto: 'Letto',
  abbandonato: 'Abbandonato',
};
const VOTI = Array.from({ length: 10 }, (_, i) => (i + 1) / 2);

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
            <label>
              Voto (facoltativo)
              <select
                value={lettura.voto ?? ''}
                onChange={(evento) =>
                  void sessione.valuta(lettura.stato, Number(evento.target.value) || null, login)
                }
              >
                <option value="">Nessun voto</option>
                {VOTI.map((voto) => (
                  <option key={voto} value={voto}>
                    {String(voto).replace('.', ',')} su 5
                  </option>
                ))}
              </select>
            </label>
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
