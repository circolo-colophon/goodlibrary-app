import { type FormEvent, useState } from 'react';
import type { Lettura, Libro } from '../../dominio/schemi';
import { quanteCitazioni } from '../citazioni/quante';
import { archivio, servizio, useSync } from '../dati';
import { Finestra } from '../Finestra';
import { ricorda } from './cancellata';
import { SalvaCopia } from './SalvaCopia';

const PAROLA = 'CANCELLA';

/** Cancella tutti i propri libri. Si scrive una parola, perché un tocco solo non basti. */
export function Cancella({
  libri,
  letture,
  citazioni,
}: {
  libri: Libro[];
  letture: Lettura[];
  citazioni: number;
}) {
  const { login, conteggi } = useSync();
  const [aperta, setAperta] = useState(false);
  if (conteggi.conflitti) {
    return (
      <p className="nota">
        Per cancellare la tua libreria, prima <a href="#/conflitti">decidi le scelte in sospeso</a>.
      </p>
    );
  }
  return (
    <>
      <button
        type="button"
        className="secondario"
        onClick={() => {
          setAperta(true);
          // Così si vedono i libri aggiunti nel frattempo da un altro dispositivo.
          if (login) void servizio.sincronizza();
        }}
      >
        Cancella la mia libreria
      </button>
      {aperta && (
        <Conferma
          libri={libri.length}
          letture={letture.length}
          recensioni={letture.filter(({ recensione }) => recensione.trim()).length}
          citazioni={citazioni}
          chiudi={() => setAperta(false)}
        />
      )}
    </>
  );
}

/** `a, b e c`. */
const elenca = (parti: string[]) =>
  parti.length < 2 ? parti.join('') : `${parti.slice(0, -1).join(', ')} e ${parti.at(-1)}`;

function Conferma({
  libri,
  letture,
  recensioni,
  citazioni,
  chiudi,
}: {
  libri: number;
  letture: number;
  recensioni: number;
  citazioni: number;
  chiudi: () => void;
}) {
  const { login, io } = useSync();
  const [parola, setParola] = useState('');
  const [errore, setErrore] = useState<string | null>(null);
  const [attesa, setAttesa] = useState(false);
  const cancella = async (evento: FormEvent) => {
    evento.preventDefault();
    setErrore(null);
    setAttesa(true);
    try {
      ricorda(await archivio.cancellaLibreria());
      chiudi();
      // Una scheda aperta su un libro, o l'elenco dei doppioni, si aggiornano da soli.
    } catch (problema) {
      setErrore(problema instanceof Error ? problema.message : 'Non riuscito.');
      setAttesa(false);
    }
  };
  const altro = [
    letture && (letture === 1 ? 'una lettura' : `${letture} letture`),
    recensioni && (recensioni === 1 ? 'una recensione' : `${recensioni} recensioni`),
    citazioni && quanteCitazioni(citazioni),
  ].filter((parte) => typeof parte === 'string');
  return (
    <Finestra titolo="Cancellare la tua libreria?" chiudi={chiudi}>
      <p>
        <strong>{libri === 1 ? 'È un libro' : `Sono ${libri} libri`}</strong>
        {altro.length > 0 && `, con ${elenca(altro)}`}. Spariscono insieme alle copertine
        {login ? ', da tutti i tuoi dispositivi, e gli amici non li vedono più.' : '.'}
      </p>
      <p>
        Restano le tue amicizie, il tuo accesso e i libri che gli amici hanno aggiunto ai loro con
        «Anch’io».
      </p>
      <div className="azioni">
        <SalvaCopia principale />
      </div>
      {io && (
        <p className="nota">
          Le versioni di prima restano nella cronologia dell’archivio degli amici: l’app non le
          mostra più, ma chi ha accesso a quell’archivio può ancora ritrovarle.
          {!login && ' Ora non sei collegato: dagli altri dispositivi spariranno quando rientri.'}
        </p>
      )}
      <p className="nota">
        Puoi annullare finché non chiudi l’app. Se un altro tuo dispositivo ha modifiche non ancora
        inviate, ti chiederà che cosa farne.
      </p>
      <form className="modulo" onSubmit={(evento) => void cancella(evento)}>
        <label>
          Per confermare scrivi {PAROLA}
          <input
            type="text"
            value={parola}
            onChange={(evento) => setParola(evento.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
          />
        </label>
        {errore && (
          <p role="alert" className="errore">
            {errore}
          </p>
        )}
        <div className="azioni">
          <button type="submit" disabled={attesa || parola.trim().toUpperCase() !== PAROLA}>
            {libri === 1 ? 'Cancella il libro' : `Cancella ${libri} libri`}
          </button>
          <button type="button" className="secondario" onClick={chiudi}>
            Non cancellare
          </button>
        </div>
      </form>
    </Finestra>
  );
}
