import { type FormEvent, useEffect, useState } from 'react';
import type { Conflitto } from '../../sync/fondi';
import type { ConflittoAperto, Scelta, Sospeso } from '../../sync/locale';
import { Immagine } from '../Copertina';
import { nomeCampo, valoreCampo } from '../campi';
import { quanteCitazioni } from '../citazioni/quante';
import { archivio, servizio, useDati, useSync } from '../dati';
import { indirizzoLibro } from '../rotte';
import { LibriSpariti } from './LibriSpariti';

const TIPI = {
  libri: 'Libro',
  letture: 'La tua lettura di',
  citazioni: 'Una citazione da',
  utenti: 'Profilo',
  copertine: 'Copertina di',
} as const;

const dataOra = new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium', timeStyle: 'short' });
const carica = () => servizio.conflitti();
const caricaSospesi = () => servizio.sospesi();

export function Conflitti() {
  const conflitti = useDati(carica);
  const sospesi = useDati(caricaSospesi);
  const { allarme } = useSync();
  if (!conflitti || !sospesi) return null;
  if (!conflitti.length && !sospesi.length && !allarme) {
    return (
      <p>
        Non c’è nulla da decidere. <a href="#/libri">Torna alla libreria</a>
      </p>
    );
  }
  return (
    <>
      {allarme && <LibriSpariti allarme={allarme} />}
      {sospesi.length > 0 && <Sospesi sospesi={sospesi} />}
      {conflitti.length > 0 && (
        <p>
          Qui trovi ciò che è cambiato in modo diverso su due dispositivi. Nulla è andato perso:
          scegli quale versione tenere. Il resto si aggiorna comunque.
        </p>
      )}
      {conflitti.map((conflitto) => (
        // Una versione diversa su GitHub azzera le scelte già fatte: riguardavano altri valori.
        <Scheda
          key={`${conflitto.tipo}/${conflitto.id}/${conflitto.shaRemoto}`}
          conflitto={conflitto}
        />
      ))}
    </>
  );
}

/** Ho cancellato tutta la libreria, ma questi libri avevano modifiche che lì non si vedevano. */
function Sospesi({ sospesi }: { sospesi: Sospeso[] }) {
  const [errore, setErrore] = useState<string | null>(null);
  const decidi = (quali: Sospeso[], tieni: boolean) => {
    setErrore(null);
    const id = quali.map((voce) => voce.id);
    archivio.decidiSospesi(id, tieni).catch((problema: unknown) => {
      setErrore(problema instanceof Error ? problema.message : 'Non riuscito.');
    });
  };
  const uno = sospesi.length === 1;
  return (
    <section className="scheda" aria-labelledby="libri-sospesi">
      <h2 id="libri-sospesi">Hai cancellato la tua libreria</h2>
      <p>
        {sospesi.every(({ altrove }) => altrove)
          ? 'Nel frattempo, da un altro tuo dispositivo, avevi aggiunto o cambiato '
          : 'L’hai fatto da un altro dispositivo. Qui però c’erano modifiche non ancora inviate a '}
        {uno ? 'questo libro: vuoi tenerlo?' : `questi ${sospesi.length} libri: vuoi tenerli?`}
      </p>
      {sospesi.map((voce) => (
        <div key={voce.id} className="conferma">
          <p>
            «<a href={indirizzoLibro(voce.id)}>{voce.titolo}</a>»{conCheCosa(voce)}
          </p>
          <div className="azioni">
            <button
              type="button"
              aria-label={`Tieni «${voce.titolo}»`}
              onClick={() => decidi([voce], true)}
            >
              Tieni
            </button>
            <button
              type="button"
              className="secondario"
              aria-label={`Cancella «${voce.titolo}»`}
              onClick={() => decidi([voce], false)}
            >
              Cancella
            </button>
          </div>
        </div>
      ))}
      {!uno && (
        <div className="azioni">
          <button type="button" className="secondario" onClick={() => decidi(sospesi, true)}>
            Tieni tutti
          </button>
          <button type="button" className="secondario" onClick={() => decidi(sospesi, false)}>
            Cancella tutti
          </button>
        </div>
      )}
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
    </section>
  );
}

/** `, con una lettura e 3 citazioni`; niente se il libro è da solo. */
function conCheCosa({ letture, citazioni }: Sospeso): string {
  const parti = [
    letture && (letture === 1 ? 'una lettura' : `${letture} letture`),
    citazioni && quanteCitazioni(citazioni),
  ].filter(Boolean);
  return parti.length ? `, con ${parti.join(' e ')}` : '';
}

