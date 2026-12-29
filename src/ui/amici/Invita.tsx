import { type ReactNode, useState } from 'react';
import { CONFIG } from '../../config';

const { organizzazione, repositoryDati } = CONFIG;
const MEMBRI = `https://github.com/orgs/${organizzazione}/people`;
const ACCESSI = `https://github.com/${organizzazione}/${repositoryDati}/settings/access`;
const RICHIESTE = `https://github.com/organizations/${organizzazione}/settings/personal-access-token-requests`;

/** Che cosa fare perché un'altra persona compaia tra gli amici. */
export function Invita() {
  const indirizzo = `${window.location.origin}${import.meta.env.BASE_URL}`;
  const [copiato, setCopiato] = useState<boolean | null>(null);
  return (
    <>
      <ol className="passi">
        <li>
          Fatti dire il nome utente su GitHub della persona da invitare. Se non ha un account, può
          crearlo gratis.
        </li>
        <li>
          Apri <Esterno href={MEMBRI}>i membri di {organizzazione}</Esterno> e premi{' '}
          <strong>Invite member</strong>. L’invito arriva per email e scade dopo sette giorni.
        </li>
        <li>
          Quando ha accettato, apri <Esterno href={ACCESSI}>gli accessi a {repositoryDati}</Esterno>{' '}
          e aggiungi la persona con il ruolo <strong>Write</strong>.
        </li>
        <li>
          Mandale l’indirizzo dell’app: <strong className="indirizzo">{indirizzo}</strong>{' '}
          <button
            type="button"
            className="secondario"
            onClick={() =>
              void Promise.resolve()
                .then(() => navigator.clipboard.writeText(indirizzo))
                .then(
                  () => setCopiato(true),
                  () => setCopiato(false),
                )
            }
          >
            Copia l’indirizzo
          </button>
          <span role="status">
            {copiato !== null && (copiato ? ' Copiato.' : ' Non riesco a copiarlo: selezionalo.')}
          </span>
          <br />
          In Impostazioni trova i passi per collegarsi.
        </li>
        <li>
          Approva il suo token tra <Esterno href={RICHIESTE}>le richieste in attesa</Esterno>.
          Finché non lo fai, l’app le dice di aspettare.
        </li>
      </ol>
      <p className="nota">
        Inviti, accessi e token li gestisce solo chi amministra {organizzazione} su GitHub.
      </p>
    </>
  );
}

function Esterno({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}
