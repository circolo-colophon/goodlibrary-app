import { useEffect, useState } from 'react';
import { chiediPersistenza, type EsitoPersistenza } from '../../archivio/persistenza';
import { Collegamento } from './Collegamento';
import { ErroriLettura } from './ErroriLettura';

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
      <Collegamento />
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