function Scheda({ conflitto }: { conflitto: ConflittoAperto }) {
  const [errore, setErrore] = useState<string | null>(null);
  const decidi = (scelta: Scelta) => {
    setErrore(null);
    servizio.risolvi(conflitto, scelta).catch((problema: unknown) => {
      setErrore(problema instanceof Error ? problema.message : 'Non riuscito.');
    });
  };
  return (
    <section className="scheda">
      <h2 className="titolo-libro">
        {TIPI[conflitto.tipo]} {conflitto.tipo === 'utenti' ? '' : `«${conflitto.titolo}»`}
      </h2>
      {conflitto.tipo === 'copertine' ? (
        <SceltaCopertina conflitto={conflitto} decidi={decidi} />
      ) : conflitto.locale && conflitto.remoto ? (
        <SceltaCampi conflitto={conflitto} decidi={decidi} />
      ) : (
        <SceltaCancellazione conflitto={conflitto} decidi={decidi} />
      )}
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
    </section>
  );
}

type Dati = Extract<ConflittoAperto, { campi: Conflitto[] }>;
interface Proprieta<C> {
  conflitto: C;
  decidi: (scelta: Scelta) => void;
}

function SceltaCampi({ conflitto, decidi }: Proprieta<Dati>) {
  const [scelte, setScelte] = useState<Record<string, 'locale' | 'remoto'>>({});
  const { campi } = conflitto;
  const complete = campi.every(({ campo }) => scelte[campo]);
  return (
    <form
      onSubmit={(evento: FormEvent) => {
        evento.preventDefault();
        decidi(scelte);
      }}
    >
      {campi.map(({ campo, locale, remoto }) => (
        <fieldset key={campo}>
          <legend>{nomeCampo(campo)}</legend>
          {(['locale', 'remoto'] as const).map((lato) => (
            <label key={lato} className="opzione">
              <input
                type="radio"
                name={`${conflitto.id}-${campo}`}
                checked={scelte[campo] === lato}
                onChange={() => setScelte({ ...scelte, [campo]: lato })}
              />
              <span>
                <strong>{valoreCampo(lato === 'locale' ? locale : remoto)}</strong>
                <small>{provenienza(lato, conflitto[lato])}</small>
              </span>
            </label>
          ))}
        </fieldset>
      ))}
      <button type="submit" disabled={!complete}>
        Salva le scelte
      </button>
    </form>
  );
}

function SceltaCancellazione({ conflitto, decidi }: Proprieta<Dati>) {
  const cancellatoQui = conflitto.locale === null;
  const rimasto = cancellatoQui ? 'remoto' : 'locale';
  return (
    <>
      <p>
        {cancellatoQui
          ? 'È stato cancellato su questo dispositivo, ma nel frattempo modificato altrove.'
          : 'È stato modificato su questo dispositivo, ma nel frattempo cancellato altrove.'}{' '}
        <small>{provenienza(rimasto, conflitto[rimasto])}</small>
      </p>
      <div className="azioni">
        <button type="button" onClick={() => decidi(rimasto)}>
          Tieni la versione modificata
        </button>
        <button
          type="button"
          className="secondario"
          onClick={() => decidi(cancellatoQui ? 'locale' : 'remoto')}
        >
          Cancella
        </button>
      </div>
    </>
  );
}

function SceltaCopertina({
  conflitto,
  decidi,
}: Proprieta<Extract<ConflittoAperto, { tipo: 'copertine' }>>) {
  const { stato: altra, sha } = useImmagineRemota(conflitto.shaRemoto);
  const { login } = useSync();
  return (
    <div className="due-copertine">
      <figure>
        <Immagine blob={conflitto.locale} alt="Copertina scelta qui" />
        <figcaption>Su questo dispositivo ({login})</figcaption>
        <button type="button" onClick={() => decidi('locale')}>
          Tieni questa
        </button>
      </figure>
      <figure>
        {altra ? (
          <Immagine blob={altra} alt="Copertina dall’altro dispositivo" />
        ) : (
          <p>{altra === null ? 'L’altra immagine ora non si può scaricare.' : 'Scarico…'}</p>
        )}
        <figcaption>Dall’altro dispositivo</figcaption>
        <button type="button" disabled={!altra || !sha} onClick={() => decidi('remoto')}>
          Tieni questa
        </button>
      </figure>
    </div>
  );
}

function useImmagineRemota(sha: string | null): {
  stato: Blob | null | undefined;
  sha: string | null;
} {
  const [stato, setStato] = useState<Blob | null>();
  useEffect(() => {
    let attiva = true;
    if (sha) servizio.immagine(sha).then((blob) => attiva && setStato(blob));
    return () => {
      attiva = false;
    };
  }, [sha]);
  return { stato, sha };
}

/** Chi ha scritto questa versione e quando, per quanto se ne sa. */
function provenienza(lato: 'locale' | 'remoto', dati: Dati['locale']): string {
  const chi =
    dati && ('modificatoDa' in dati ? dati.modificatoDa : 'utente' in dati && dati.utente);
  const quando = dati && 'modificatoIl' in dati && dati.modificatoIl;
  return [
    lato === 'locale' ? 'Su questo dispositivo' : 'Dall’altro dispositivo',
    chi || null,
    quando ? dataOra.format(new Date(quando)) : null,
  ]
    .filter(Boolean)
    .join(', ');
}
