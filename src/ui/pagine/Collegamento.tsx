import { BottoneConferma } from '../BottoneConferma';
import { servizio, useSync } from '../dati';
import { AltroDispositivo } from '../inviti/AltroDispositivo';
import { ModuloToken } from './ModuloToken';
import { TuoToken } from './TuoToken';

const dataOra = new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium', timeStyle: 'short' });

/** In cima alle Impostazioni, solo se c'è qualcosa da fare: entrare, un errore, una scelta. */
export function DaSistemare() {
  const { fase, login, tramite, conteggi, errore: problema, pausa, allarme } = useSync();
  if (fase === 'avvio') return null;
  if (!login) return <DaCollegare />;
  const { conflitti } = conteggi;
  // Di una pausa dice già tutto `InArrivo`.
  const errore = pausa ? null : problema;
  if (!errore && !allarme && !conflitti) return null;
  return (
    <div className="da-sistemare">
      {errore && (
        <p role="alert" className="errore">
          {errore.testo}
        </p>
      )}
      {allarme && (
        <p>
          <a href="#/conflitti">Controlla i tuoi libri</a>
        </p>
      )}
      {errore && !allarme && tramite === 'invito' && (
        <p>
          <a href="#/invito">Hai ricevuto un invito nuovo? Incollalo qui</a>
        </p>
      )}
      {conflitti > 0 && (
        <p>
          <a href="#/conflitti">Scelte da fare: {conflitti}</a>
        </p>
      )}
    </div>
  );
}

function DaCollegare() {
  const { errore: interno } = useSync();

  return (
    <section aria-labelledby="titolo-collegamento">
      <h2 id="titolo-collegamento">Collegamento con gli amici</h2>
      <p>Per mostrare la tua libreria agli amici, e vedere le loro, ti serve un invito.</p>
      {interno && <p role="alert">{interno.testo}</p>}
      <p>
        <a className="bottone" href="#/invito">
          Incolla il tuo invito
        </a>
      </p>
      <details>
        <summary>Ho un account GitHub</summary>
        <p>
          Chi fa parte dell’organizzazione può entrare con un proprio token, una specie di password
          che vale solo per la repository privata dei libri.
        </p>
        <ModuloToken
          prima="Con Safari, su iPhone, iPad e Mac, prima installa l’app e continua da lì: Safari e l’app installata non condividono i dati."
          azione="Collega"
          salva={(token, scadenza) => servizio.collega(token, scadenza)}
        />
      </details>
    </section>
  );
}

/** A che punto è l'aggiornamento di questo dispositivo. */
export function Aggiornamento() {
  const { fase, login, tramite, conteggi, avanzamento, ultima, scarti } = useSync();
  if (fase === 'avvio' || !login) return null;
  const { daInviare, soloQui } = conteggi;
  return (
    <>
      <p>
        {tramite === 'invito' ? (
          'Sei nel circolo degli amici.'
        ) : (
          <>
            Collegato come <strong>{login}</strong>.
          </>
        )}{' '}
        {ultima
          ? `Ultimo aggiornamento: ${dataOra.format(new Date(ultima))}.`
          : 'Non ancora aggiornato.'}
      </p>
      {avanzamento && (
        <label className="avanzamento">
          Scarico i libri: {avanzamento.fatti} di {avanzamento.totali}
          <progress value={avanzamento.fatti} max={avanzamento.totali} />
        </label>
      )}
      {daInviare > 0 && <p>Modifiche da inviare: {daInviare}.</p>}
      {soloQui > 0 && (
        <p className="nota">
          {soloQui} modifiche fatte da un’altra persona restano solo su questo dispositivo: ognuno
          invia le proprie.
        </p>
      )}
      <div className="azioni">
        <button
          type="button"
          disabled={fase === 'in-corso'}
          onClick={() => void servizio.sincronizza()}
        >
          {fase === 'in-corso' ? 'Aggiorno…' : 'Aggiorna ora'}
        </button>
      </div>
      {scarti.length > 0 && (
        <details>
          <summary>File con problemi: {scarti.length}</summary>
          <p className="nota">
            Questi file non si possono leggere. Gli altri si aggiornano lo stesso.
          </p>
          <ul>
            {scarti.map(({ percorso, motivo }) => (
              <li key={percorso}>
                <code>{percorso}</code>: {motivo}
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

/** Entrare da un altro dispositivo, il proprio accesso e, per ultimo, come si esce da questo. */
export function Accesso() {
  const { fase, login, tramite, conteggi } = useSync();
  if (fase === 'avvio' || !login) return null;
  const conInvito = tramite === 'invito';
  const { daInviare } = conteggi;
  return (
    <>
      <AltroDispositivo />
      {!conInvito && <TuoToken />}
      {__PAGINE_DI_PROVA__ && !conInvito && (
        <p>
          <a href="#/prova-sync">Pagina di prova della sincronizzazione</a>
        </p>
      )}
      <div className="azioni">
        <BottoneConferma
          domanda={
            <>
              {conInvito
                ? 'Per rientrare ti servirà il tuo invito.'
                : 'Il token verrà cancellato da questo dispositivo.'}{' '}
              I libri restano qui
              {daInviare > 0 && `, comprese ${daInviare} modifiche che gli amici non vedono ancora`}
              .
            </>
          }
          conferma={conInvito ? 'Sì, esci' : 'Sì, scollega'}
          esegui={() => void servizio.scollega()}
        >
          {conInvito ? 'Esci' : 'Scollega'}
        </BottoneConferma>
      </div>
    </>
  );
}
