import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { Libro } from '../../dominio/schemi';
import { eMio } from '../../dominio/stesso';
import { fotoPocoLeggibile } from '../../estrazione/citazione';
import type { Bordi } from '../../ocr/spiana';
import { BottoneConferma } from '../BottoneConferma';
import {
  type Bozza,
  bordiIncerti,
  daRiprendere,
  inLettura,
  paginaDi,
  testoDi,
} from '../citazioni/bozza';
import { CampiCitazione } from '../citazioni/Campi';
import { FotoPagina, RigheScelte } from '../citazioni/FotoPagina';
import type { StatoCitazione } from '../citazioni/sessione';
import { citazione as sessione, useCitazione } from '../dati';
import { autoriDi } from '../libreria/testi';
import { conFotocamera, PrendiFoto } from '../PrendiFoto';
import { indirizzoLibro } from '../rotte';
import { Testata } from '../Testata';
import { desideratiDi, useVisibili } from '../visibili';
import { PaginaLibro } from './PaginaLibro';
import '../citazioni/citazioni.css';

type Passo = 'inizio' | 'foto' | 'testo';

/** A che punto si è: lo dicono la foto e le righe scelte, non un altro campo da tenere in ordine. */
function passoDi({ bozza, immagine, preparo }: StatoCitazione): Passo {
  if (!bozza) return 'inizio';
  if (bozza.modo === 'mano' || bozza.estremi.length === 2) return 'testo';
  return immagine || preparo ? 'foto' : 'inizio';
}

/** Aggiunge una citazione a un mio libro, dalla foto della pagina o scrivendola. */
export function AggiungiCitazione({ id }: { id: string }) {
  const stato = useCitazione();
  const dati = useVisibili();
  const { fase, bozza, nonConservata } = stato;
  const libro = dati?.libri.find((l) => l.id === id && eMio(l, dati.io));
  const io = dati?.io ?? null;
  const voluto = dati !== undefined && desideratiDi(dati).has(id);
  const titolo = libro?.titolo;
  const possibile = libro !== undefined && io !== null && !voluto;
  const caricata = fase !== 'carico';

  useEffect(() => {
    void sessione.carica();
    return () => sessione.riposa();
  }, []);
  useEffect(() => {
    if (titolo) document.title = `Una citazione da «${titolo}» - GoodLibrary`;
  }, [titolo]);

  const aMeta = bozza && bozza.libroId !== id && daRiprendere(bozza) ? bozza.libroId : null;
  const altro = aMeta && dati?.libri.find((l) => l.id === aMeta && eMio(l, dati.io));
  /** È di un libro che non c'è più: non si potrebbe salvare. */
  const orfana = dati !== undefined && aMeta !== null && !altro;
  useEffect(() => {
    if (!possibile || !caricata) return;
    if (orfana) void sessione.butta().then(() => sessione.apri(id));
    else sessione.apri(id);
  }, [possibile, caricata, orfana, id]);

  const passo = passoDi(stato);
  const inizio = useRef<HTMLDivElement>(null);
  const precedente = useRef(passo);
  useEffect(() => {
    if (precedente.current === passo) return;
    precedente.current = passo;
    // Il campo per scrivere a mano il fuoco lo prende da sé.
    if (!inizio.current?.contains(document.activeElement)) {
      inizio.current?.focus({ preventScroll: true });
    }
    window.scrollTo(0, 0);
  }, [passo]);

  if (!dati || !caricata) return null;
  // Di un altro, o che non c'è: la stessa pagina che si vedrebbe senza «citazione».
  if (!libro) return <PaginaLibro id={id} />;
  const torna = <a href={indirizzoLibro(id)}>Torna alla scheda</a>;
  return (
    <div className="pagina">
      <Testata titolo="Nuova citazione" aggiungi={false} />
      <div ref={inizio} tabIndex={-1} className="passo-citazione">
        <p>
          <strong>{libro.titolo}</strong>
          {autoriDi(libro) && `, ${autoriDi(libro)}`}. {torna}
        </p>
        {!io ? (
          <p>
            Per salvare le citazioni, <a href="#/invito">usa il tuo invito</a>.
          </p>
        ) : voluto ? (
          <p>
            Questo libro è nella tua lista dei desideri: le citazioni si aggiungono ai libri che
            hai.
          </p>
        ) : altro ? (
          <Interrotta libro={altro} qui={id} />
        ) : (
          bozza?.libroId === id && (
            <>
              {nonConservata && (
                <p role="alert" className="errore">
                  La bozza non si riesce a conservare: se chiudi l’app ora si perde. Forse lo spazio
                  su questo dispositivo è finito.
                </p>
              )}
              {passo === 'inizio' && <Inizio stato={stato} />}
              {passo === 'foto' && <Righe stato={stato} bozza={bozza} />}
              {passo === 'testo' && <Controllo stato={stato} bozza={bozza} io={io} />}
              {daRiprendere(bozza) && <Butta libroId={id} conTesto={testoDi(bozza) !== ''} />}
            </>
          )
        )}
      </div>
    </div>
  );
}

