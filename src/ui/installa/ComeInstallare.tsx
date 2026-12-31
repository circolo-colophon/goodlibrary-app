import { type ReactNode, useState } from 'react';
import { eMio } from '../../dominio/stesso';
import { servizio, useDati, useSync } from '../dati';
import { Copia } from '../inviti/Copia';
import { linkInvito } from '../inviti/codice';
import { type Modo, modo, SEPARATI, useInstalla } from '../inviti/dispositivo';
import { useMioInvito } from '../inviti/mioInvito';
import { SalvaCopia } from '../latua/SalvaCopia';
import { useVisibili } from '../visibili';
import { PassoCondividi } from './PassoCondividi';
import '../inviti/inviti.css';
import './installa.css';

/** Un pulsante dove il browser lo permette, altrimenti pochi passi per questo dispositivo. */
export function ComeInstallare() {
  const [come] = useState(modo);
  const { proponi, esito } = useInstalla();
  if (SEPARATI.includes(come)) return <ArchivioSeparato come={come} />;
  return (
    <div className="come-installare">
      {/* C'è sempre, anche vuota: altrimenti chi usa lo screen reader non sente l'esito. */}
      <p role="status">
        {esito === 'accettata' &&
          'Fatto. Tra un attimo trovi GoodLibrary tra le tue app: d’ora in poi aprila da lì.'}
        {esito === 'rifiutata' &&
          !proponi &&
          'Va bene, resta tutto com’è. Se cambi idea, si fa anche così.'}
      </p>
      {esito !== 'accettata' && (
        <>
          <p>Nell’app ritrovi subito i tuoi libri: non devi rientrare né copiare nulla.</p>
          {proponi || esito === 'attesa' ? (
            <button
              type="button"
              className="entra"
              disabled={!proponi}
              onClick={() => void proponi?.()}
            >
              Installa
            </button>
          ) : (
            PASSI[come]
          )}
        </>
      )}
    </div>
  );
}

const FORSE_GIA_FATTO =
  'Se la voce non c’è, forse l’hai già installata: cerca GoodLibrary tra le tue app.';

/**
 * I nomi delle voci vengono dalle guide di Google, Microsoft e Mozilla (31/12/2026), quelli di
 * Firefox dalle sue traduzioni.
 */
const PASSI: Partial<Record<Modo, ReactNode>> = {
  android: (
    <p>
      Apri il menu, i tre puntini in alto, e scegli <strong>Installa e crea scorciatoia</strong>.
      Può anche chiamarsi <strong>Aggiungi a schermata Home</strong>. {FORSE_GIA_FATTO}
    </p>
  ),
  'firefox-android': (
    <p>
      Apri il menu di Firefox, i tre puntini, e scegli{' '}
      <strong>Aggiungi app alla schermata principale</strong>. Può anche chiamarsi{' '}
      <strong>Installa</strong>.
    </p>
  ),
  'firefox-windows': (
    <p>
      Nella barra degli indirizzi, a destra, premi l’icona{' '}
      <strong>Aggiungi scheda alla barra delle applicazioni</strong>. Se non la vedi, aggiorna
      Firefox.
    </p>
  ),
  edge: (
    <p>
      Apri il menu, i tre puntini in alto a destra. In <strong>Altri strumenti</strong> cerca{' '}
      <strong>Installa questo sito come app</strong>. {FORSE_GIA_FATTO}
    </p>
  ),
  chrome: (
    <p>
      Apri il menu, i tre puntini in alto a destra. Scegli{' '}
      <strong>Trasmetti, salva e condividi</strong>, poi{' '}
      <strong>Installa questa pagina come app</strong>. {FORSE_GIA_FATTO} Se usi un altro programma,
      apri GoodLibrary con Chrome.
    </p>
  ),
};

