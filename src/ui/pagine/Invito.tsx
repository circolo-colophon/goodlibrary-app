import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { istante } from '../../dominio/date';
import { ErroreSync, testoErrore } from '../../sync/github';
import { type Invito as DatiInvito, leggiInvito, trovaCodice } from '../../sync/invito';
import { FraseGestore } from '../amici/ChiGestisce';
import { archivio, esportaLibreria, servizio, useDati, useSync, visibili } from '../dati';
import { ComeInstallare } from '../installa/ComeInstallare';
import { PassoCondividi } from '../installa/PassoCondividi';
import { proponiDopoInvito } from '../installa/ricordo';
import { Copia } from '../inviti/Copia';
import { linkInvito, mettiCodice, useCodice } from '../inviti/codice';
import { ambiente, useInstalla } from '../inviti/dispositivo';
import { oraDi } from '../ora';
import { scarica } from '../scarica';
import '../inviti/inviti.css';

// Qui arriva chi non ha mai visto l'app: niente parole tecniche, e una cosa sola da fare.

/** L'ingresso: da un link, oppure incollando il codice nell'app installata. */
export function Invito() {
  const codice = useCodice();
  const { fase, io } = useSync();
  const [dove] = useState(ambiente);
  const [quiLoStesso, setQuiLoStesso] = useState(false);
  const [entrato, setEntrato] = useState(false);
  useEffect(() => {
    document.title = 'Il tuo invito - GoodLibrary';
  }, []);
  if (fase === 'avvio') return null;
  if (entrato) return <Installa />;

  const invito = codice === null ? null : leggiInvito(codice);
  if (!codice || !invito) return <Incolla sbagliato={codice !== null} />;
  if (!quiLoStesso) {
    const prosegui = () => setQuiLoStesso(true);
    if (dove === 'iphone') return <SuIPhone invito={invito} codice={codice} prosegui={prosegui} />;
    if (dove === 'interno-iphone' || dove === 'interno-android') {
      const browser = dove === 'interno-iphone' ? 'Safari' : 'Chrome';
      return <AltroBrowser codice={codice} browser={browser} prosegui={prosegui} />;
    }
  }
  const dopo = async () => {
    // Al posto di questa pagina: tornando indietro non si ritrova un invito già usato.
    if (await proponiDopoInvito()) setEntrato(true);
    else window.location.replace('#/libri');
  };
  if (io && io !== invito.id) return <CambiaPersona invito={invito} io={io} dopo={dopo} />;
  return (
    <Pagina titolo={`Ciao ${invito.nome}`}>
      <p>Qui tieni i libri che leggi: per aggiungerne uno basta fotografarlo.</p>
      <p>Dai un voto, scrivi due righe, e ritrovi tutto anche senza rete.</p>
      <p>
        Chiedi l’amicizia a chi conosci: se accetta, vedete i libri l’uno dell’altro. Nell’app i
        tuoi libri li modifichi solo tu.
      </p>
      <Entra invito={invito} dopo={dopo} />
    </Pagina>
  );
}