function Interrotta({ libro, qui }: { libro: Libro; qui: string }) {
  return (
    <>
      <p>
        Hai lasciato a metà una citazione da <strong>{libro.titolo}</strong>.
      </p>
      <div className="azioni">
        <a className="bottone" href={`${indirizzoLibro(libro.id)}/citazione`}>
          Riprendi quella
        </a>
        <button
          type="button"
          className="secondario"
          onClick={() => void sessione.butta().then(() => sessione.apri(qui))}
        >
          Buttala e comincia questa
        </button>
      </div>
    </>
  );
}

function Butta({ libroId, conTesto }: { libroId: string; conTesto: boolean }) {
  const esegui = () =>
    void sessione.butta().then(() => window.location.replace(indirizzoLibro(libroId)));
  if (!conTesto) {
    return (
      <button type="button" className="come-link butta" onClick={esegui}>
        Lascia perdere
      </button>
    );
  }
  return (
    <div className="azioni">
      <BottoneConferma
        domanda="Buttare via questa citazione? Il testo non si recupera."
        conferma="Sì, butta via"
        esegui={esegui}
      >
        Butta via
      </BottoneConferma>
    </div>
  );
}

const prendi = (file: File) => void sessione.aggiungiFoto(file);

function Scatta({ rifai = false, principale = !rifai }: { rifai?: boolean; principale?: boolean }) {
  const telefono = conFotocamera();
  const nome = 'la pagina del libro';
  return (
    <>
      <PrendiFoto nome={nome} fotocamera={telefono} prendi={prendi} secondario={!principale}>
        {rifai ? 'Rifai la foto' : telefono ? 'Fotografa la pagina' : 'Scegli la foto della pagina'}
      </PrendiFoto>
      {telefono && !rifai && (
        <PrendiFoto nome={nome} fotocamera={false} prendi={prendi} secondario>
          Galleria
        </PrendiFoto>
      )}
    </>
  );
}

const AMano = () => (
  <button type="button" className="secondario" onClick={() => sessione.passaA('mano')}>
    Scrivi a mano
  </button>
);

function Inizio({ stato: { rifiutata } }: { stato: StatoCitazione }) {
  return (
    <>
      <p>
        Fotografa la pagina, poi tocca la prima e l’ultima riga della frase che vuoi tenere. Oppure
        scrivila, o incollala.
      </p>
      {rifiutata && (
        <p role="alert" className="errore">
          {rifiutata}
        </p>
      )}
      <div className="azioni">
        <Scatta />
        <AMano />
      </div>
      <p className="nota">
        Fotografa la pagina dall’alto e con buona luce. La foto si legge su questo dispositivo, non
        va da nessuna parte e si elimina quando salvi.
      </p>
    </>
  );
}

const SCEGLI = [
  'Tocca la prima riga della citazione.',
  'Ora tocca l’ultima. Se è una sola, toccala di nuovo.',
];