/** L'app installata, o l'altro programma, non vede ciò che c'è qui: va detto prima dei passi. */
function ArchivioSeparato({ come }: { come: Modo }) {
  const { tramite, chiave } = useSync();
  const codice = useMioInvito();
  const altrove =
    come === 'passa-a-safari' ? 'Safari' : come === 'passa-a-chrome' ? 'Chrome' : null;
  // Chi entra con un accesso suo, e qui non ha la chiave del circolo, non ha un invito da copiare.
  const haInvito = tramite === 'invito' || chiave !== null;
  const conToken = tramite === 'token' && !haInvito;
  return (
    <>
      {altrove && (
        <p>
          {come === 'passa-a-chrome'
            ? 'Da qui GoodLibrary non si può installare: usa'
            : 'Per installare GoodLibrary conviene usare'}{' '}
          <strong>{altrove}</strong>.
        </p>
      )}
      <p>
        {altrove ? `In ${altrove} l’app parte vuota` : 'L’app installata parte vuota'}: non vede i
        libri che hai qui. Per ritrovarli ti servirà di nuovo il tuo {conToken ? 'token' : 'invito'}
        .
      </p>
      <DaNonPerdere />
      <ol className="passi">
        {haInvito ? (
          <li>
            Copia il tuo invito. Non mandarlo a nessuno: chi ce l’ha entra al posto tuo.
            <br />
            {codice ? (
              <Copia testo={linkInvito(codice)}>Copia il mio invito</Copia>
            ) : (
              // Si prepara in un attimo: intanto il posto c'è già, e nulla si sposta.
              <button type="button" className="secondario" disabled>
                Copia il mio invito
              </button>
            )}
          </li>
        ) : (
          <li>
            {conToken
              ? 'Tieni pronto il tuo token: serve di nuovo.'
              : 'Tieni pronto il tuo invito, se ne hai uno.'}
          </li>
        )}
        {come === 'iphone' && (
          <li>
            <PassoCondividi />
          </li>
        )}
        {come === 'mac' && (
          <li>
            Nel menu in cima allo schermo scegli <strong>File</strong>, poi{' '}
            <strong>Aggiungi al Dock</strong>, e conferma.
          </li>
        )}
        {altrove ? (
          <>
            <li>
              Apri <strong>{altrove}</strong>.
            </li>
            <li>
              Nella barra in cui si scrivono gli indirizzi incolla{' '}
              {haInvito
                ? 'l’invito'
                : `questo indirizzo: ${window.location.origin}${window.location.pathname}`}
              . Poi segui i passi sullo schermo.
            </li>
          </>
        ) : (
          <li>
            Apri GoodLibrary {come === 'mac' ? 'dal Dock' : 'dalla schermata Home'} e{' '}
            {conToken ? 'ricollegati da Impostazioni' : 'incolla l’invito'}.
          </li>
        )}
      </ol>
      {come === 'mac' && (
        <p className="nota">
          Non trovi «Aggiungi al Dock»? Il sistema del Mac è precedente a Sonoma: usa Chrome. Se
          Chrome ce l’hai già, conviene comunque: se non apri l’app per una settimana Safari può
          cancellare i dati di un sito, e Apple non dice se vale anche per le app nel Dock.
        </p>
      )}
    </>
  );
}

/** Ciò che è solo qui, e che dopo il passaggio non si troverebbe più. */
function DaNonPerdere() {
  const { login, fase, errore, conteggi, allarme } = useSync();
  if (fase === 'avvio') return null;
  if (!login) return <SoloQui />;
  // Dallo stato, che c'è già: leggendole dall'archivio comparirebbero dopo, spostando la pagina.
  const sospese = conteggi.daInviare + conteggi.conflitti;
  if (!sospese) return null;
  return (
    <>
      <p className="errore">
        {sospese === 1
          ? 'Una modifica non è ancora partita da qui: nell’app nuova non la troveresti.'
          : `${sospese} modifiche non sono ancora partite da qui: nell’app nuova non le troveresti.`}{' '}
        Prima di passare aspetta che partano.
      </p>
      {errore && fase !== 'in-corso' && <p>{errore.testo}</p>}
      {allarme || conteggi.conflitti > 0 ? (
        <p>
          <a href="#/conflitti">Prima c’è qualcosa da decidere</a>
        </p>
      ) : (
        <div className="azioni">
          <button
            type="button"
            disabled={fase === 'in-corso'}
            onClick={() => void servizio.sincronizza()}
          >
            {fase === 'in-corso' ? 'Invio…' : 'Inviale ora'}
          </button>
        </div>
      )}
    </>
  );
}

const leggiSospese = () => servizio.inSospeso();

/** Per chi non è collegato, o è uscito: da qui non parte nulla, e resta la copia. */
function SoloQui() {
  const { io } = useSync();
  const dati = useVisibili();
  const sospese = useDati(leggiSospese);
  if (!dati || sospese === undefined) return null;
  if (io ? !sospese : !dati.libri.some((libro) => eMio(libro, io))) return null;
  return (
    <>
      <p className="errore">
        Qui ci sono libri o modifiche che non sono da nessun’altra parte. Prima salvane una copia:
        nell’app nuova la riprendi da Impostazioni, con «Ripristina da una copia».
      </p>
      <div className="azioni">
        <SalvaCopia />
      </div>
    </>
  );
}
