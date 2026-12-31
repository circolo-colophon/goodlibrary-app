import { type FormEvent, useMemo, useState } from 'react';
import { dataInParole, giorniA } from '../../dominio/date';
import type { Utente } from '../../dominio/schemi';
import { type Circolo, passaggio, stessoNome } from '../../sync/circolo';
import { NOME_MASSIMO } from '../../sync/invito';
import type { StatoServizio } from '../../sync/servizio';
import { BottoneConferma } from '../BottoneConferma';
import { servizio, useSync } from '../dati';
import { Medaglione } from '../emblemi/Medaglione';
import { PREAVVISO } from '../IndicatoreSync';
import { MandaLink } from '../inviti/MandaLink';
import { Esterno, ModuloChiave } from '../inviti/ModuloChiave';
import { useVisibili } from '../visibili';
import { DaCollegare } from './Amici';
import '../inviti/inviti.css';

/** Ciò che resta da fare compare in cima alla pagina: ci si porta chi ha appena finito in fondo. */
const mostraIlResto = () => document.getElementById('dopo-il-cambio')?.focus();

const TOKEN = 'https://github.com/settings/personal-access-tokens';

/** Per chi amministra: persone, link e chiave del circolo. */
export function Inviti() {
  const { fase, login, tramite, chiave, circolo } = useSync();
  const dati = useVisibili();
  const [annullato, setAnnullato] = useState<string | null>(null);
  if (!dati || fase === 'avvio') return null;
  if (!login) return <DaCollegare />;
  if (tramite !== 'token' && !chiave) {
    return <p>Gli inviti li manda chi ha creato il circolo: chiedi a chi ti ha invitato.</p>;
  }
  if (!chiave || !circolo) return <PrimaVolta />;
  const { maiEntrati } = dati;
  const altri = dati.utenti
    .filter((utente) => utente.login !== login)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
  const dentro = altri.filter((utente) => !circolo.usciti.includes(utente.login));
  const usciti = altri.filter((utente) => circolo.usciti.includes(utente.login));
  return (
    <>
      {chiave.daEliminare && (
        <DopoIlCambio persone={dentro} circolo={circolo} maiEntrati={maiEntrati} />
      )}
      <NuovaPersona utenti={dati.utenti} circolo={circolo} io={login} maiEntrati={maiEntrati} />
      <p role="status">{annullato && `L’invito per ${annullato} è annullato.`}</p>
      {dentro.length > 0 && (
        <section aria-labelledby="persone">
          <h2 id="persone">Nel circolo</h2>
          <ul className="persone">
            {dentro.map((utente) => (
              <Persona
                key={utente.login}
                utente={utente}
                maiEntrati={maiEntrati}
                annullato={() => setAnnullato(utente.nome)}
              />
            ))}
          </ul>
        </section>
      )}
      {usciti.length > 0 && <Usciti persone={usciti} />}
      {/* Cambiata la chiave, il modulo si richiude. */}
      <LaChiave key={circolo.impronta} chiave={chiave} />
    </>
  );
}

function PrimaVolta() {
  return (
    <>
      <p>
        Chi inviti entra con un link, senza account e senza password. Nel link c’è la{' '}
        <strong>chiave del circolo</strong>, la stessa per tutti: va preparata una volta sola.
      </p>
      <Conseguenze />
      <h2>Prepara la chiave</h2>
      <ModuloChiave
        azione="Usa questa chiave"
        salva={(chiave, scadenza, nuova) => servizio.impostaChiave(chiave, scadenza, { nuova })}
      />
      <p className="nota">
        Resta solo su questo dispositivo e nei link che mandi. Se l’hai già usata su un altro, puoi
        incollare uno dei link d’invito al posto della chiave.
      </p>
    </>
  );
}

function Conseguenze() {
  return (
    <ul>
      <li>
        <strong>Il link è come una chiave di casa.</strong> A tenere separate le librerie è l’app,
        non GitHub: chi ha il link vede tutto e, con competenze tecniche, potrebbe modificare anche
        i libri degli altri. Mandalo in privato, solo a chi ti fidi. Se succede qualcosa, la
        cronologia permette di recuperare.
      </li>
      <li>
        <strong>La chiave è di tutti.</strong> Per togliere l’accesso a una persona bisogna
        cambiarla, e mandare un link nuovo a tutti gli altri.
      </li>
    </ul>
  );
}

