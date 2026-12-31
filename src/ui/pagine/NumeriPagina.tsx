import { useRef, useState } from 'react';
import type { PagineRiempite } from '../../archivio/archivio';
import {
  type FileNumeri,
  type Impedimento,
  impedimento,
  leggiNumeri,
  numeroScritto,
  PESO_MASSIMO,
  type VoceNumeri,
} from '../../dominio/numeriPagina';
import type { Libro } from '../../dominio/schemi';
import { archivio } from '../dati';
import { useVisibili } from '../visibili';
import '../aggiungi/aggiungi.css';
import '../numeri/numeri.css';

interface Saltato {
  id: string;
  titolo: string;
  perche: Impedimento;
}
interface Salvati {
  esito: PagineRiempite;
  saltati: Saltato[];
}
/** Ciò che si è deciso su un libro. Finché non lo si tocca vale ciò che dice il file. */
interface Scelta {
  testo: string;
  scelto: boolean;
}

/** L'ultimo caricamento: si può annullare finché l'app resta aperta. */
let ultimi: Salvati | null = null;

const inOrdine = new Intl.Collator('it').compare;
const messaggio = (problema: unknown) =>
  problema instanceof Error ? problema.message : 'Non riuscito.';
const quanti = (n: number) => (n === 1 ? '1 numero' : `${n} numeri`);
const deiLibri = (n: number) => (n === 1 ? '1 libro' : `${n} libri`);

/** Riempie il campo «Pagine» di molti libri insieme, dal file preparato con `npm run pagine`. */
export function NumeriPagina() {
  const dati = useVisibili();
  const campo = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<FileNumeri | null>(null);
  const [scelte, setScelte] = useState<ReadonlyMap<string, Scelta>>(new Map());
  const [salvati, setSalvati] = useState(ultimi);
  const [annullati, setAnnullati] = useState<{ tolti: number; rimasti: number } | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [occupato, setOccupato] = useState(false);
  if (!dati) return null;
  const { io, gestisce } = dati;
  if (!io || gestisce !== io) return <p>Questa pagina serve a chi gestisce il circolo.</p>;

  const prova = async (lavoro: () => Promise<void>) => {
    setOccupato(true);
    setErrore(null);
    try {
      await lavoro();
    } catch (problema) {
      setErrore(messaggio(problema));
    }
    setOccupato(false);
  };
  const ricorda = (nuovi: Salvati | null) => {
    ultimi = nuovi;
    setSalvati(nuovi);
  };

  const apri = (scelto: File) =>
    prova(async () => {
      setFile(null);
      setAnnullati(null);
      setScelte(new Map());
      setFile(leggiNumeri(scelto.size > PESO_MASSIMO ? '' : await scelto.text(), io));
    });

  // Si rifà a ogni cambiamento: un libro cancellato mentre si guarda l'elenco ne esce subito.
  const miei = new Map(dati.libri.map((libro) => [libro.id, libro]));
  const righe: { voce: VoceNumeri; libro: Libro; scelta: Scelta }[] = [];
  const saltati: Saltato[] = [];
  for (const voce of file?.libri ?? []) {
    const libro = miei.get(voce.id);
    const perche = impedimento(libro, voce, io);
    if (libro && !perche) {
      const daFile = { testo: String(voce.pagine), scelto: voce.sicuro };
      righe.push({ voce, libro, scelta: scelte.get(voce.id) ?? daFile });
    } else saltati.push({ id: voce.id, titolo: voce.titolo, perche: perche ?? 'assente' });
  }
  righe.sort((a, b) => inOrdine(a.libro.titolo, b.libro.titolo));
  const daSalvare = righe.flatMap(({ voce: { id, modificatoIl }, scelta }) => {
    const pagine = scelta.scelto ? numeroScritto(scelta.testo) : null;
    return pagine ? [{ id, modificatoIl, pagine }] : [];
  });

  const salva = () =>
    prova(async () => {
      const esito = await archivio.riempiPagine(daSalvare);
      const titoli = new Map(file?.libri.map(({ id, titolo }) => [id, titolo]));
      const altri = esito.saltati.map(({ id, perche }) => ({
        id,
        perche,
        titolo: titoli.get(id) ?? '',
      }));
      ricorda({ esito, saltati: [...saltati, ...altri] });
      setFile(null);
      window.scrollTo(0, 0);
    });
  const annulla = ({ esito }: Salvati) =>
    prova(async () => {
      const tolti = await archivio.annullaPagine(esito);
      ricorda(null);
      setAnnullati({ tolti, rimasti: esito.fatti.length - tolti });
    });

  const gruppo = (sicuri: boolean, titolo: string, nota: string) => {
    const queste = righe.filter(({ voce }) => voce.sicuro === sicuri);
    if (!queste.length) return null;
    return (
      <section aria-label={titolo}>
        <h2>
          {titolo} ({queste.length})
        </h2>
        <p className="nota">{nota}</p>
        <ul className="da-numerare">
          {queste.map((riga) => (
            <Riga
              key={riga.voce.id}
              {...riga}
              cambia={(scelta) => setScelte((prima) => new Map(prima).set(riga.voce.id, scelta))}
            />
          ))}
        </ul>
      </section>
    );
  };

  // Chi è entrato al posto di un altro non può annullare ciò che ha fatto lui.
  const daAnnullare = !file && salvati?.esito.io === io ? salvati : null;
  return (
    <>
      <p>
        Riempie il campo «Pagine» dei tuoi libri, solo dove è vuoto. Il file si prepara sul computer
        con <code>npm run pagine</code>. Prima di salvare vedi l’elenco e lo puoi correggere.
      </p>
      <div role="status">
        {daAnnullare && (
          <section className="scheda">
            <p>
              <strong>
                {daAnnullare.esito.fatti.length === 1
                  ? '1 numero di pagine salvato.'
                  : `${daAnnullare.esito.fatti.length} numeri di pagina salvati.`}
              </strong>
            </p>
            {daAnnullare.esito.fatti.length > 0 && (
              <>
                <div className="azioni">
                  <button
                    type="button"
                    className="secondario"
                    disabled={occupato}
                    onClick={() => void annulla(daAnnullare)}
                  >
                    Annulla
                  </button>
                </div>
                <p className="nota">Si può annullare finché non chiudi l’app.</p>
              </>
            )}
          </section>
        )}
        {annullati && (
          <p>
            Annullato: {deiLibri(annullati.tolti)} di nuovo senza numero.
            {annullati.rimasti > 0 &&
              ` ${deiLibri(annullati.rimasti)} nel frattempo ${annullati.rimasti === 1 ? 'era cambiato e resta' : 'erano cambiati e restano'} così.`}
          </p>
        )}
        {file && !righe.length && <p>In questo file non c’è nessun numero da caricare.</p>}
      </div>
      {daAnnullare && <Saltati saltati={daAnnullare.saltati} />}
      <Saltati saltati={saltati} />
      {gruppo(false, 'Dubbi', 'Non sono selezionati: scegli tu il numero, guardando il libro.')}
      {gruppo(true, 'Sicuri', 'Sono già selezionati. Se un numero è sbagliato, correggilo qui.')}
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
      {righe.length > 0 ? (
        <div className="comandi">
          <div className="azioni">
            <button
              type="button"
              disabled={!daSalvare.length || occupato}
              onClick={() => void salva()}
            >
              {daSalvare.length ? `Salva ${quanti(daSalvare.length)}` : 'Nessuno selezionato'}
            </button>
          </div>
        </div>
      ) : (
        <div className="azioni">
          <button type="button" disabled={occupato} onClick={() => campo.current?.click()}>
            Scegli il file
          </button>
        </div>
      )}
      <input
        ref={campo}
        type="file"
        accept=".json,application/json"
        aria-label="File dei numeri di pagina"
        hidden
        onChange={(evento) => {
          const scelto = evento.target.files?.[0];
          // Scegliere due volte lo stesso file deve valere.
          evento.target.value = '';
          if (scelto) void apri(scelto);
        }}
      />
      <p>
        <a href="#/impostazioni">Torna alle impostazioni</a>
      </p>
    </>
  );
}