function Pagina({ titolo, children }: { titolo: string; children: ReactNode }) {
  const testata = useRef<HTMLHeadingElement>(null);
  // Cambiando schermata chi usa lo screen reader riparte dal titolo.
  // biome-ignore lint/correctness/useExhaustiveDependencies: conta il cambio di titolo.
  useEffect(() => {
    testata.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [titolo]);
  return (
    <>
      <h1 ref={testata} tabIndex={-1}>
        {titolo}
      </h1>
      {children}
    </>
  );
}

/** Qui l'app non riprova da sola: se bisogna aspettare, si dice fino a quando. */
function perche(problema: unknown): string {
  if (!(problema instanceof ErroreSync)) return 'Non sono riuscito a entrare. Riprova tra poco.';
  const { motivo, riprovaDopo } = problema;
  if (motivo === 'limite' && riprovaDopo) {
    return `In questo momento il circolo è troppo affollato. Riprova dopo le ${oraDi(riprovaDopo)}: il tuo invito vale ancora.`;
  }
  return testoErrore(motivo, 'invito');
}

function Entra({
  invito,
  dopo,
  fermo = false,
}: {
  invito: DatiInvito;
  dopo: () => Promise<void>;
  fermo?: boolean;
}) {
  const [attesa, setAttesa] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const entra = async () => {
    setErrore(null);
    setAttesa(true);
    try {
      await servizio.collega(invito);
      await dopo();
    } catch (problema) {
      setErrore(perche(problema));
      setAttesa(false);
    }
  };
  return (
    <>
      {/* Qui e non più su: nessuno deve poter entrare senza averlo davanti. */}
      <p>
        <FraseGestore nome={invito.gestore} />
      </p>
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
      <button
        type="button"
        className="entra"
        disabled={attesa || fermo}
        onClick={() => void entra()}
      >
        {attesa ? 'Un momento…' : 'Entra'}
      </button>
    </>
  );
}

function Incolla({ sbagliato }: { sbagliato: boolean }) {
  const [testo, setTesto] = useState('');
  const [errore, setErrore] = useState(sbagliato);
  function continua(evento: FormEvent) {
    evento.preventDefault();
    if (leggiInvito(testo)) mettiCodice(trovaCodice(testo));
    else setErrore(true);
  }
  return (
    <Pagina titolo="Incolla il tuo invito">
      <p>Va bene il codice che hai copiato, oppure tutto il messaggio che hai ricevuto.</p>
      <form className="modulo" onSubmit={continua}>
        <label>
          Il tuo invito
          <textarea
            rows={4}
            value={testo}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            onChange={(evento) => {
              setTesto(evento.target.value);
              setErrore(false);
            }}
          />
        </label>
        {errore && (
          <p role="alert" className="errore">
            Questo invito non è valido o non è completo. Chiedine uno nuovo a chi ti ha invitato.
          </p>
        )}
        <button type="submit" disabled={!testo.trim()}>
          Continua
        </button>
      </form>
      <p>
        <a href="#/libri">Continua senza invito</a>
      </p>
    </Pagina>
  );
}

/** In Safari si guarda soltanto: l'app sulla schermata Home avrà un archivio tutto suo. */
function SuIPhone({
  invito,
  codice,
  prosegui,
}: {
  invito: DatiInvito;
  codice: string;
  prosegui: () => void;
}) {
  return (
    <Pagina titolo={`Ciao ${invito.nome}`}>
      <p>
        GoodLibrary è la libreria tua e dei tuoi amici. Prima mettila sulla schermata Home: sono
        quattro passi, nell’ordine.
      </p>
      <p>
        <FraseGestore nome={invito.gestore} />
      </p>
      <ol className="passi">
        <li>
          Copia il tuo codice, ti servirà alla fine.
          <br />
          <Copia testo={codice} principale>
            Copia il codice
          </Copia>
        </li>
        <li>
          <PassoCondividi />
        </li>
        <li>
          Vai alla schermata Home e apri <strong>GoodLibrary</strong> da lì.
        </li>
        <li>Incolla il codice ed entra.</li>
      </ol>
      <details>
        <summary>Non riesci ad aggiungerla?</summary>
        <p>
          Puoi entrare anche da qui, ma se per qualche giorno non apri questa pagina il telefono può
          farti uscire.
        </p>
        <button type="button" className="secondario" onClick={prosegui}>
          Continua qui
        </button>
      </details>
    </Pagina>
  );
}

/** Il browser dentro una chat dimentica tutto: meglio passare a quello vero. */
function AltroBrowser({
  codice,
  browser,
  prosegui,
}: {
  codice: string;
  browser: 'Safari' | 'Chrome';
  prosegui: () => void;
}) {
  return (
    <Pagina titolo={`Passa a ${browser}`}>
      <p>
        Questa pagina si è aperta dentro un’altra app, che non conserverebbe i tuoi libri. Apri il
        link in {browser}:
      </p>
      <ol className="passi">
        <li>
          Copia il link.
          <br />
          <Copia testo={linkInvito(codice)} principale>
            Copia il link
          </Copia>
        </li>
        <li>
          Apri <strong>{browser}</strong>.
        </li>
        <li>Incolla il link nella barra in cui si scrivono gli indirizzi, e aprilo.</li>
      </ol>
      <p>
        <button type="button" className="secondario" onClick={prosegui}>
          Sono già in {browser}
        </button>
      </p>
    </Pagina>
  );
}

/** Qui c'è già la libreria di qualcuno: si chiede prima, e nulla di non inviato va perso. */
function CambiaPersona({
  invito,
  io,
  dopo,
}: {
  invito: DatiInvito;
  io: string;
  dopo: () => Promise<void>;
}) {
  const { login, fase } = useSync();
  const nome = useDati(leggiNome) ?? io;
  const sospese = useDati(leggiSospese);
  const [salvata, setSalvata] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  if (sospese === undefined) return null;
  const salva = async () => {
    setErrore(null);
    try {
      const { zip } = await esportaLibreria();
      scarica(zip, `goodlibrary-${io}-${istante().slice(0, 10)}.zip`);
      setSalvata(true);
    } catch {
      setErrore('Non sono riuscito a salvare la copia.');
    }
  };
  return (
    <Pagina titolo={`Entrare come ${invito.nome}?`}>
      <p>
        Su questo dispositivo c’è già la libreria di <strong>{nome}</strong>. Se continui, da qui in
        poi lo userà <strong>{invito.nome}</strong>. I libri di {nome} restano suoi.
      </p>
      {sospese > 0 && (
        <>
          <p role="alert" className="errore">
            {sospese === 1
              ? `Una modifica di ${nome} non è ancora arrivata agli altri.`
              : `${sospese} modifiche di ${nome} non sono ancora arrivate agli altri.`}{' '}
            Per non perderle, {login ? 'inviale ora oppure salvane una copia' : 'salvane una copia'}
            .
          </p>
          <div className="azioni">
            {login && (
              <button
                type="button"
                disabled={fase === 'in-corso'}
                onClick={() => void servizio.sincronizza()}
              >
                {fase === 'in-corso' ? 'Invio…' : 'Inviale ora'}
              </button>
            )}
            <button type="button" className="secondario" onClick={() => void salva()}>
              Salva una copia
            </button>
            <span role="status">{salvata && 'Copia salvata.'}</span>
          </div>
        </>
      )}
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
      <Entra invito={invito} dopo={dopo} fermo={sospese > 0 && !salvata} />
      <p>
        <a href="#/libri">No, resto {nome}</a>
      </p>
    </Pagina>
  );
}

const leggiSospese = () => servizio.inSospeso();
const leggiNome = async () => {
  const io = await archivio.chiUsa();
  return (await visibili.mioProfilo())?.nome || io;
};

/** Si propone dopo essere entrati: se l'archivio è lo stesso, nell'app i libri sono già lì. */
function Installa() {
  const { esito } = useInstalla();
  return (
    <Pagina titolo="Fatto, eccoti dentro">
      <p>Metti GoodLibrary tra le tue app: si apre dalla sua icona, anche senza rete.</p>
      <ComeInstallare />
      <p>
        <a href="#/libri">
          {esito === 'accettata' ? 'Vai alla tua libreria' : 'Continua senza installare'}
        </a>
      </p>
    </Pagina>
  );
}