/** La foto, su cui scegliere le righe anche mentre la si legge. */
function Righe({ stato, bozza }: { stato: StatoCitazione; bozza: Bozza }) {
  const { immagine, preparo, sceltaIlleggibile, diSolito } = stato;
  const { foto, tocchi, estremi } = bozza;
  const legge = preparo || inLettura(foto);
  const letta = foto?.stato === 'letta';
  const persa = foto?.stato === 'illeggibile' || foto?.stato === 'errore';
  const fatti = letta ? estremi.length : tocchi.length;
  const taglio = foto?.taglio ?? null;
  const incerti = bordiIncerti(foto);
  // Se non è sicuro si vedono da soli; se no, li apre chi vuole. Una foto nuova ricomincia.
  const [chiesti, setChiesti] = useState<{ di: typeof taglio; aperti: boolean } | null>(null);
  const aperti = taglio !== null && (chiesti?.di === taglio ? chiesti.aperti : incerti);
  const [spostati, setSpostati] = useState<{ di: typeof taglio; bordi: Bordi } | null>(null);
  const nuovi = spostati && spostati.di === taglio ? spostati.bordi : null;
  const altro = taglio !== null && (taglio.accanto.sinistra || taglio.accanto.destra);
  const conFoto = !persa || (taglio !== null && incerti);
  return (
    <>
      <h2 className={persa ? undefined : 'nascosto'}>
        {persa ? 'La pagina non si legge' : 'Scegli le righe'}
      </h2>
      {persa && foto && <NonLetta foto={foto} />}
      {sceltaIlleggibile && (
        <p role="alert" className="errore">
          Queste righe non si leggono abbastanza bene, e il testo sarebbe sbagliato. Scegline altre,
          rifai la foto o scrivi la frase a mano.
        </p>
      )}
      {!persa && (
        <p role="status" className="che-fare">
          {foto?.stato === 'annullata'
            ? 'Lettura annullata. La foto è ancora qui.'
            : (SCEGLI[fatti] ?? 'Scelte. Il testo compare appena finita la lettura.')}
        </p>
      )}
      {legge && <Avanzamento foto={foto} diSolito={diSolito} />}
      {aperti && (
        <p role="status">
          {incerti && 'Non sono sicuro di dove finisca la pagina. '}
          Le due linee devono stare sui suoi bordi: se non ci stanno, trascinale.
        </p>
      )}
      <div className="azioni">
        {nuovi && !preparo && (
          <button type="button" onClick={() => sessione.usaBordi(nuovi)}>
            Rileggi tra queste linee
          </button>
        )}
        {foto?.stato === 'annullata' && (
          <button type="button" onClick={() => sessione.rileggi()}>
            Leggi la foto
          </button>
        )}
        {persa && <Scatta />}
        {!persa && <Scatta rifai />}
        <AMano />
        {legge && (
          <button type="button" className="secondario" onClick={() => sessione.annulla()}>
            Annulla la lettura
          </button>
        )}
        {taglio && conFoto && !preparo && (
          <button
            type="button"
            className="secondario"
            aria-expanded={aperti}
            onClick={() => setChiesti({ di: taglio, aperti: !aperti })}
          >
            {aperti ? 'Nascondi i bordi' : 'Sposta i bordi'}
          </button>
        )}
      </div>
      {conFoto && (
        <FotoPagina
          immagine={immagine}
          righe={foto?.righe ?? []}
          tocchi={tocchi}
          estremi={estremi}
          bordi={aperti || altro ? (nuovi ?? taglio?.bordi ?? null) : null}
          spostaBordi={aperti && !preparo ? (bordi) => setSpostati({ di: taglio, bordi }) : null}
          tocca={(punto, vista) => sessione.tocca(punto, vista)}
          toccaRiga={(riga) => sessione.toccaRiga(riga)}
        />
      )}
    </>
  );
}

function NonLetta({ foto: { stato, errore, avvisi } }: { foto: NonNullable<Bozza['foto']> }) {
  const perche = avvisi.includes('scura')
    ? 'La foto è troppo scura.'
    : avvisi.includes('sfocata')
      ? 'La foto è sfocata.'
      : 'Forse la pagina è troppo curva o storta, o la foto è presa da lontano.';
  return (
    <p role="alert">
      {stato === 'errore' ? (
        <span className="errore">La lettura non è riuscita. {errore}</span>
      ) : (
        `Il testo uscirebbe sbagliato, e non lo propongo. ${perche}`
      )}{' '}
      Puoi rifare la foto, con la pagina ben aperta e più luce, oppure scrivere la frase a mano.
    </p>
  );
}

