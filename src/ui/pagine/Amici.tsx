import { useMemo, useState } from 'react';
import { type Amico, type Attivita, amiciDi, attivita } from '../../dominio/amici';
import type { Relazione } from '../../dominio/amicizie';
import { cercaUguali, type Uguale } from '../../dominio/confronta';
import { dataInParole } from '../../dominio/date';
import { primeParole } from '../../dominio/diario';
import type { Libro } from '../../dominio/schemi';
import { eMio } from '../../dominio/stesso';
import { AnchIo } from '../amici/AnchIo';
import { ChiCeLHa } from '../amici/ChiCeLHa';
import { ChiGestisce } from '../amici/ChiGestisce';
import { type Decidi, Legame, useDecidi } from '../amici/Legame';
import { fonte, useSync } from '../dati';
import { Medaglione, type Persona } from '../emblemi/Medaglione';
import { Copertina } from '../libreria/Copertina';
import { autoriDi, quantiLibri, votoInTesto } from '../libreria/testi';
import { LaMiaScheda } from '../personale/LaMiaScheda';
import { indirizzoAmico, indirizzoLibro } from '../rotte';
import { Stelle } from '../Voto';
import { desideratiDi, useVisibili } from '../visibili';
import '../libreria/libreria.css';
import '../diario/diario.css';
import '../amici/amici.css';

/** Quante attività si mostrano per volta: ognuna ha la sua copertina da caricare. */
const PER_VOLTA = 30;

/** Una persona del circolo che non è un amico: se ne sanno solo il nome e l'emblema. */
interface Altro extends Persona {
  relazione: Exclude<Relazione, 'amici'>;
}

export function Amici() {
  const { login, fase, ultima, circolo } = useSync();
  const dati = useVisibili();
  const { decidi, messaggio } = useDecidi();
  const pronti = useMemo(() => {
    if (!dati) return null;
    const { libri, letture, utenti, relazioni } = dati;
    const altri: Altro[] = [];
    for (const { login, nome, emblema } of utenti) {
      const relazione = relazioni.get(login);
      if (!relazione || relazione === 'amici') continue;
      if (!circolo?.usciti.includes(login)) altri.push({ login, nome, emblema, relazione });
    }
    altri.sort((a, b) => a.nome.localeCompare(b.nome, 'it') || (a.login < b.login ? -1 : 1));
    const amici = utenti.filter((u) => relazioni.get(u.login) === 'amici');
    const mieiLibri = libri.filter((libro) => eMio(libro, login));
    const desiderati = desideratiDi(dati);
    return {
      // Il profilo nasce con la prima sincronizzazione.
      io: utenti.find((u) => u.login === login) ?? null,
      quanti: mieiLibri.filter(({ id }) => !desiderati.has(id)).length,
      amici: amiciDi(libri, letture, amici, login),
      ricevute: altri.filter(({ relazione }) => relazione === 'ricevuta'),
      altri: altri.filter(({ relazione }) => relazione !== 'ricevuta'),
      notizie: attivita(libri, letture, login),
      miei: cercaUguali(mieiLibri),
      desiderati,
    };
  }, [dati, login, circolo]);
  if (!pronti || fase === 'avvio') return null;
  if (!login) return <DaCollegare />;
  const { io, quanti, amici, ricevute, altri, notizie, miei, desiderati } = pronti;
  const solo = !amici.length && !ricevute.length && !altri.length;
  return (
    <>
      {io && <LaMiaScheda io={io} quanti={quanti} />}
      {messaggio}
      {ricevute.length > 0 && <Richieste ricevute={ricevute} decidi={decidi} />}
      {solo ? (
        <Solo scaricata={ultima !== null} />
      ) : amici.length ? (
        <>
          <ChiCeLHa amici={amici} />
          <h2>I tuoi amici</h2>
          <ul className="amici">
            {amici.map((amico) => (
              <li key={amico.login}>
                <a className="con-emblema" href={indirizzoAmico(amico.login)}>
                  <Medaglione persona={amico} misura={48} />
                  <span>
                    <strong>{amico.nome}</strong>
                    <span>{quantiInComune(amico)}</span>
                    {circolo?.usciti.includes(amico.login) && <small>Non è più nel circolo</small>}
                  </span>
                </a>
              </li>
            ))}
          </ul>
          <Notizie notizie={notizie} amici={amici} miei={miei} desiderati={desiderati} />
        </>
      ) : (
        <>
          <h2>Ancora nessun amico</h2>
          <p>
            Chiedi l’amicizia a chi conosci: se accetta, qui trovi la sua libreria, che cosa sta
            leggendo, i voti e le recensioni.
          </p>
        </>
      )}
      {altri.length > 0 && <AltrePersone altri={altri} decidi={decidi} />}
      <ChiGestisce />
      <Invita />
    </>
  );
}

