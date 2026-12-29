import { useMemo, useState } from 'react';
import { type Amico, type Attivita, amiciDi, attivita } from '../../dominio/amici';
import { dataInParole } from '../../dominio/date';
import { primeParole } from '../../dominio/diario';
import type { Libro } from '../../dominio/schemi';
import { eMio, trovaStesso } from '../../dominio/stesso';
import { AnchIo } from '../amici/AnchIo';
import { useTutti } from '../amici/dati';
import { colori, servizio, useSync } from '../dati';
import { Copertina } from '../libreria/Copertina';
import type { Fonte } from '../libreria/colori';
import { autoriDi, quantiLibri, votoInTesto } from '../libreria/testi';
import { indirizzoAmico, indirizzoLibro } from '../rotte';
import { Stelle } from '../Voto';
import '../libreria/libreria.css';
import '../diario/diario.css';
import '../amici/amici.css';

const fonte: Fonte = { copertina: (id) => servizio.copertina(id), colori };
/** Quante attività si mostrano per volta: ognuna ha la sua copertina da caricare. */
const PER_VOLTA = 30;

export function Amici() {
  const { login, fase, ultima, circolo } = useSync();
  const dati = useTutti();
  const pronti = useMemo(() => {
    if (!dati) return null;
    const { libri, letture, utenti } = dati;
    return {
      amici: amiciDi(libri, letture, utenti, login),
      notizie: attivita(libri, letture, login),
      miei: trovaStesso(libri.filter((libro) => eMio(libro, login))),
    };
  }, [dati, login]);
  if (!pronti || fase === 'avvio') return null;
  if (!login) return <DaCollegare />;
  const { amici, notizie, miei } = pronti;
  if (!amici.length) return <Solo scaricata={ultima !== null} />;
  return (
    <>
      <ul className="amici">
        {amici.map((amico) => (
          <li key={amico.login}>
            <a href={indirizzoAmico(amico.login)}>
              <strong>{amico.nome}</strong>
              <span>{quantiInComune(amico)}</span>
              {circolo?.usciti.includes(amico.login) && <small>Non è più nel circolo</small>}
            </a>
          </li>
        ))}
      </ul>
      <Notizie notizie={notizie} amici={amici} miei={miei} />
      <Invita />
    </>
  );
}

/** Per chi amministra. Gli altri non hanno modo di invitare, e non serve parlarne. */
function Invita() {
  const { tramite, chiave } = useSync();
  if (tramite !== 'token' && !chiave) return null;
  return (
    <p className="invita">
      <a className="bottone secondario" href="#/inviti">
        Invita una persona
      </a>
    </p>
  );
}

export function DaCollegare() {
  return (
    <p>
      Per vedere che cosa leggono gli amici, <a href="#/invito">usa il tuo invito</a>.
    </p>
  );
}

export const quantiInComune = ({ libri, inComune }: Amico): string =>
  libri.length
    ? `${quantiLibri(libri.length)}, ${inComune} in comune con te`
    : 'Ancora nessun libro';

/** Il primo iscritto trova la spiegazione di che cosa ci sarà, e come arrivarci. */
function Solo({ scaricata }: { scaricata: boolean }) {
  return (
    <>
      <h2>{scaricata ? 'Per ora ci sei solo tu' : 'Ancora nessun amico'}</h2>
      <p>
        Quando un’altra persona si collega, qui trovi la sua libreria: che cosa sta leggendo, i voti
        e le recensioni. Se un suo libro ce l’hai anche tu, lo copi nella tua senza rifare le foto.
      </p>
      {!scaricata && (
        <p>
          Questo dispositivo non ha ancora scaricato i libri degli altri: se qualcuno c’è già,
          comparirà dopo il primo aggiornamento.
        </p>
      )}
      <Invita />
    </>
  );
}

function Notizie({
  notizie,
  amici,
  miei,
}: {
  notizie: Attivita[];
  amici: Amico[];
  /** Dove trovo lo stesso libro nella mia libreria. */
  miei: (libro: Libro) => Libro[];
}) {
  const [quante, setQuante] = useState(PER_VOLTA);
  const nomi = new Map(amici.map((amico) => [amico.login, amico.nome]));
  return (
    <section aria-labelledby="attivita">
      <h2 id="attivita">Ultime attività</h2>
      {!notizie.length && (
        <p>Ancora nulla: qui compare quando un amico inizia, finisce o recensisce un libro.</p>
      )}
      <ul className="diario">
        {notizie.slice(0, quante).map((una) => (
          <li key={una.id}>
            <Notizia una={una} nome={nomi.get(una.lettura.utente) ?? una.lettura.utente} />
            <AnchIo libro={una.libro} mio={miei(una.libro)[0] ?? null} />
          </li>
        ))}
      </ul>
      {notizie.length > quante && (
        <button type="button" className="secondario" onClick={() => setQuante(quante + PER_VOLTA)}>
          Mostra altre attività
        </button>
      )}
    </section>
  );
}

const FATTI = {
  iniziato: 'ha iniziato',
  finito: 'ha finito',
  abbandonato: 'ha lasciato',
  recensito: 'ha recensito',
} as const;

function Notizia({
  una: { fatto, libro, lettura, data, conRecensione },
  nome,
}: {
  una: Attivita;
  nome: string;
}) {
  const conclusa = fatto === 'finito' || fatto === 'abbandonato';
  const voto = fatto === 'iniziato' ? null : lettura.voto;
  return (
    <a href={indirizzoLibro(libro.id)}>
      <Copertina libro={libro} fonte={fonte} />
      <span className="diario-testo">
        <span>
          {nome} {FATTI[fatto]}
          {conclusa && conRecensione && ' e recensito'}
        </span>
        <strong>{libro.titolo}</strong>
        <span>{autoriDi(libro)}</span>
        {data && <small>{dataInParole(data)}</small>}
        {voto && (
          <span className="diario-voto">
            <Stelle voto={voto} /> {votoInTesto(voto)}
          </span>
        )}
        {conRecensione && (
          <span className="diario-recensione">
            {lettura.spoiler
              ? 'La recensione contiene spoiler: si legge nella scheda.'
              : primeParole(lettura.recensione)}
          </span>
        )}
      </span>
    </a>
  );
}