/** Esegue un lavoro in rete raccontando se è in corso e se è andato male. */
function useLavoro() {
  const [attesa, setAttesa] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const prova = async (lavoro: () => Promise<void>) => {
    setErrore(null);
    setAttesa(true);
    try {
      await lavoro();
    } catch (problema) {
      setErrore(problema instanceof Error ? problema.message : 'Non riuscito.');
    }
    setAttesa(false);
  };
  const avviso = errore && (
    <p role="alert" className="errore">
      {errore}
    </p>
  );
  return { attesa, prova, avviso };
}

function NuovaPersona({
  utenti,
  circolo,
  io,
  maiEntrati,
}: {
  utenti: Utente[];
  circolo: Circolo;
  io: string;
  maiEntrati: ReadonlySet<string>;
}) {
  /** Il nome per cui si è trovato un omonimo, finché non si decide o lo si cambia. */
  const [doppio, setDoppio] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [creata, setCreata] = useState<{ id: string; nome: string } | null>(null);
  const { attesa, prova, avviso } = useLavoro();
  const crea = async (scelto: string) => {
    setCreata(await servizio.invita(scelto.trim()));
    setDoppio(null);
    setNome('');
  };
  const omonimi = doppio === null ? [] : utenti.filter((u) => stessoNome(u.nome, doppio));
  return (
    <section aria-labelledby="nuova-persona">
      <h2 id="nuova-persona">Invita una persona</h2>
      <form
        className="modulo"
        onSubmit={(evento: FormEvent) => {
          evento.preventDefault();
          void prova(async () => {
            setCreata(null);
            const trovati = await servizio.omonimi(nome);
            if (trovati.length) setDoppio(nome.trim());
            else await crea(nome);
          });
        }}
      >
        <label>
          Come si chiama
          <input
            type="text"
            value={nome}
            maxLength={NOME_MASSIMO}
            autoComplete="off"
            onChange={(evento) => {
              setNome(evento.target.value);
              setDoppio(null);
            }}
            aria-describedby="nota-cognome"
            required
          />
        </label>
        <p id="nota-cognome" className="nota">
          Meglio anche il cognome: è il nome che vedono gli altri, e devono capire chi è.
        </p>
        {avviso}
        <div className="azioni">
          <button type="submit" disabled={attesa || !nome.trim()}>
            {attesa ? 'Preparo l’invito…' : 'Prepara l’invito'}
          </button>
        </div>
      </form>
      {doppio !== null && (
        <div className="scheda" role="alert">
          {omonimi.map((utente) => (
            <Omonimo
              key={utente.login}
              utente={utente}
              sonoIo={utente.login === io}
              uscito={circolo.usciti.includes(utente.login)}
              mai={maiEntrati.has(utente.login)}
            />
          ))}
          <p>Se è un’altra persona, conviene aggiungere il cognome per distinguerle.</p>
          <button
            type="button"
            className="secondario"
            disabled={attesa}
            onClick={() => void prova(() => crea(doppio))}
          >
            È un’altra persona: invitala
          </button>
        </div>
      )}
      <div role="status">
        {creata && !circolo.annullati.includes(creata.id) && (
          <div className="scheda">
            <p>
              L’invito per <strong>{creata.nome}</strong> è pronto. Mandalo in privato.
            </p>
            <MandaLink id={creata.id} nome={creata.nome} />
          </div>
        )}
      </div>
      <details>
        <summary>Che cosa può fare chi ha il link</summary>
        <Conseguenze />
      </details>
    </section>
  );
}

/** Qualcuno ha già il nome che si sta invitando: di solito serve solo rimandargli il link. */
function Omonimo({
  utente: { login, nome },
  sonoIo,
  uscito,
  mai,
}: {
  utente: Utente;
  sonoIo: boolean;
  uscito: boolean;
  mai: boolean;
}) {
  const [link, setLink] = useState(false);
  const { attesa, prova, avviso } = useLavoro();
  if (sonoIo) {
    return (
      <p>
        <strong>{nome}</strong> è anche il tuo nome.
      </p>
    );
  }
  return (
    <>
      <p>
        <strong>{nome}</strong>{' '}
        {uscito
          ? 'c’è già, ma non è più nel circolo.'
          : mai
            ? 'ha già un invito, non ancora usato.'
            : 'è già nel circolo.'}
      </p>
      {avviso}
      {uscito ? (
        <div className="azioni">
          <button
            type="button"
            disabled={attesa}
            onClick={() => void prova(() => servizio.riammetti(login))}
          >
            Riammetti
          </button>
        </div>
      ) : link ? (
        <MandaLink id={login} nome={nome} />
      ) : (
        <div className="azioni">
          <button type="button" onClick={() => setLink(true)}>
            {mai ? 'Manda di nuovo il link' : 'Manda un link'}
          </button>
        </div>
      )}
    </>
  );
}

