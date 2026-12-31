import { useEffect, useState } from 'react';
import { chiediPersistenza, type EsitoPersistenza } from '../../archivio/persistenza';
import { giaDritta } from '../../dominio/crea';
import { eMio } from '../../dominio/stesso';
import { AvvisoSafari } from '../aiuto/AvvisoSafari';
import { AnniInLibri } from '../anno/AnniInLibri';
import {
  ASPETTI,
  type Aspetto,
  scegliAspetto,
  scegliTinta,
  useAspetto,
  useTinta,
} from '../aspetto';
import { Installa } from '../installa/Installa';
import { LaTuaLibreria } from '../latua/LaTuaLibreria';
import { TINTE } from '../tinte';
import { useVisibili } from '../visibili';
import { Collegamento } from './Collegamento';
import { PossibiliDoppioni } from './Doppioni';
import { ErroriLettura } from './ErroriLettura';
import { siPuoAnnullare } from './Raddrizza';
import { Visibilita } from './Visibilita';

const TESTI: Record<EsitoPersistenza, string> = {
  concessa: 'Sì: il browser non cancellerà i dati da solo.',
  negata: 'No: il browser potrebbe cancellare i dati. Installare l’app di solito risolve.',
  'non-supportata': 'Questo browser non permette di chiederlo.',
};

const compilatoIl = new Intl.DateTimeFormat('it-IT', {
  dateStyle: 'long',
  timeStyle: 'short',
}).format(new Date(__COMPILATO_IL__));

export function Impostazioni() {
  const [esito, setEsito] = useState<EsitoPersistenza | null>(null);
  const gestisco = useGestisco();

  useEffect(() => {
    chiediPersistenza().then(setEsito);
  }, []);

  return (
    <>
      <p>
        Come si aggiunge un libro, chi vede i tuoi, che cosa fare se cambi telefono:{' '}
        <a href="#/aiuto">apri l’Aiuto</a>.
      </p>
      <AvvisoSafari fisso />
      <Installa />
      <Collegamento />
      <PossibiliDoppioni />
      <DaRaddrizzare />
      <NumeriDiPagina />
      <AnniInLibri />
      <LaTuaLibreria />
      <SceltaAspetto />
      <Visibilita />
      {gestisco && <ErroriLettura />}
      <details>
        <summary>Informazioni tecniche</summary>
        <dl className="dati">
          <dt>Versione</dt>
          <dd>{__VERSIONE__}</dd>
          <dt>Compilata il</dt>
          <dd>
            <time dateTime={__COMPILATO_IL__}>{compilatoIl}</time>
          </dd>
          <dt>Archivio protetto</dt>
          <dd>{esito ? TESTI[esito] : 'Controllo in corso…'}</dd>
        </dl>
        {gestisco === false && <ErroriLettura />}
      </details>
    </>
  );
}

/** Serve solo a chi ha copertine salvate quando l'app conservava ancora la foto intera. */
function DaRaddrizzare() {
  const dati = useVisibili();
  const quante = dati?.libri.filter(
    (libro) => libro.copertina && eMio(libro, dati.io) && !giaDritta(libro),
  ).length;
  // Appena raddrizzate tutte, da lì si può ancora annullare.
  if (!quante && !siPuoAnnullare()) return null;
  return (
    <section aria-labelledby="da-raddrizzare">
      <h2 id="da-raddrizzare">Copertine</h2>
      <p>
        {quante
          ? 'Alcune copertine sono salvate con il tavolo intorno: si possono ritagliare sui bordi del libro.'
          : 'Le copertine sono tutte ritagliate. Finché non chiudi l’app puoi annullare.'}
      </p>
      <a className="bottone secondario" href="#/raddrizza">
        Raddrizza le copertine
      </a>
    </section>
  );
}

/** Se il circolo lo gestisce chi usa l'app; `undefined` finché non si sa. */
function useGestisco(): boolean | undefined {
  const dati = useVisibili();
  return dati && dati.io !== null && dati.gestisce === dati.io;
}

/** Il file lo prepara un comando sul computer di chi gestisce: agli altri non servirebbe. */
function NumeriDiPagina() {
  if (!useGestisco()) return null;
  return (
    <section aria-labelledby="numeri-di-pagina">
      <h2 id="numeri-di-pagina">Numeri di pagina</h2>
      <p>Riempie il campo «Pagine» dei tuoi libri che non ce l’hanno, da un file.</p>
      <a className="bottone secondario" href="#/numeri">
        Carica i numeri di pagina
      </a>
    </section>
  );
}

function SceltaAspetto() {
  const aspetto = useAspetto();
  return (
    <fieldset className="scelta-aspetto">
      <legend>
        <h2>Aspetto</h2>
      </legend>
      {(Object.keys(ASPETTI) as Aspetto[]).map((nome) => (
        <label key={nome} className="opzione">
          <input
            type="radio"
            name="aspetto"
            checked={nome === aspetto}
            onChange={() => scegliAspetto(nome, { subito: true })}
          />
          <span>
            <strong>{ASPETTI[nome].nome}</strong>
            <small>{ASPETTI[nome].descrizione}</small>
          </span>
        </label>
      ))}
      <Tinte aspetto={aspetto} />
      <p className="nota">Aspetto e colore valgono solo su questo dispositivo.</p>
    </fieldset>
  );
}

/** Le tinte dell'aspetto in uso: l'altro si ricorda la sua. */
function Tinte({ aspetto }: { aspetto: Aspetto }) {
  const tinta = useTinta();
  return (
    <fieldset className="scelta-tinta">
      <legend>Colore</legend>
      <div>
        {Object.entries(TINTE[aspetto]).map(([nome, scritta]) => (
          <label key={nome}>
            <input
              type="radio"
              // Non «colore»: è quello dell’emblema, che si sceglie nella stessa pagina.
              name="tinta-app"
              checked={nome === tinta}
              onChange={() => scegliTinta(nome)}
            />
            <span className="campione" data-campione={nome} aria-hidden="true" />
            {scritta}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