/** Che cosa sta succedendo, e quanto manca se questo dispositivo ha già letto altre pagine. */
function Avanzamento({ foto, diSolito }: { foto: Bozza['foto']; diSolito: number | null }) {
  const legge = foto?.stato === 'lettura';
  let che: ReactNode = 'Preparo la pagina…';
  if (foto?.stato === 'attesa') che = 'La pagina aspetta di essere letta…';
  if (foto?.stato === 'motore') {
    che = 'Preparo il motore di lettura. La prima volta scarica circa 25 MB.';
  }
  if (legge) {
    che = diSolito
      ? `Leggo la pagina. Qui di solito ci metto ${Math.max(1, Math.round(diSolito / 1000))} s.`
      : 'Leggo la pagina: ci vuole qualche secondo.';
  }
  const [passati, setPassati] = useState(0);
  useEffect(() => {
    setPassati(0);
    if (!legge) return;
    const inizio = performance.now();
    const orologio = setInterval(() => setPassati(performance.now() - inizio), 250);
    return () => clearInterval(orologio);
  }, [legge]);
  // Non arriva mai in fondo da sola: a dirlo è la lettura finita.
  const quanto = legge && diSolito ? { value: Math.min(0.95, passati / diSolito) } : {};
  return (
    <div className="avanzamento">
      <span role="status">{che}</span>
      <progress aria-label="Lettura della pagina" {...quanto} />
    </div>
  );
}

