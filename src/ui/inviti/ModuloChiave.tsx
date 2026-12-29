import { type FormEvent, type ReactNode, useState } from 'react';
import { CONFIG } from '../../config';
import { giorniA, oggi } from '../../dominio/date';
import { ErroreSync, tokenPlausibile } from '../../sync/github';
import { leggiInvito } from '../../sync/invito';

const { organizzazione, repositoryDati } = CONFIG;
const DURATA = 365;
/** GitHub apre il modulo già compilato: resta da scegliere la repository, che il link non può dire. */
const NUOVA_CHIAVE = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({
  name: 'GoodLibrary, chiave del circolo',
  description: 'Chiave comune degli inviti di GoodLibrary',
  target_name: organizzazione,
  expires_in: String(DURATA),
  contents: 'write',
})}`;
const RICHIESTE = `https://github.com/organizations/${organizzazione}/settings/personal-access-token-requests`;

export function Esterno({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

const traUnAnno = () => oggi(new Date(Date.now() + DURATA * 86_400_000));

/** Come si crea una chiave, e dove incollarla. Serve la prima volta, per rinnovarla e per cambiarla. */
export function ModuloChiave({
  salva,
  azione,
}: {
  /** `nuova` conferma che si vuole sostituire quella in uso. */
  salva: (chiave: string, scadenza: string, nuova: boolean) => Promise<void>;
  azione: string;
}) {
  const [testo, setTesto] = useState('');
  const [scadenza, setScadenza] = useState(traUnAnno);
  const [attesa, setAttesa] = useState(false);
  const [errore, setErrore] = useState<{ testo: string; diversa: boolean } | null>(null);

  async function invia(nuova: boolean) {
    // Chi l'ha già usata altrove può incollare un link d'invito: la chiave è lì dentro.
    const chiave = leggiInvito(testo)?.token ?? testo.trim();
    const dire = (frase: string, diversa = false) => setErrore({ testo: frase, diversa });
    if (!tokenPlausibile(chiave)) {
      dire('Questa non sembra una chiave. Deve iniziare con «github_pat_» ed essere intera.');
      return;
    }
    if (!scadenza || giorniA(scadenza) <= 0) {
      dire('La scadenza deve essere una data futura.');
      return;
    }
    setErrore(null);
    setAttesa(true);
    try {
      await salva(chiave, scadenza, nuova);
      setTesto('');
    } catch (problema) {
      const diversa = problema instanceof ErroreSync && problema.motivo === 'chiave-diversa';
      dire(problema instanceof Error ? problema.message : 'Non riuscito.', diversa);
    }
    setAttesa(false);
  }

  return (
    <>
      <ol className="passi">
        <li>
          Entra in GitHub con l’<strong>account di servizio</strong>, non con il tuo. In una
          finestra privata non devi uscire dal tuo.
        </li>
        <li>
          Lì apri <Esterno href={NUOVA_CHIAVE}>la pagina per creare il token</Esterno>. Nome,
          scadenza e permessi sono già compilati.
        </li>
        <li>
          Controlla che <strong>Resource owner</strong> sia <strong>{organizzazione}</strong>. In{' '}
          <strong>Repository access</strong> scegli <strong>Only select repositories</strong> e solo{' '}
          <strong>{repositoryDati}</strong>. Tra i permessi basta{' '}
          <strong>Contents: Read and write</strong>.
        </li>
        <li>
          Premi <strong>Generate token</strong> e copialo: GitHub lo mostra una volta sola.
        </li>
        <li>
          Con il tuo account approvalo tra{' '}
          <Esterno href={RICHIESTE}>le richieste in attesa</Esterno>, se compare.
        </li>
        <li>Incollalo qui.</li>
      </ol>
      <form
        className="modulo"
        onSubmit={(evento: FormEvent) => {
          evento.preventDefault();
          void invia(false);
        }}
      >
        {/* Senza `name`: un invio del modulo fatto dal browser non la metterebbe nell'indirizzo. */}
        <label>
          Chiave del circolo
          <input
            type="password"
            value={testo}
            onChange={(evento) => setTesto(evento.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="github_pat_…"
            required
          />
        </label>
        <label>
          Scade il
          <input
            type="date"
            value={scadenza}
            onChange={(evento) => setScadenza(evento.target.value)}
            required
          />
        </label>
        <p className="nota">
          Controlla che sia la data scritta da GitHub accanto al token: l’app non può leggerla.
        </p>
        {errore && (
          <p role="alert" className="errore">
            {errore.testo}
          </p>
        )}
        <div className="azioni">
          <button type="submit" disabled={attesa}>
            {attesa ? 'Controllo la chiave…' : azione}
          </button>
          {errore?.diversa && (
            <button
              type="button"
              className="secondario"
              disabled={attesa}
              onClick={() => void invia(true)}
            >
              È nuova: usala
            </button>
          )}
        </div>
      </form>
    </>
  );
}