function Richieste({ ricevute, decidi }: { ricevute: Altro[]; decidi: Decidi }) {
  return (
    <section aria-labelledby="richieste" className="scheda">
      <h2 id="richieste">
        {ricevute.length === 1 ? 'Una richiesta di amicizia' : 'Richieste di amicizia'}
      </h2>
      <p>Se accetti, vi vedete a vicenda: libri, voti, recensioni e attività.</p>
      <Persone persone={ricevute} decidi={decidi} />
    </section>
  );
}

function AltrePersone({ altri, decidi }: { altri: Altro[]; decidi: Decidi }) {
  return (
    <section aria-labelledby="altre-persone" className="altre-persone">
      <h2 id="altre-persone">Altre persone</h2>
      <p>Di loro vedi solo il nome e l’emblema, e loro solo i tuoi.</p>
      <Persone persone={altri} decidi={decidi} />
    </section>
  );
}

function Persone({ persone, decidi }: { persone: Altro[]; decidi: Decidi }) {
  return (
    <ul className="legami">
      {persone.map(({ relazione, ...persona }) => (
        <li key={persona.login}>
          <span className="con-emblema">
            <Medaglione persona={persona} misura={40} />
            <strong>{persona.nome}</strong>
          </span>
          <Legame persona={persona} relazione={relazione} decidi={decidi} />
        </li>
      ))}
    </ul>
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

export function quantiInComune({ libri, posseduti, inComune, altreEdizioni }: Amico): string {
  const voluti = libri.length - posseduti.length;
  const suoi = posseduti.length
    ? `${quantiLibri(posseduti.length)}, ${inComune} in comune con te${
        altreEdizioni ? ` (${altreEdizioni} in un’altra edizione)` : ''
      }`
    : 'Ancora nessun libro';
  return voluti ? `${suoi}, ${voluti} nella lista dei desideri` : suoi;
}

/** Il primo iscritto trova la spiegazione di che cosa ci sarà, e come arrivarci. */
function Solo({ scaricata }: { scaricata: boolean }) {
  return (
    <>
      <h2>{scaricata ? 'Per ora ci sei solo tu' : 'Ancora nessun amico'}</h2>
      <p>
        Quando entra un’altra persona, qui trovi il suo nome e puoi chiederle l’amicizia. Tra amici
        si vedono le librerie, i voti e le recensioni, e un libro che avete tutti e due si copia
        senza rifare le foto.
      </p>
      {!scaricata && <p>Se qualcuno c’è già, comparirà dopo il primo aggiornamento.</p>}
    </>
  );
}

function Notizie({
  notizie,
  amici,
  miei,
  desiderati,
}: {
  notizie: Attivita[];
  amici: Amico[];
  /** Dove trovo lo stesso libro nella mia libreria. */
  miei: (libro: Libro) => Uguale[];
  desiderati: ReadonlySet<string>;
}) {
  const [quante, setQuante] = useState(PER_VOLTA);
  const persone = new Map(amici.map((amico) => [amico.login, amico]));
  return (
    <section aria-labelledby="attivita">
      <h2 id="attivita">Ultime attività</h2>
      {!notizie.length && (
        <p>Ancora nulla: qui compare quando un amico inizia, finisce o recensisce un libro.</p>
      )}
      <ul className="diario">
        {notizie.slice(0, quante).map((una) => {
          const mio = miei(una.libro)[0] ?? null;
          const login = una.lettura.utente;
          return (
            <li key={una.id}>
              <Notizia una={una} chi={persone.get(login) ?? { login, nome: login }} />
              <AnchIo
                libro={una.libro}
                mio={mio}
                desiderato={mio !== null && desiderati.has(mio.libro.id)}
              />
            </li>
          );
        })}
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
  chi,
}: {
  una: Attivita;
  chi: Persona;
}) {
  const conclusa = fatto === 'finito' || fatto === 'abbandonato';
  const voto = fatto === 'iniziato' ? null : lettura.voto;
  return (
    <a href={indirizzoLibro(libro.id)}>
      <Copertina libro={libro} fonte={fonte} />
      <span className="diario-testo">
        <span className="con-emblema">
          <Medaglione persona={chi} misura={32} />
          <span>
            {chi.nome} {FATTI[fatto]}
            {conclusa && conRecensione && ' e recensito'}
          </span>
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