/** Il testo da controllare, con sopra le righe della foto da cui viene, e il salvataggio. */
function Controllo({ stato, bozza, io }: { stato: StatoCitazione; bozza: Bozza; io: string }) {
  const { fase, errore, immagine } = stato;
  const { modo, foto, estremi, corretto, dubbi, pagina, paginaLetta, libroId } = bozza;
  const daFoto = modo === 'foto';
  const testo = testoDi(bozza);
  const campo = useRef<HTMLTextAreaElement>(null);
  const [prima = 0, ultima = 0] = estremi;
  const righe = foto?.righe.length ?? 0;
  const mostra = (pezzo: string) => {
    const da = testo.indexOf(pezzo);
    campo.current?.focus();
    campo.current?.setSelectionRange(da, da + pezzo.length);
  };
  const restano = daFoto ? dubbi.filter((dubbio) => testo.includes(dubbio)) : [];
  const tutte = (daFoto && foto?.righe) || [];
  const scelte = tutte.slice(prima, ultima + 1);
  const mescolate = scelte.some(({ sospetta }) => sospetta);
  const pocoLeggibile = fotoPocoLeggibile(scelte, tutte);
  // Prima di correggere un testo pieno di errori si sceglie. Chi ha già corretto ha già scelto.
  const [continua, setContinua] = useState(false);
  const chiede = pocoLeggibile && !continua && !corretto;
  const modulo = useRef<HTMLFormElement>(null);
  useEffect(() => {
    // Al modulo e non alla casella: sul telefono si aprirebbe la tastiera.
    if (continua) modulo.current?.focus();
  }, [continua]);
  return (
    <>
      <h2>{daFoto ? 'Controlla il testo' : 'Scrivi la citazione'}</h2>
      {daFoto && foto && (
        <>
          <RigheScelte immagine={immagine} foto={foto} estremi={estremi} />
          {!corretto && (
            <div className="sposta-righe">
              <Sposta
                nome="Inizio"
                prima={prima > 0}
                dopo={prima < ultima}
                sposta={(di) => sessione.sposta('prima', di)}
              />
              <Sposta
                nome="Fine"
                prima={ultima > prima}
                dopo={ultima < righe - 1}
                sposta={(di) => sessione.sposta('ultima', di)}
              />
            </div>
          )}
        </>
      )}
      {chiede ? (
        <>
          <p role="alert">
            La foto è poco leggibile. Nel testo ci sono probabilmente degli errori, anche dove non
            li segnalo. Conviene rifarla, con la pagina ben aperta e a fuoco vicino alla piega.
          </p>
          <div className="azioni">
            <Scatta rifai principale />
            <button type="button" className="secondario" onClick={() => setContinua(true)}>
              Continua lo stesso
            </button>
          </div>
        </>
      ) : (
        <form
          ref={modulo}
          tabIndex={-1}
          aria-label={daFoto ? 'Testo da controllare' : undefined}
          className="modulo"
          onSubmit={async (evento) => {
            evento.preventDefault();
            if (await sessione.salva(io)) window.location.replace(indirizzoLibro(libroId));
          }}
        >
          <CampiCitazione
            nodo={campo}
            testo={testo}
            pagina={paginaDi(bozza)}
            scrivi={(nuovo) => sessione.scrivi(nuovo)}
            scriviPagina={(nuova) => sessione.scriviPagina(nuova)}
            subito={!daFoto && !testo}
            notaPagina={
              pagina === null && paginaLetta !== null
                ? 'È quella letta nella foto: controllala.'
                : undefined
            }
          >
            {restano.length > 0 && (
              <div>
                <p>
                  {mescolate
                    ? 'Qui possono esserci parole della pagina accanto, o mancarne. Guarda sul libro, o tocca «Scegli altre righe» e sposta i bordi:'
                    : pocoLeggibile
                      ? 'La foto è poco leggibile: possono esserci errori anche altrove. Guarda sul libro, soprattutto qui:'
                      : 'Qui la lettura è poco sicura. Guarda sul libro:'}
                </p>
                <ul className="dubbi">
                  {restano.map((dubbio) => (
                    <li key={dubbio}>
                      <button type="button" className="secondario" onClick={() => mostra(dubbio)}>
                        {dubbio}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CampiCitazione>
          <p className="nota">La leggono anche i tuoi amici, nella scheda del libro.</p>
          {errore && (
            <p role="alert" className="errore">
              {errore}
            </p>
          )}
          <div className="azioni">
            <button type="submit" disabled={fase === 'salvo'}>
              Salva la citazione
            </button>
            {daFoto ? (
              <>
                {corretto ? (
                  <BottoneConferma
                    domanda="Scegliere altre righe? Le correzioni che hai fatto al testo si perdono."
                    conferma="Sì, scegli altre righe"
                    esegui={() => sessione.cambiaRighe()}
                  >
                    Scegli altre righe
                  </BottoneConferma>
                ) : (
                  <button
                    type="button"
                    className="secondario"
                    onClick={() => sessione.cambiaRighe()}
                  >
                    Scegli altre righe
                  </button>
                )}
                <AMano />
              </>
            ) : (
              <button type="button" className="secondario" onClick={() => sessione.passaA('foto')}>
                {immagine || stato.preparo ? 'Torna alla foto' : 'Usa una foto'}
              </button>
            )}
          </div>
          {!daFoto && (stato.preparo || inLettura(foto)) && (
            <p className="nota">Intanto la pagina si legge: tornando alla foto la ritrovi.</p>
          )}
        </form>
      )}
    </>
  );
}

/** Aggiunge o toglie una riga alla volta: sul telefono sono sottili, e il dito sbaglia. */
function Sposta({
  nome,
  prima,
  dopo,
  sposta,
}: {
  nome: 'Inizio' | 'Fine';
  prima: boolean;
  dopo: boolean;
  sposta: (di: 1 | -1) => void;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: un fieldset è per i moduli.
    <div role="group" aria-label={nome}>
      <span aria-hidden="true">{nome}</span>
      <button
        type="button"
        className="tondo"
        aria-label={`${nome}: una riga prima`}
        aria-disabled={!prima}
        onClick={() => prima && sposta(-1)}
      >
        ↑
      </button>
      <button
        type="button"
        className="tondo"
        aria-label={`${nome}: una riga dopo`}
        aria-disabled={!dopo}
        onClick={() => dopo && sposta(1)}
      >
        ↓
      </button>
    </div>
  );
}
