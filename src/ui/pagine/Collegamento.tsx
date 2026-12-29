import { type FormEvent, useState } from 'react';
import { CONFIG } from '../../config';
import { ErroreSync, tokenPlausibile } from '../../sync/github';
import { BottoneConferma } from '../BottoneConferma';
import { servizio, useSync } from '../dati';
import { NomeVisibile } from './NomeVisibile';

/** GitHub apre il modulo già compilato: resta da scegliere la repository, che il link non può dire. */
const NUOVO_TOKEN = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({
  name: 'GoodLibrary',
  description: 'Accesso dell’app GoodLibrary alle librerie degli amici',
  target_name: CONFIG.organizzazione,
  expires_in: '365',
  contents: 'write',
})}`;

const dataOra = new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium', timeStyle: 'short' });

export function Collegamento() {
  const { fase, login } = useSync();
  if (fase === 'avvio') return null;
  return (
    <section aria-labelledby="titolo-collegamento">
      <h2 id="titolo-collegamento">Collegamento con gli amici</h2>
      {login ? <Collegato login={login} /> : <DaCollegare />}
    </section>
  );
}

function DaCollegare() {
  const { errore: interno } = useSync();
  const [token, setToken] = useState('');
  const [errore, setErrore] = useState<string | null>(null);
  const [attesa, setAttesa] = useState(false);

  async function collega(evento: FormEvent) {
    evento.preventDefault();
    const pulito = token.trim();
    if (!tokenPlausibile(pulito)) {
      setErrore(
        'Questo non sembra un token adatto. Deve iniziare con «github_pat_» ed essere copiato per intero.',
      );
      return;
    }
    setErrore(null);
    setAttesa(true);
    try {
      await servizio.collega(pulito);
    } catch (problema) {
      setErrore(problema instanceof ErroreSync ? problema.message : 'Collegamento non riuscito.');
      setAttesa(false);
    }
  }

  return (
    <>
      <p>
        Per mostrare la tua libreria agli amici, e vedere le loro, l’app usa una repository privata
        su GitHub. Le serve un token, una specie di password che vale solo per quella.
      </p>
      {interno && <p role="alert">{interno.testo}</p>}
      <ol className="passi">
        <li>
          Su iPhone, prima aggiungi l’app alla schermata Home e continua da lì: Safari e l’app
          installata non condividono i dati.
        </li>
        <li>
          Apri{' '}
          <a href={NUOVO_TOKEN} target="_blank" rel="noreferrer">
            la pagina di GitHub per creare il token
          </a>
          . Nome, scadenza e permessi sono già compilati.
        </li>
        <li>
          Controlla che <strong>Resource owner</strong> sia <strong>{CONFIG.organizzazione}</strong>
          , non il tuo account.
        </li>
        <li>
          In <strong>Repository access</strong> scegli <strong>Only select repositories</strong> e
          poi solo <strong>{CONFIG.repositoryDati}</strong>.
        </li>
        <li>
          In <strong>Permissions</strong> deve esserci <strong>Contents: Read and write</strong>.
          Metadata si aggiunge da sola; non serve altro.
        </li>
        <li>
          Premi <strong>Generate token</strong>, copialo e incollalo qui. GitHub lo mostra una volta
          sola.
        </li>
      </ol>
      <form className="modulo" onSubmit={collega}>
        {/* Senza `name`: un invio del modulo fatto dal browser non lo metterebbe nell'indirizzo. */}
        <label>
          Token
          <input
            type="password"
            value={token}
            onChange={(evento) => setToken(evento.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="github_pat_…"
            aria-describedby="nota-token"
            required
          />
        </label>
        <p id="nota-token" className="nota">
          Resta su questo dispositivo e va solo a GitHub. Non mandarlo a nessuno.
        </p>
        {errore && (
          <p role="alert" className="errore">
            {errore}
          </p>
        )}
        <button type="submit" disabled={attesa}>
          {attesa ? 'Controllo il token…' : 'Collega'}
        </button>
      </form>
    </>
  );
}

function Collegato({ login }: { login: string }) {
  const { fase, conteggi, errore, avanzamento, ultima, scarti } = useSync();
  const { daInviare, conflitti, soloQui } = conteggi;
  return (
    <>
      <p>
        Collegato come <strong>{login}</strong>.{' '}
        {ultima
          ? `Ultima sincronizzazione: ${dataOra.format(new Date(ultima))}.`
          : 'Non ancora sincronizzato.'}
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
      <NomeVisibile login={login} />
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
          {fase === 'in-corso' ? 'Sincronizzo…' : 'Sincronizza ora'}
        </button>
        <BottoneConferma
          domanda={
            <>
              Il token verrà cancellato da questo dispositivo. I libri restano qui
              {daInviare > 0 && `, comprese ${daInviare} modifiche che gli amici non vedono ancora`}
              .
            </>
          }
          conferma="Sì, scollega"
          esegui={() => void servizio.scollega()}
        >
          Scollega
        </BottoneConferma>
      </div>
      {scarti.length > 0 && (
        <details>
          <summary>File con problemi: {scarti.length}</summary>
          <p className="nota">
            Questi file su GitHub non si possono leggere. Gli altri si sincronizzano lo stesso.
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
      <p>
        <a href="#/prova-sync">Pagina di prova della sincronizzazione</a>
      </p>
    </>
  );
}
