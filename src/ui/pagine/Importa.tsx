import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  type FileGoodreads,
  inTesto,
  leggiGoodreads,
  PESO_MASSIMO,
  scaffaleNoto,
} from '../../dominio/goodreads';
import {
  type Divisi,
  daScrivere,
  datePrecise,
  dividiAPassi,
  etichetteUsate,
  scaffaliIgnoti,
  type Voce,
} from '../../dominio/importa';
import { DESTINAZIONI, type Destinazione, type Libro } from '../../dominio/schemi';
import { eMio } from '../../dominio/stesso';
import { archivio } from '../dati';
import { AnnullaImportazione } from '../importa/AnnullaImportazione';
import {
  DaAggiungere,
  DatePrecise,
  Domanda,
  GiaPresenti,
  type Risposta,
  Scaffale,
} from '../importa/Gruppi';
import { elenca, libri, quanti } from '../importa/parole';
import { ricorda } from '../importa/ricordo';
import { useVisibili } from '../visibili';
import '../aggiungi/aggiungi.css';
import '../importa/importa.css';

/** Ciò che si è deciso guardando l'anteprima. Ogni file ricomincia da qui. */
interface Scelte {
  /** I codici dei libri nuovi che non si vogliono, e delle altre edizioni che invece sì. */
  tolti: ReadonlySet<string>;
  anche: ReadonlySet<string>;
  risposte: ReadonlyMap<string, Risposta>;
  posti: ReadonlyMap<string, Destinazione>;
  date: boolean;
}
const NESSUNA: Scelte = {
  tolti: new Set(),
  anche: new Set(),
  risposte: new Map(),
  posti: new Map(),
  date: false,
};

const conCodici = (prima: ReadonlySet<string>, codici: string[], presenti: boolean) => {
  const dopo = new Set(prima);
  for (const codice of codici) presenti ? dopo.add(codice) : dopo.delete(codice);
  return dopo;
};
/** Il tempo di far comparire «Leggo il file…» prima di un lavoro che blocca la pagina. */
const disegnata = () => new Promise((fatto) => setTimeout(fatto, 50));

/** Quanto può durare un pezzo di lavoro senza che chi tocca lo schermo se ne accorga. */
const PEZZO_MS = 30;

/** I libri del file divisi in gruppi, e i miei con cui li si è confrontati. */
function useDivisi(file: FileGoodreads | null, miei: Libro[]) {
  const [fatto, setFatto] = useState<{ file: FileGoodreads; miei: Libro[]; gruppi: Divisi } | null>(
    null,
  );
  // Si rifà se intanto cambia la libreria: un libro arrivato da un altro dispositivo si riconosce.
  useEffect(() => {
    if (!file) return setFatto(null);
    let fermo = false;
    const lavoro = dividiAPassi(file, miei);
    const continua = () => {
      if (fermo) return;
      const inizio = performance.now();
      while (performance.now() - inizio < PEZZO_MS) {
        const passo = lavoro.next();
        if (passo.done) return setFatto({ file, miei, gruppi: passo.value });
      }
      setTimeout(continua);
    };
    continua();
    return () => {
      fermo = true;
    };
  }, [file, miei]);
  return fatto?.file === file ? fatto : null;
}