function Riga({
  voce: { pagine, alternative, nota },
  libro: { titolo, autori },
  scelta: { testo, scelto },
  cambia,
}: {
  voce: VoceNumeri;
  libro: Libro;
  scelta: Scelta;
  cambia: (scelta: Scelta) => void;
}) {
  const valido = numeroScritto(testo) !== null;
  // Scelta un'alternativa, si può tornare al numero proposto.
  const altri = testo === String(pagine) ? alternative : [pagine, ...alternative];
  // Chi scrive o sceglie un numero ha deciso: il libro si seleziona da sé.
  const scrivi = (nuovo: string) => cambia({ testo: nuovo, scelto: numeroScritto(nuovo) !== null });
  return (
    <li>
      <label className="opzione">
        <input
          type="checkbox"
          checked={scelto && valido}
          disabled={!valido}
          onChange={(evento) => cambia({ testo, scelto: evento.target.checked })}
        />
        <span>
          <strong>{titolo}</strong>
          {autori.length > 0 && <small>{autori.join(', ')}</small>}
          {!valido && <small className="errore">Scrivi un numero di pagine.</small>}
        </span>
      </label>
      <input
        inputMode="numeric"
        autoComplete="off"
        maxLength={5}
        aria-label={`Pagine di ${titolo}`}
        aria-invalid={!valido}
        value={testo}
        onChange={(evento) => scrivi(evento.target.value)}
      />
      {(nota || alternative.length > 0) && (
        <div className="alternative">
          {nota && <p className="nota">{nota}</p>}
          {alternative.length > 0 && <span className="nota">Oppure:</span>}
          {altri.map((numero) => (
            <button
              key={numero}
              type="button"
              className="secondario"
              aria-label={`Usa ${numero} per ${titolo}`}
              onClick={() => scrivi(String(numero))}
            >
              {numero}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}

const MOTIVI: Record<Impedimento, string> = {
  assente: 'Cancellati, o non tra i tuoi libri',
  cambiato: 'Modificati dopo la copia: prepara un file nuovo',
  pieno: 'Hanno già il numero di pagine',
};

function Saltati({ saltati }: { saltati: Saltato[] }) {
  if (!saltati.length) return null;
  return (
    <details className="scheda da-numerare-saltati">
      <summary>
        {saltati.length === 1 ? '1 libro saltato' : `${saltati.length} libri saltati`}
      </summary>
      {(Object.keys(MOTIVI) as Impedimento[]).map((motivo) => {
        const questi = saltati.filter(({ perche }) => perche === motivo);
        if (!questi.length) return null;
        return (
          <section key={motivo}>
            <h3>{MOTIVI[motivo]}</h3>
            <ul>
              {questi.map(({ id, titolo }) => (
                <li key={id}>{titolo}</li>
              ))}
            </ul>
          </section>
        );
      })}
    </details>
  );
}
