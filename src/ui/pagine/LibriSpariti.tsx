import { useState } from 'react';
import { eMio } from '../../dominio/stesso';
import type { Allarme, Risposta } from '../../sync/allarme';
import { nomeGestore } from '../amici/ChiGestisce';
import { useAvviso } from '../avvisi';
import { BottoneConferma } from '../BottoneConferma';
import { servizio, useSync } from '../dati';
import { SalvaCopia } from '../latua/SalvaCopia';
import { useVisibili } from '../visibili';

/** «1 tuo libro», «12 tuoi libri». */
const tuoi = (n: number) => (n === 1 ? '1 tuo libro' : `${n} tuoi libri`);

/** Che cosa succederebbe aggiornando, con i numeri. */
function Conseguenze({ allarme: { riscritta, libri, toccati } }: { allarme: Allarme }) {
  const perdono = riscritta
    ? ['cambierebbe o perderebbe qualcosa', 'cambierebbero o perderebbero qualcosa']
    : ['perderebbe letture, citazioni o copertina', 'perderebbero letture, citazioni o copertina'];
  return (
    <>
      {riscritta &&
        'L’archivio del circolo è stato riportato a com’era prima, o sostituito con un altro. '}
      {libri.length > 0 && (
        <>
          Nell’archivio del circolo non ci {libri.length === 1 ? 'è' : 'sono'} più{' '}
          <strong>{tuoi(libri.length)}</strong>: aggiornando{' '}
          {libri.length === 1 ? 'sparirebbe' : 'sparirebbero'} anche da questo dispositivo.{' '}
        </>
      )}
      {toccati.length > 0 && (
        <>
          <strong>
            {libri.length > 0
              ? toccati.length === 1
                ? 'Un altro'
                : `Altri ${toccati.length}`
              : tuoi(toccati.length)}
          </strong>{' '}
          {perdono[toccati.length === 1 ? 0 : 1]}.{' '}
        </>
      )}
      {!libri.length && !toccati.length && 'Nessuno dei tuoi libri sparirebbe. '}
    </>
  );
}

/** Molti dei miei libri stanno per sparire da qui: si chiede prima di toccare qualsiasi cosa. */
export function LibriSpariti({ allarme }: { allarme: Allarme }) {
  const [errore, setErrore] = useState<string | null>(null);
  const [attesa, setAttesa] = useState(false);
  const rispondi = (risposta: Risposta) => {
    setErrore(null);
    setAttesa(true);
    servizio
      .rispondi(risposta)
      .catch(() => setErrore('Non riuscito: controlla di essere in rete e riprova.'))
      .finally(() => setAttesa(false));
  };
  const nulla = !allarme.libri.length && !allarme.toccati.length;
  return (
    <section className="scheda" aria-labelledby="libri-spariti">
      {allarme.scelta === 'tieni' ? (
        <Fermo allarme={allarme} attesa={attesa} rispondi={rispondi} />
      ) : (
        <>
          <h2 id="libri-spariti">
            {allarme.libri.length > 0
              ? 'Hai cancellato tu questi libri?'
              : 'L’archivio del circolo è cambiato'}
          </h2>
          <p>
            <Conseguenze allarme={allarme} />
            Per ora qui non è cambiato nulla.
          </p>
          <p>
            Se li hai cancellati da un altro tuo dispositivo, o se chi gestisce il circolo ti ha
            avvisato, va tutto bene. Se non ne sai nulla, tieni i tuoi libri.
          </p>
          <div className="azioni">
            <button type="button" disabled={attesa} onClick={() => rispondi('tieni')}>
              Non sono stato io, tieni i miei libri
            </button>
            <button
              type="button"
              className="secondario"
              disabled={attesa}
              onClick={() => rispondi('toglili')}
            >
              {nulla ? 'Sono stato io, continua' : 'Sono stato io, toglili anche qui'}
            </button>
          </div>
        </>
      )}
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
    </section>
  );
}

function Fermo({
  allarme,
  attesa,
  rispondi,
}: {
  allarme: Allarme;
  attesa: boolean;
  rispondi: (risposta: Risposta) => void;
}) {
  const { io } = useSync();
  const dati = useVisibili();
  const gestore = dati && nomeGestore(dati);
  const quanti = dati?.libri.filter((libro) => eMio(libro, dati.io)).length ?? 0;
  const { copertineMancanti: mancano } = allarme;
  return (
    <>
      <h2 id="libri-spariti">I tuoi libri restano qui</h2>
      <p>
        {quanti === 1 ? 'C’è ancora il tuo libro' : `Ci sono ancora tutti i tuoi ${quanti} libri`},
        con letture e recensioni. Finché nel circolo non tornano tutti, o non decidi tu, da questo
        dispositivo non parte e non arriva più nulla.
      </p>
      {dati?.gestisce && dati.gestisce === io ? (
        <p>
          <strong>Gestisci tu il circolo.</strong> Qualcuno può avere un link d’invito che non
          dovrebbe avere: per prima cosa elimina su GitHub la chiave del circolo, così nessuno entra
          più. Poi rimetti a posto i libri.
        </p>
      ) : (
        <p>
          <strong>Avvisa {gestore ?? 'chi gestisce il circolo'}</strong>
          {gestore && ', che gestisce il circolo'}: qualcuno può avere un link d’invito che non
          dovrebbe avere.
        </p>
      )}
      {mancano > 0 && (
        <p className="nota">
          {mancano === 1
            ? 'Una copertina non è ancora su questo dispositivo'
            : `${mancano} copertine non sono ancora su questo dispositivo`}
          : l’app prova a scaricarle, ma potrebbero non esserci più.
        </p>
      )}
      <div className="azioni">
        <SalvaCopia principale />
      </div>
      <p>Quando è tutto a posto, puoi rimandare i tuoi libri nel circolo.</p>
      <div className="azioni">
        <BottoneConferma
          domanda="I tuoi libri tornano nel circolo così come sono qui. Fallo solo quando chi gestisce il circolo ti dice che va bene."
          conferma="Sì, rimettili"
          esegui={() => rispondi('rimetti')}
        >
          {attesa ? 'Aggiorno…' : 'Rimetti i miei libri nel circolo'}
        </BottoneConferma>
        <BottoneConferma
          domanda="L’app si aggiorna, e ciò che non è più nel circolo sparisce anche da questo dispositivo."
          conferma="Sì, toglili anche qui"
          esegui={() => rispondi('toglili')}
        >
          Ci ho ripensato, sono stato io
        </BottoneConferma>
      </div>
    </>
  );
}

/** In ogni pagina, finché non si è risposto. */
export function AvvisoLibriSpariti() {
  const { allarme } = useSync();
  // Anche mentre è tutto fermo, dopo aver risposto: non è il momento di proporre altro.
  useAvviso('spariti', Boolean(allarme));
  if (allarme?.scelta !== 'chiedi') return null;
  const quanti = allarme.libri.length;
  return (
    <section className="scheda da-sapere" aria-label="Libri da controllare">
      <p>
        {quanti > 0 ? (
          <>
            <strong>{tuoi(quanti)}</strong> {quanti === 1 ? 'sta' : 'stanno'} per sparire da questo
            dispositivo.
          </>
        ) : (
          'I tuoi libri stanno per cambiare.'
        )}{' '}
        Per ora è tutto fermo: controlla se sei stato tu.
      </p>
      <a className="bottone" href="#/conflitti">
        Controlla
      </a>
    </section>
  );
}
