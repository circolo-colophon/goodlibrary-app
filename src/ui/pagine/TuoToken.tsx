import { type FormEvent, useState } from 'react';
import { dataInParole, giorniA } from '../../dominio/date';
import { useAvviso } from '../avvisi';
import { servizio, useSync } from '../dati';
import { PREAVVISO } from '../IndicatoreSync';
import { I_MIEI_TOKEN, ModuloToken, scadenzaPassata } from './ModuloToken';
import '../amici/amici.css';

function LinkToken({ children }: { children: string }) {
  return (
    <a href={I_MIEI_TOKEN} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

/** In Impostazioni, per chi è collegato con un token suo: quando scade, e come si cambia. */
export function TuoToken() {
  const { token, errore } = useSync();
  const [aperto, setAperto] = useState<'cambia' | 'data' | null>(null);
  const [cambiato, setCambiato] = useState(false);
  if (!token) return null;
  const { scadenza } = token;
  const giorni = scadenza ? giorniA(scadenza) : null;
  const presto = giorni !== null && giorni <= PREAVVISO;
  const rifiutato = errore?.motivo === 'token-errato';
  return (
    <section aria-labelledby="il-tuo-token">
      <h3 id="il-tuo-token">Il tuo token</h3>
      <div role="status">
        {cambiato && (
          <p>
            Token cambiato. Quello di prima ora si può eliminare{' '}
            <LinkToken>dai tuoi token su GitHub</LinkToken>, se non lo usa un altro tuo dispositivo.
          </p>
        )}
      </div>
      <p className={presto ? 'errore' : ''}>
        {scadenza && giorni !== null
          ? `${giorni < 0 ? 'È scaduto' : 'Scade'} il ${dataInParole(scadenza)}.`
          : 'Non so quando scade.'}
        {presto &&
          ' Cambialo: senza un token valido non si aggiorna più nulla, ma i libri restano qui.'}
      </p>
      {aperto === 'cambia' ? (
        <>
          <p>Resti collegato, e i libri e le modifiche da inviare restano dove sono.</p>
          <ModuloToken
            azione="Usa questo token"
            salva={async (nuovo, quando) => {
              await servizio.cambiaToken(nuovo, quando);
              setAperto(null);
              setCambiato(true);
            }}
          />
          <button type="button" className="secondario" onClick={() => setAperto(null)}>
            Tieni quello di ora
          </button>
        </>
      ) : aperto === 'data' ? (
        <ModuloData
          iniziale={scadenza ?? ''}
          rinuncia="Annulla"
          salva={(data) => servizio.segnaScadenza(data).then(() => setAperto(null))}
          lascia={() => setAperto(null)}
        />
      ) : (
        <div className="azioni">
          <button
            type="button"
            className={presto || rifiutato ? undefined : 'secondario'}
            onClick={() => {
              setCambiato(false);
              setAperto('cambia');
            }}
          >
            Cambia token
          </button>
          <button type="button" className="secondario" onClick={() => setAperto('data')}>
            {scadenza ? 'Correggi la scadenza' : 'Indica la scadenza'}
          </button>
        </div>
      )}
    </section>
  );
}

function ModuloData({
  iniziale = '',
  rinuncia,
  salva,
  lascia,
}: {
  iniziale?: string;
  rinuncia: string;
  salva: (data: string) => Promise<void>;
  lascia: () => void;
}) {
  const [data, setData] = useState(iniziale);
  const [errore, setErrore] = useState<string | null>(null);
  const invia = (evento: FormEvent) => {
    evento.preventDefault();
    if (scadenzaPassata(data)) {
      setErrore('Questa data è già passata. Se il token è scaduto, cambialo in Impostazioni.');
      return;
    }
    setErrore(null);
    salva(data).catch(() => setErrore('Non sono riuscito a salvare la data.'));
  };
  return (
    <form className="modulo" onSubmit={invia}>
      <label>
        Scade il
        <input
          type="date"
          value={data}
          onChange={(evento) => setData(evento.target.value)}
          required
        />
      </label>
      <p className="nota">
        La trovi <LinkToken>tra i tuoi token su GitHub</LinkToken>, accanto al nome.
      </p>
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
      <div className="azioni">
        <button type="submit" disabled={!data}>
          Salva la scadenza
        </button>
        <button type="button" className="secondario" onClick={lascia}>
          {rinuncia}
        </button>
      </div>
    </form>
  );
}

/** A chi si era collegato quando la scadenza non si chiedeva ancora. Una risposta, e non torna più. */
export function ChiediScadenza() {
  const { token, fase } = useSync();
  const mostra = Boolean(token && token.scadenza === undefined);
  useAvviso('scadenza', fase === 'avvio' ? undefined : mostra);
  if (!mostra) return null;
  return (
    <section className="scheda da-sapere" aria-label="Scadenza del token">
      <p>
        <strong>Quando scade il tuo token di GitHub?</strong> L’app non può leggerlo da sola: se me
        lo dici, ti avviso 30 giorni prima.
      </p>
      <ModuloData
        rinuncia="Non scade, o non lo so"
        salva={(data) => servizio.segnaScadenza(data)}
        lascia={() => void servizio.segnaScadenza(null)}
      />
    </section>
  );
}