/** Porta qui i libri di Goodreads dal file che si scarica dal suo sito. Prima di confermare non scrive nulla. */
export function Importa() {
  const dati = useVisibili();
  const campo = useRef<HTMLInputElement>(null);
  const zona = useRef<HTMLDivElement>(null);
  const [file, setFile] = useState<FileGoodreads | null>(null);
  const [scelte, setScelte] = useState(NESSUNA);
  const [errore, setErrore] = useState<string | null>(null);
  const [attesa, setAttesa] = useState<string | null>(null);

  const io = dati?.io ?? null;
  const [tutti, tutte] = [dati?.libri, dati?.letture];
  const miei = useMemo(() => tutti?.filter((libro) => eMio(libro, io)) ?? [], [tutti, io]);
  const mie = useMemo(() => tutte?.filter(({ utente }) => utente === io) ?? [], [tutte, io]);
  const divisi = useDivisi(file, miei);

  const togli = useCallback(
    (codici: string[], scelta: boolean) =>
      setScelte((prima) => ({ ...prima, tolti: conCodici(prima.tolti, codici, !scelta) })),
    [],
  );
  const metti = useCallback(
    (codici: string[], scelta: boolean) =>
      setScelte((prima) => ({ ...prima, anche: conCodici(prima.anche, codici, scelta) })),
    [],
  );
  if (!dati) return null;
  if (!io) {
    return (
      <p>
        Per importare i tuoi libri, prima <a href="#/impostazioni">entra con il tuo invito</a>: voti
        e letture hanno bisogno di un nome.
      </p>
    );
  }

  const prova = async (scritta: string, lavoro: () => Promise<void>) => {
    setAttesa(scritta);
    setErrore(null);
    try {
      await disegnata();
      await lavoro();
    } catch (problema) {
      setErrore(problema instanceof Error ? problema.message : 'Non riuscito.');
    }
    setAttesa(null);
  };
  const apri = (scelto: File) =>
    prova('Leggo il file…', async () => {
      setFile(null);
      setScelte(NESSUNA);
      // Un file enorme non si carica nemmeno in memoria: basta il primo pezzo per dire che non va.
      const pezzo = scelto.slice(0, PESO_MASSIMO + 1);
      setFile(leggiGoodreads(inTesto(new Uint8Array(await pezzo.arrayBuffer()))));
    });

  const { tolti, anche, risposte, posti } = scelte;
  const doveVa = ({ riga }: Voce) =>
    scaffaleNoto(riga.scaffale) ?? posti.get(riga.scaffale) ?? null;
  const { nuovi, guardare, presenti } = divisi?.gruppi ?? { nuovi: [], guardare: [], presenti: [] };
  const altreEdizioni = presenti.filter(
    ({ altraEdizione, riga }) => altraEdizione && anche.has(riga.codice),
  );
  const voluti = [
    ...nuovi.filter(({ riga }) => !tolti.has(riga.codice)),
    ...guardare.filter(({ riga }) => risposte.get(riga.codice) === 'aggiungi'),
    ...altreEdizioni,
  ];
  const pronti = voluti.flatMap((voce) => {
    const dove = doveVa(voce);
    return dove ? [{ voce, dove }] : [];
  });
  const scaffali = scaffaliIgnoti([...nuovi, ...guardare, ...altreEdizioni]);
  const senzaRisposta = guardare.filter(({ riga }) => !risposte.has(riga.codice)).length;
  const senzaPosto = voluti.length - pronti.length;
  const date = datePrecise(
    [
      ...presenti
        .filter((voce) => !altreEdizioni.includes(voce))
        .map(({ riga, mio }) => ({ riga, mio })),
      ...guardare.flatMap(({ riga, simili: [primo, ...altri] }) =>
        primo && !primo.nelFile && !altri.length && risposte.get(riga.codice) === 'stesso'
          ? [{ riga, mio: primo.libro }]
          : [],
      ),
    ],
    mie,
  );
  const daCompletare = scelte.date ? date.precise : [];

  const conferma = () =>
    prova('Aggiungo i libri…', async () => {
      const [quando, etichette] = [new Date(), etichetteUsate(mie)];
      const fatta = await archivio.importa(
        {
          nuovi: pronti.map(({ voce, dove }) => daScrivere(voce, dove, io, etichette, quando)),
          date: daCompletare.map(({ lettura, fine }) => ({ lettura, fine })),
          visti: new Set(divisi?.miei.map(({ id }) => id)),
        },
        quando,
      );
      // Subito, non al prossimo disegno: l'esito deve esserci per ricevere il fuoco.
      flushSync(() => {
        setFile(null);
        ricorda(fatta);
      });
      window.scrollTo(0, 0);
      zona.current?.focus({ preventScroll: true });
    });

  const azioni = [
    pronti.length > 0 && `aggiungi ${libri(pronti.length)}`,
    daCompletare.length > 0 && `completa ${quanti(daCompletare.length, 'data', 'date')}`,
  ].filter((parte) => parte !== false);
  const fuori = [
    senzaRisposta > 0 && `${senzaRisposta} da guardare`,
    senzaPosto > 0 && `${senzaPosto} senza un posto`,
  ].filter((parte) => parte !== false);

  return (
    <div className="importa">
      {!file && (
        <>
          <p>
            Aggiunge ai tuoi libri quelli che hai su Goodreads, con voti, date e recensioni. Il file
            si legge solo qui, sul tuo dispositivo. Prima di salvare vedi l’elenco e scegli.
          </p>
          <p>
            Il file si scarica dal sito di Goodreads, da un computer:{' '}
            <a href="#/aiuto">nell’Aiuto</a> ci sono i passi.
          </p>
        </>
      )}
      {!file && (
        <AnnullaImportazione io={io} zona={zona}>
          <p>
            <a href="#/libri">Vai alla Libreria</a>
          </p>
        </AnnullaImportazione>
      )}
      <div className="azioni">
        <button
          type="button"
          className={file ? 'secondario' : undefined}
          disabled={attesa !== null}
          onClick={() => campo.current?.click()}
        >
          {file ? 'Scegli un altro file' : 'Scegli il file .csv'}
        </button>
      </div>
      {/*
       * Niente `accept`: su Android un .csv ha un tipo diverso secondo l'app che lo ha scaricato, e con
       * un filtro può restare grigio. Che sia il file giusto lo si controlla leggendolo.
       */}
      <input
        ref={campo}
        type="file"
        aria-label="File di Goodreads"
        hidden
        onChange={(evento) => {
          const scelto = evento.target.files?.[0];
          // Scegliere due volte lo stesso file deve valere.
          evento.target.value = '';
          if (scelto) void apri(scelto);
        }}
      />
      <div role="status">
        {attesa ? <p>{attesa}</p> : file && !divisi && <p>Confronto con i tuoi libri…</p>}
        {file && divisi && !attesa && (
          <p>
            <strong>
              {libri(file.righe.length)} nel file: {nuovi.length} da aggiungere, {guardare.length}{' '}
              da guardare, {presenti.length} che hai già.
            </strong>{' '}
            Finché non confermi non cambia nulla.
          </p>
        )}
      </div>
      {file && divisi && <DaSapere file={file} voci={[...nuovi, ...guardare]} />}
      {scaffali.size > 0 && (
        <section aria-labelledby="scaffali-importa">
          <h2 id="scaffali-importa">Dove li metto?</h2>
          <p>Questi scaffali li hai creati tu. Finché non scegli, i loro libri restano fuori.</p>
          <div className="modulo">
            {[...scaffali].map(([nome, n]) => (
              <Scaffale
                key={nome}
                nome={nome}
                quanti={n}
                dove={posti.get(nome)}
                scegli={(dove) =>
                  setScelte((prima) => {
                    const dopo = new Map(prima.posti);
                    if (dove) dopo.set(nome, dove);
                    else dopo.delete(nome);
                    return { ...prima, posti: dopo };
                  })
                }
              />
            ))}
          </div>
        </section>
      )}
      {divisi && (
        <section aria-labelledby="nuovi-importa">
          <h2 id="nuovi-importa">Da aggiungere ({nuovi.length})</h2>
          {nuovi.length ? (
            <p>Togli la spunta a quelli che non vuoi.</p>
          ) : (
            <p>Non c’è nessun libro che ti manca.</p>
          )}
          {[...DESTINAZIONI, null].map((dove) => {
            const voci = nuovi.filter((voce) => doveVa(voce) === dove);
            if (!voci.length) return null;
            return <DaAggiungere key={dove} dove={dove} voci={voci} tolti={tolti} cambia={togli} />;
          })}
        </section>
      )}
      {guardare.length > 0 && (
        <section aria-labelledby="guardare-importa">
          <h2 id="guardare-importa">
            {'Da guardare'} ({guardare.length})
          </h2>
          <p>Somigliano ad altri libri. Finché non scegli, non si aggiungono.</p>
          {guardare.map((voce) => (
            <Domanda
              key={voce.riga.codice}
              voce={voce}
              dove={doveVa(voce)}
              risposta={risposte.get(voce.riga.codice)}
              rispondi={(risposta) =>
                setScelte((prima) => ({
                  ...prima,
                  risposte: new Map(prima.risposte).set(voce.riga.codice, risposta),
                }))
              }
            />
          ))}
        </section>
      )}
      {(date.precise.length > 0 || date.diverse.length > 0) && (
        <DatePrecise
          {...date}
          completa={scelte.date}
          cambia={(si) => setScelte((prima) => ({ ...prima, date: si }))}
        />
      )}
      {presenti.length > 0 && (
        <section aria-labelledby="presenti-importa">
          <h2 id="presenti-importa">Ce li hai già ({presenti.length})</h2>
          <p>Questi non si toccano: voti, recensioni e letture restano i tuoi.</p>
          <GiaPresenti voci={presenti} anche={anche} cambia={metti} />
        </section>
      )}
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
      {divisi && (
        <div className="comandi">
          {fuori.length > 0 && <p>Restano fuori: {elenca(fuori)}.</p>}
          <div className="azioni">
            <button
              type="button"
              disabled={!azioni.length || attesa !== null}
              onClick={() => void conferma()}
            >
              {azioni.length
                ? elenca(azioni).replace(/^./, (lettera) => lettera.toUpperCase())
                : 'Nessun libro scelto'}
            </button>
          </div>
        </div>
      )}
      <p>
        <a href="#/impostazioni">Torna alle impostazioni</a>
      </p>
    </div>
  );
}