function Persona({
  utente,
  maiEntrati,
  annullato,
}: {
  utente: Utente;
  maiEntrati: ReadonlySet<string>;
  annullato: () => void;
}) {
  const { login: id, nome, dispositivi } = utente;
  const [aperto, setAperto] = useState<'link' | 'rimuovi' | null>(null);
  const { attesa, prova, avviso } = useLavoro();
  const mai = maiEntrati.has(utente.login);
  const stato = dispositivi.length
    ? dispositivi.length === 1
      ? 'Usa l’app su un dispositivo.'
      : `Usa l’app su ${dispositivi.length} dispositivi.`
    : mai
      ? 'Non ha ancora aperto il link.'
      : 'Usa un proprio account GitHub.';
  return (
    <li>
      <div className="con-emblema">
        <Medaglione persona={utente} misura={40} />
        <div>
          <h3>{nome}</h3>
          <p className="nota">{stato}</p>
        </div>
      </div>
      {aperto === 'link' && <MandaLink id={id} nome={nome} />}
      {avviso}
      {aperto === 'rimuovi' ? (
        <Rimuovi utente={utente} annulla={() => setAperto(null)} />
      ) : (
        <div className="azioni">
          {aperto !== 'link' && (
            <button type="button" className="secondario" onClick={() => setAperto('link')}>
              {mai ? 'Manda di nuovo il link' : 'Manda un link'}
              <span className="nascosto"> a {nome}</span>
            </button>
          )}
          {mai && !attesa && (
            <BottoneConferma
              domanda={
                <>
                  {nome} sparisce dall’elenco e la chiave non cambia. Se hai già mandato il link,
                  però, <strong>resta valido</strong>: chi lo apre entra lo stesso e ricompare qui.
                  Per bloccarlo davvero bisogna cambiare la chiave, con «Rimuovi dal circolo».
                </>
              }
              conferma="Sì, annulla l’invito"
              rinuncia="No, lascialo"
              esegui={() =>
                void prova(async () => {
                  await servizio.annullaInvito(id);
                  annullato();
                })
              }
            >
              Annulla l’invito<span className="nascosto"> a {nome}</span>
            </BottoneConferma>
          )}
          <button type="button" className="secondario" onClick={() => setAperto('rimuovi')}>
            Rimuovi dal circolo<span className="nascosto"> ({nome})</span>
          </button>
        </div>
      )}
    </li>
  );
}

function Rimuovi({ utente: { login, nome }, annulla }: { utente: Utente; annulla: () => void }) {
  return (
    <div className="scheda">
      <h4>Rimuovere {nome}?</h4>
      <p>
        {nome} ha la stessa chiave di tutti, quindi serve una chiave nuova. I suoi libri restano,
        segnati come «non più nel circolo». Si fa in tre passi:
      </p>
      <ol className="passi">
        <li>Crei la chiave nuova e la incolli qui sotto.</li>
        <li>Elimini quella vecchia: da quel momento {nome} non entra più.</li>
        <li>Mandi un link nuovo a tutti gli altri. Fino ad allora l’app non si aggiorna.</li>
      </ol>
      <ModuloChiave
        azione={`Rimuovi ${nome}`}
        salva={(chiave, scadenza) => servizio.rimuovi(login, chiave, scadenza).then(mostraIlResto)}
      />
      <button type="button" className="secondario" onClick={annulla}>
        Annulla
      </button>
    </div>
  );
}

