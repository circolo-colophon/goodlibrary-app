import { BottoneConferma } from '../BottoneConferma';
import { servizio, useSync } from '../dati';
import { AltroDispositivo } from '../inviti/AltroDispositivo';
import { ModuloToken } from './ModuloToken';
import { NomeVisibile } from './NomeVisibile';
import { TuoToken } from './TuoToken';

const dataOra = new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium', timeStyle: 'short' });

export function Collegamento() {
  const { fase, login, tramite } = useSync();
  if (fase === 'avvio') return null;
  return (
    <section aria-labelledby="titolo-collegamento">
      <h2 id="titolo-collegamento">Collegamento con gli amici</h2>
      {login ? <Collegato login={login} conInvito={tramite === 'invito'} /> : <DaCollegare />}
    </section>
  );
}

function DaCollegare() {
  const { errore: interno } = useSync();

  return (
    <>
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
    </>
  );
}

function Collegato({ login, conInvito }: { login: string; conInvito: boolean }) {
  const { fase, conteggi, errore, allarme, avanzamento, ultima, scarti } = useSync();
  const { daInviare, conflitti, soloQui } = conteggi;
  return (
    <>
      <p>
        {conInvito ? (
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
      {errore && !allarme && conInvito && (
        <p>
          <a href="#/invito">Hai ricevuto un invito nuovo? Incollalo qui</a>
        </p>
      )}
      <NomeVisibile />
      {daInviare > 0 && <p>Modifiche da inviare: {daInviare}.</p>}
      {conflitti > 0 && (
        <p>
          <a href="#/conflitti">Scelte da fare: {conflitti}</a>
        </p>
      )}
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
      {!conInvito && <TuoToken />}
      <AltroDispositivo />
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
      {__PAGINE_DI_PROVA__ && !conInvito && (
        <p>
          <a href="#/prova-sync">Pagina di prova della sincronizzazione</a>
        </p>
      )}
    </>
  );
}