/** Quante righe saltate si elencano una per una. */
const SALTATE = 10;

/** Ciò che nel passaggio cambia o non arriva, solo se riguarda questo file. */
function DaSapere({ file, voci }: { file: FileGoodreads; voci: Voce[] }) {
  const { illeggibili, ripetute, note } = file;
  const abbassati = voci.filter(({ riga }) => riga.abbassato).length;
  const saltate = illeggibili
    .slice(0, SALTATE)
    .map(({ riga, titolo }) => (titolo ? `${riga} («${titolo}»)` : String(riga)));
  const altre = illeggibili.length - saltate.length;
  if (altre > 0) saltate.push(`altre ${altre}`);
  return (
    <ul className="da-sapere">
      {voci.length > 0 && (
        <li>
          Nel file non ci sono le copertine. I libri aggiunti, tranne i desideri, restano «Da
          completare»: le foto le fai quando vuoi.
        </li>
      )}
      {abbassati > 0 && (
        <li>
          Qui i voti vanno di mezza stella in mezza stella.{' '}
          {quanti(abbassati, 'voto scende', 'voti scendono')} a quella sotto: 4,75 diventa 4,5.
        </li>
      )}
      {note > 0 && (
        <li>
          {quanti(note, 'libro ha una nota', 'libri hanno una nota')} che su Goodreads vedi solo tu.
          Non si importa, perché qui la leggerebbero gli amici.
        </li>
      )}
      {ripetute > 0 && (
        <li>
          {quanti(ripetute, 'riga è ripetuta, e vale', 'righe sono ripetute, e valgono')} una volta
          sola.
        </li>
      )}
      {illeggibili.length > 0 && (
        <li>
          {illeggibili.length === 1
            ? 'Non riesco a leggere una riga del file, e la salto: la'
            : `Non riesco a leggere ${illeggibili.length} righe del file, e le salto: la`}{' '}
          {elenca(saltate)}.
        </li>
      )}
    </ul>
  );
}