function Usciti({ persone }: { persone: Utente[] }) {
  const { attesa, prova, avviso } = useLavoro();
  return (
    <section aria-labelledby="usciti">
      <h2 id="usciti">Non più nel circolo</h2>
      <ul className="persone">
        {persone.map(({ login, nome, emblema }) => (
          <li key={login}>
            <div className="con-emblema">
              <Medaglione persona={{ login, nome, emblema }} misura={40} />
              <h3>{nome}</h3>
            </div>
            <div className="azioni">
              <button
                type="button"
                className="secondario"
                disabled={attesa}
                onClick={() => void prova(() => servizio.riammetti(login))}
              >
                Riammetti<span className="nascosto"> {nome}</span>
              </button>
            </div>
          </li>
        ))}
      </ul>
      {avviso}
    </section>
  );
}

/** Che cosa resta da fare finché la chiave di prima esiste ancora. */
function DopoIlCambio({
  persone,
  circolo,
  maiEntrati,
}: {
  persone: Utente[];
  circolo: Circolo;
  maiEntrati: ReadonlySet<string>;
}) {
  const { passano, conLink } = useMemo(() => {
    const stati = persone.map((utente) => ({ utente, stato: passaggio(utente, circolo) }));
    return {
      passano: stati.filter(({ stato }) => stato === 'passa').map(({ utente }) => utente),
      conLink: stati
        .filter(({ utente, stato }) => stato === 'link' || maiEntrati.has(utente.login))
        .map(({ utente }) => utente),
    };
  }, [persone, circolo, maiEntrati]);
  // Con un rinnovo ci si passa da soli; dopo aver tolto qualcuno la vecchia va chiusa subito.
  const rinnovata = circolo.rinnovi.length > 0;
  return (
    <section aria-labelledby="dopo-il-cambio" className="scheda">
      <h2 id="dopo-il-cambio" tabIndex={-1}>
        La chiave è cambiata
      </h2>
      {passano.length > 0 && (
        <p>
          Non {passano.length === 1 ? 'è ancora passato' : 'sono ancora passati'} alla chiave nuova:{' '}
          <strong>{passano.map(({ nome }) => nome).join(', ')}</strong>. Succede da solo, appena
          aprono l’app su ogni dispositivo.
        </p>
      )}
      <p>
        {!rinnovata
          ? 'Elimina subito la chiave vecchia: finché esiste, chi hai tolto può ancora entrare.'
          : passano.length
            ? 'Aspetta a eliminare la chiave vecchia: a chi resta indietro servirà un link nuovo.'
            : 'Puoi eliminare la chiave vecchia.'}{' '}
        Si fa dall’account di servizio, tra <Esterno href={TOKEN}>i suoi token</Esterno>.
      </p>
      {conLink.length > 0 && (
        <>
          <h3>A chi mandare un link nuovo</h3>
          <ul className="persone">
            {conLink.map(({ login, nome, emblema }) => (
              <li key={login}>
                <div className="con-emblema">
                  <Medaglione persona={{ login, nome, emblema }} misura={40} />
                  <h4>{nome}</h4>
                </div>
                <MandaLink id={login} nome={nome} />
              </li>
            ))}
          </ul>
        </>
      )}
      <button type="button" className="secondario" onClick={() => void servizio.vecchiaEliminata()}>
        Ho eliminato la chiave vecchia
      </button>
    </section>
  );
}

function LaChiave({ chiave }: { chiave: NonNullable<StatoServizio['chiave']> }) {
  const giorni = giorniA(chiave.scadenza);
  const presto = giorni <= PREAVVISO;
  return (
    <section aria-labelledby="la-chiave">
      <h2 id="la-chiave">La chiave del circolo</h2>
      <p className={presto ? 'errore' : ''}>
        {giorni < 0 ? 'È scaduta' : 'Scade'} il {dataInParole(chiave.scadenza)}.
        {presto &&
          (giorni < 0
            ? ' Nessuno riceve più gli aggiornamenti: rinnovala, e manda a tutti un link nuovo.'
            : ' Rinnovala prima: gli altri passeranno a quella nuova senza fare nulla.')}
      </p>
      <details open={presto}>
        <summary>Rinnova la chiave</summary>
        <p>
          Prima crea quella nuova, e lascia quella vecchia: serve agli altri per passare a questa da
          soli.
        </p>
        <ModuloChiave
          azione="Rinnova"
          salva={(nuova, scadenza) => servizio.rinnovaChiave(nuova, scadenza).then(mostraIlResto)}
        />
      </details>
    </section>
  );
}
