import { type FormEvent, type ReactNode, useState } from 'react';
import { CONFIG } from '../../config';
import { giorniA, oggi } from '../../dominio/date';
import { ErroreSync, tokenPlausibile } from '../../sync/github';

const DURATA = 365;
/** GitHub apre il modulo già compilato: resta da scegliere la repository, che il link non può dire. */
const NUOVO_TOKEN = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({
  name: 'GoodLibrary',
  description: 'Accesso dell’app GoodLibrary alle librerie del circolo',
  target_name: CONFIG.organizzazione,
  expires_in: String(DURATA),
  contents: 'write',
})}`;
/** Dove si vedono le scadenze, e si eliminano i token che non servono più. */
export const I_MIEI_TOKEN = 'https://github.com/settings/personal-access-tokens';

const traUnAnno = () => oggi(new Date(Date.now() + DURATA * 86_400_000));

/** Vuota va bene: un token può non scadere. */
export const scadenzaPassata = (scadenza: string): boolean =>
  scadenza !== '' && giorniA(scadenza) <= 0;

/** Come si crea il proprio token, e dove incollarlo: per collegarsi e per cambiarlo. */
export function ModuloToken({
  prima,
  azione,
  salva,
}: {
  /** Un passo in più, all'inizio. */
  prima?: ReactNode;
  azione: string;
  /** `null` se il token non scade. */
  salva: (token: string, scadenza: string | null) => Promise<void>;
}) {
  const [token, setToken] = useState('');
  const [scadenza, setScadenza] = useState(traUnAnno);
  const [errore, setErrore] = useState<string | null>(null);
  const [attesa, setAttesa] = useState(false);

  async function invia(evento: FormEvent) {
    evento.preventDefault();
    const pulito = token.trim();
    if (!tokenPlausibile(pulito)) {
      setErrore(
        'Questo non sembra un token adatto. Deve iniziare con «github_pat_» ed essere copiato per intero.',
      );
      return;
    }
    if (scadenzaPassata(scadenza)) {
      setErrore('La scadenza deve essere una data futura.');
      return;
    }
    setErrore(null);
    setAttesa(true);
    try {
      await salva(pulito, scadenza || null);
    } catch (problema) {
      setErrore(problema instanceof ErroreSync ? problema.message : 'Collegamento non riuscito.');
      setAttesa(false);
    }
  }

  return (
    <>
      <ol className="passi">
        {prima && <li>{prima}</li>}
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
      <form className="modulo" onSubmit={(evento) => void invia(evento)}>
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
        <label>
          Scade il
          <input
            type="date"
            value={scadenza}
            onChange={(evento) => setScadenza(evento.target.value)}
            aria-describedby="nota-scadenza"
          />
        </label>
        <p id="nota-scadenza" className="nota">
          Controlla che sia la data scritta da GitHub accanto al token: l’app non può leggerla, e ti
          avvisa 30 giorni prima. Se il token non scade, lasciala vuota.
        </p>
        {errore && (
          <p role="alert" className="errore">
            {errore}
          </p>
        )}
        <button type="submit" disabled={attesa}>
          {attesa ? 'Controllo il token…' : azione}
        </button>
      </form>
    </>
  );
}
