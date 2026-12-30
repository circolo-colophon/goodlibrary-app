import { type FormEvent, useEffect, useState } from 'react';
import type { Conflitto } from '../../sync/fondi';
import type { ConflittoAperto, Scelta } from '../../sync/locale';
import { Immagine } from '../Copertina';
import { servizio, useDati, useSync } from '../dati';

const TIPI = {
  libri: 'Libro',
  letture: 'La tua lettura di',
  utenti: 'Profilo',
  copertine: 'Copertina di',
} as const;

const CAMPI: Record<string, string> = {
  titolo: 'Titolo',
  sottotitolo: 'Sottotitolo',
  autori: 'Autori',
  curatori: 'Curatori',
  traduttori: 'Traduttori',
  editore: 'Editore',
  collana: 'Collana',
  numeroCollana: 'Numero nella collana',
  annoEdizione: 'Anno dell’edizione',
  annoPrimaEdizione: 'Anno della prima edizione',
  edizione: 'Edizione',
  ristampa: 'Ristampa',
  annoStampa: 'Anno di stampa',
  titoloOriginale: 'Titolo originale',
  pagine: 'Pagine',
  isbn: 'ISBN',
  altro: 'Altro',
  copertina: 'Ha la copertina',
  daCompletare: 'Da completare',
  uniti: 'Doppioni uniti',
  distintoDa: 'Libri diversi da questo',
  libroId: 'Libro',
  stato: 'Stato',
  inizio: 'Inizio',
  fine: 'Fine',
  voto: 'Voto',
  recensione: 'Recensione',
  spoiler: 'Contiene spoiler',
  nome: 'Nome',
};

const dataOra = new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium', timeStyle: 'short' });
const carica = () => servizio.conflitti();

export function Conflitti() {
  const conflitti = useDati(carica);
  if (!conflitti) return null;
  if (!conflitti.length) {
    return (
      <p>
        Non c’è nulla da decidere. <a href="#/libri">Torna alla libreria</a>
      </p>
    );
  }
  return (
    <>
      <p>
        Qui trovi ciò che è cambiato in modo diverso su due dispositivi. Nulla è andato perso:
        scegli quale versione tenere. Il resto si aggiorna comunque.
      </p>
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
      <h2>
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
          <legend>{CAMPI[campo] ?? campo}</legend>
          {(['locale', 'remoto'] as const).map((lato) => (
            <label key={lato} className="opzione">
              <input
                type="radio"
                name={`${conflitto.id}-${campo}`}
                checked={scelte[campo] === lato}
                onChange={() => setScelte({ ...scelte, [campo]: lato })}
              />
              <span>
                <strong>{mostra(lato === 'locale' ? locale : remoto)}</strong>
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

function mostra(valore: unknown): string {
  if (Array.isArray(valore)) return valore.length ? valore.join(', ') : '(vuoto)';
  if (valore === null || valore === undefined || valore === '') return '(vuoto)';
  if (typeof valore === 'boolean') return valore ? 'Sì' : 'No';
  return typeof valore === 'object'
    ? JSON.stringify(valore)
    : typeof valore === 'number'
      ? String(valore).replace('.', ',')
      : String(valore);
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
