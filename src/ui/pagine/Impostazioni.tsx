import { useEffect, useState } from 'react';
import { chiediPersistenza, type EsitoPersistenza } from '../../archivio/persistenza';
import { ASPETTI, type Aspetto, scegliAspetto, useAspetto } from '../aspetto';
import { LaTuaLibreria } from '../latua/LaTuaLibreria';
import { Collegamento } from './Collegamento';
import { PossibiliDoppioni } from './Doppioni';
import { ErroriLettura } from './ErroriLettura';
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

  useEffect(() => {
    chiediPersistenza().then(setEsito);
  }, []);

  return (
    <>
      <SceltaAspetto />
      <Collegamento />
      <Visibilita />
      <LaTuaLibreria />
      <PossibiliDoppioni />
      <h2>Copertine</h2>
      <p>
        Ritaglia sui bordi del libro le copertine salvate quando l’app conservava ancora la foto
        intera.
      </p>
      <a className="bottone secondario" href="#/raddrizza">
        Raddrizza le copertine
      </a>
      <ErroriLettura />
      <h2>Informazioni</h2>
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
    </>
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
      <p className="nota">Vale solo su questo dispositivo.</p>
    </fieldset>
  );
}
