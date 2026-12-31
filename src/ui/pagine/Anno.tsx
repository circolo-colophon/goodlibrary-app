import { type MouseEvent, useEffect, useId, useMemo, useState } from 'react';
import {
  anniConLibri,
  type LibroDellAnno,
  libriDellAnno,
  pagineDi,
  preferitoDi,
  type RicordoAnno,
  ricordoDi,
  senzaData,
} from '../../dominio/anno';
import { oggi } from '../../dominio/date';
import { FORMATI, type Formato } from '../../dominio/mosaico';
import type { Libro } from '../../dominio/schemi';
import { type Pronta, useCopertine, useImmagine } from '../anno/immagine';
import { ricorda, useRicordo } from '../anno/ricordo';
import { fonte, useSync } from '../dati';
import { useFinite } from '../diario/letture';
import { SenzaLetture } from '../diario/SenzaLetture';
import { Copertina } from '../libreria/Copertina';
import { autoriDi, quantiLibri, votoInTesto } from '../libreria/testi';
import { indirizzoAnno, indirizzoLibro, usePosizione } from '../rotte';
import { scarica } from '../scarica';
import { useBlob } from '../useBlob';
import '../libreria/libreria.css';
import '../diario/diario.css';
import '../anno/anno.css';

/** «Il tuo anno in libri»: un'immagine con le copertine dei libri finiti in un anno. */
export function Anno() {
  const { anno: chiesto } = usePosizione();
  const { finite, io } = useFinite();
  const letto = useRicordo();
  const anni = useMemo(() => (finite ? anniConLibri(finite) : []), [finite]);
  const anno = chiesto !== null && anni.includes(chiesto) ? chiesto : (anni[0] ?? null);
  const libri = useMemo(
    () => (finite && anno !== null ? libriDellAnno(finite, anno) : []),
    [finite, anno],
  );
  if (!finite || !letto) return null;
  if (!finite.length) return <SenzaLetture io={io} />;
  return (
    <>
      {anni.length > 1 && (
        <div className="scelte">
          <label className="ordine">
            <span className="nascosto">Anno</span>
            <select
              value={anno ?? ''}
              onChange={(evento) =>
                window.location.replace(indirizzoAnno(Number(evento.target.value)))
              }
            >
              {anni.map((uno) => (
                <option key={uno} value={uno}>
                  {uno}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <SenzaData libri={[...new Set(senzaData(finite).map(({ libro }) => libro))]} anno={anno} />
      {anno !== null && (
        <Resoconto
          key={`${io} ${anno}`}
          anno={anno}
          libri={libri}
          io={io}
          ricordo={ricordoDi(letto.ricordo, io, anno)}
        />
      )}
    </>
  );
}

/** Se l'elenco era aperto: chi torna dopo aver scritto una data continua con la prossima. */
let elencoAperto = false;

function SenzaData({ libri, anno }: { libri: Libro[]; anno: number | null }) {
  const [aperto, setAperto] = useState(elencoAperto || anno === null);
  if (!libri.length) return null;
  const uno = libri.length === 1;
  return (
    <details
      className="scheda senza-data"
      open={aperto}
      onToggle={(evento) => {
        elencoAperto = evento.currentTarget.open;
        setAperto(elencoAperto);
      }}
    >
      <summary>
        <span>
          <strong>
            {uno ? '1 libro letto è senza data' : `${libri.length} libri letti sono senza data`}
          </strong>
          {anno === null
            ? '.'
            : `: se ${uno ? 'l’hai finito' : 'li hai finiti'} nel ${anno}, qui ${uno ? 'manca' : 'mancano'}.`}
        </span>
      </summary>
      <p>Apri un libro, tocca «Modifica la lettura» e scrivi quando l’hai finito. Basta l’anno.</p>
      <ul className="diario">
        {/* Chiuso non si disegna: scaricherebbe copertine che nessuno guarda. */}
        {(aperto ? libri : []).map((libro) => (
          <li key={libro.id}>
            <a href={indirizzoLibro(libro.id)}>
              <Copertina libro={libro} fonte={fonte} />
              <span className="diario-testo">
                <strong>{libro.titolo}</strong>
                <span>{autoriDi(libro)}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}

const NOMI_FORMATI: Record<Formato, string> = { post: 'Post', storia: 'Storia' };

function Resoconto({
  anno,
  libri,
  io,
  ricordo,
}: {
  anno: number;
  libri: LibroDellAnno[];
  io: string | null;
  ricordo: RicordoAnno;
}) {
  const [formato, setFormato] = useState<Formato>('post');
  const [conPagine, setConPagine] = useState(false);
  const [conVoto, setConVoto] = useState(false);
  const [scelto, setScelto] = useState(ricordo.preferito);
  const [nascosti, setNascosti] = useState<string[]>(ricordo.nascosti);

  // Per l'invito: che cosa c'era l'ultima volta che si è guardato.
  const visti = libri.map(({ libro }) => libro.id).join();
  useEffect(() => {
    ricorda(io, anno, { visto: { il: oggi(), libri: visti.split(',') } });
  }, [io, anno, visti]);

  const {
    stato: raccolta,
    fonte: raccolte,
    riprova,
  } = useCopertine(useMemo(() => libri.map(({ libro }) => libro), [libri]));
  const pronte = raccolta.fase === 'pronta' ? raccolta : null;
  const visibili = libri.filter(({ libro }) => !nascosti.includes(libro.id));
  const preferito = preferitoDi(visibili, scelto);
  const pagine = pagineDi(visibili);
  // La grande per prima; le altre nell'ordine in cui si sono lette.
  const inOrdine = [
    ...(preferito ? [preferito] : []),
    ...visibili.filter((uno) => uno !== preferito).reverse(),
  ];
  const { immagine, aggiornata, errore } = useImmagine(
    pronte && inOrdine.flatMap(({ libro }) => pronte.copertine.get(libro.id) ?? []),
    {
      anno,
      pagine: conPagine ? pagine : null,
      voto: conVoto ? (preferito?.voto ?? null) : null,
    },
    formato,
  );

  const scegli = (id: string) => {
    // Quello che verrebbe comunque in grande non è una scelta: domani può essercene uno migliore.
    const nuovo = preferitoDi(visibili, null)?.libro.id === id ? null : id;
    setScelto(nuovo);
    ricorda(io, anno, { preferito: nuovo });
  };
  const nascondi = (id: string) => {
    const nuovi = nascosti.includes(id) ? nascosti.filter((uno) => uno !== id) : [...nascosti, id];
    setNascosti(nuovi);
    ricorda(io, anno, { nascosti: nuovi });
  };

  return (
    <div className="resoconto">
      <div className="resoconto-immagine">
        <fieldset className="formati">
          <legend className="nascosto">Formato</legend>
          {(Object.keys(NOMI_FORMATI) as Formato[]).map((uno) => (
            <label key={uno}>
              <input
                type="radio"
                name="formato"
                checked={uno === formato}
                onChange={() => setFormato(uno)}
              />
              <span>{NOMI_FORMATI[uno]}</span>
            </label>
          ))}
        </fieldset>
        <Anteprima
          anno={anno}
          quanti={visibili.length}
          formato={formato}
          immagine={immagine}
          attesa={
            errore ??
            (visibili.length === 0
              ? 'Hai nascosto tutti i libri: mostrane almeno uno.'
              : raccolta.fase === 'scarico'
                ? raccolta.tutte === 1
                  ? 'Scarico una copertina che qui non c’è ancora…'
                  : `Scarico ${raccolta.tutte} copertine che qui non ci sono ancora…`
                : 'Preparo l’immagine…')
          }
          avanzamento={
            raccolta.fase === 'scarico' && visibili.length > 0
              ? { fatte: raccolta.fatte, tutte: raccolta.tutte }
              : null
          }
          tocca={scegli}
        />
        <Comandi file={aggiornata && immagine ? immagine.file : null} />
        {pronte && (
          <SenzaFoto
            mancanti={visibili.filter(({ libro }) => pronte.mancanti.has(libro.id)).length}
            perse={visibili.filter(({ libro }) => pronte.perse.has(libro.id)).length}
            riprova={riprova}
          />
        )}
      </div>
      <div className="resoconto-scelte">
        <h2>Che cosa c’è scritto</h2>
        <p>Il titolo e quanti libri. Se vuoi, anche:</p>
        <Opzione
          nome="Le pagine lette"
          attiva={conPagine}
          cambia={setConPagine}
          possibile={pagine !== null}
        >
          {pagine === null && visibili.length > 0 && (
            <SenzaPagine libri={visibili.map(({ libro }) => libro)} />
          )}
        </Opzione>
        <Opzione
          nome="Il voto del preferito"
          attiva={conVoto}
          cambia={setConVoto}
          possibile={Boolean(preferito?.voto)}
        >
          {preferito && (
            <small>
              {preferito.voto
                ? votoInTesto(preferito.voto)
                : 'Al libro in grande non hai dato un voto.'}
            </small>
          )}
        </Opzione>
        <h2>I libri</h2>
        <p>
          Tocca una copertina per metterla in grande.
          {scelto === null &&
            visibili.length > 1 &&
            (preferito?.voto
              ? ' Adesso c’è quella con il voto più alto.'
              : ' Adesso c’è l’ultimo libro che hai finito.')}
        </p>
        <ul className="libri-anno">
          {libri.map(({ libro }) => {
            const nascosto = nascosti.includes(libro.id);
            const grande = libro === preferito?.libro;
            return (
              <li key={libro.id} data-nascosto={nascosto || undefined}>
                <button
                  type="button"
                  className="scegli-preferito"
                  aria-pressed={grande}
                  aria-label={`Metti in grande «${libro.titolo}»`}
                  disabled={nascosto}
                  onClick={() => scegli(libro.id)}
                >
                  <Copertina libro={libro} fonte={raccolte} />
                  <span className="libro-titolo">{libro.titolo}</span>
                </button>
                <button
                  type="button"
                  className="come-link"
                  aria-label={`${nascosto ? 'Mostra' : 'Nascondi'} «${libro.titolo}»`}
                  onClick={() => nascondi(libro.id)}
                >
                  {nascosto ? 'Mostra' : 'Nascondi'}
                </button>
              </li>
            );
          })}
        </ul>
        {visibili.length < libri.length && (
          <p className="nota">
            Nell’immagine {visibili.length === 1 ? 'c’è' : 'ci sono'} {quantiLibri(visibili.length)}{' '}
            su {libri.length}: quelli nascosti non si contano.
          </p>
        )}
      </div>
    </div>
  );
}

/** Perché al posto di qualche copertina c'è un cartoncino, e se si può rimediare. */
function SenzaFoto({
  mancanti,
  perse,
  riprova,
}: {
  mancanti: number;
  perse: number;
  riprova: () => void;
}) {
  const { login } = useSync();
  const alPosto = (quante: number) =>
    `: al ${quante === 1 ? 'suo' : 'loro'} posto c’è un cartoncino colorato.`;
  return (
    <>
      {mancanti > 0 && (
        <>
          <p className="nota">
            Per ora non riesco a scaricare{' '}
            {mancanti === 1 ? 'una copertina' : `${mancanti} copertine`}
            {alPosto(mancanti)}{' '}
            {login
              ? 'Quando torna la rete l’app riprova da sola.'
              : 'Prima devi collegarti, in Impostazioni.'}
          </p>
          {login && (
            <button type="button" className="secondario" onClick={riprova}>
              Riprova
            </button>
          )}
        </>
      )}
      {perse > 0 && (
        <p className="nota">
          {perse === 1 ? 'Una copertina non si trova' : `${perse} copertine non si trovano`}
          {alPosto(perse)}
        </p>
      )}
    </>
  );
}

function Anteprima({
  anno,
  quanti,
  formato,
  immagine,
  attesa,
  avanzamento,
  tocca,
}: {
  anno: number;
  quanti: number;
  formato: Formato;
  immagine: Pronta | null;
  attesa: string;
  /** Mentre si scaricano le copertine. */
  avanzamento: { fatte: number; tutte: number } | null;
  tocca: (id: string) => void;
}) {
  const indirizzo = useBlob(immagine?.jpeg);
  const { larghezza, altezza } = FORMATI[formato];
  const scegli = (evento: MouseEvent<HTMLDivElement>) => {
    const zona = evento.currentTarget.getBoundingClientRect();
    const scala = larghezza / zona.width;
    const [x, y] = [(evento.clientX - zona.left) * scala, (evento.clientY - zona.top) * scala];
    const sotto = immagine?.tessere.find(
      (t) => x >= t.x && x <= t.x + t.larghezza && y >= t.y && y <= t.y + t.altezza,
    );
    if (sotto) tocca(sotto.id);
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: è una scorciatoia con il dito: le stesse scelte sono pulsanti veri, più sotto.
    // biome-ignore lint/a11y/useKeyWithClickEvents: come sopra.
    <div
      className="anteprima-anno"
      data-formato={formato}
      style={{ aspectRatio: `${larghezza} / ${altezza}` }}
      onClick={scegli}
    >
      {immagine && indirizzo ? (
        <img
          src={indirizzo}
          alt={`Anteprima: Il mio ${anno} in libri, ${quantiLibri(quanti)}`}
          width={larghezza}
          height={altezza}
        />
      ) : (
        <div className="attesa-anno">
          <p role="status">{attesa}</p>
          {avanzamento && (
            <progress
              value={avanzamento.fatte}
              max={avanzamento.tutte}
              aria-label="Copertine scaricate"
            />
          )}
        </div>
      )}
    </div>
  );
}

/** Se questo dispositivo sa condividere un file. Si prova con uno vuoto, prima che ce ne sia uno. */
function sannoCondividere(): boolean {
  try {
    const prova = new File([''], 'prova.jpg', { type: 'image/jpeg' });
    return typeof navigator.share === 'function' && navigator.canShare?.({ files: [prova] });
  } catch {
    return false;
  }
}

function Comandi({ file }: { file: File | null }) {
  const [condivide] = useState(sannoCondividere);
  const [errore, setErrore] = useState(false);
  const condividi = () => {
    if (!file) return;
    setErrore(false);
    // Nello stesso tocco, senza aspettare nulla: altrimenti l'iPhone rifiuta.
    navigator.share({ files: [file] }).catch((problema: unknown) => {
      // Chi chiude il pannello senza scegliere ha solo cambiato idea.
      if (!(problema instanceof DOMException && problema.name === 'AbortError')) setErrore(true);
    });
  };
  return (
    <>
      <div className="azioni">
        {condivide && (
          <button type="button" disabled={!file} onClick={condividi}>
            Condividi
          </button>
        )}
        <button
          type="button"
          className={condivide ? 'secondario' : undefined}
          disabled={!file}
          onClick={() => file && scarica(file, file.name)}
        >
          Scarica
        </button>
      </div>
      {errore && (
        <p role="alert" className="errore">
          La condivisione non è riuscita. Tocca «Scarica» e manda il file da lì.
        </p>
      )}
      <p className="nota">L’immagine si crea su questo dispositivo e non parte da sola.</p>
    </>
  );
}

function Opzione({
  nome,
  attiva,
  cambia,
  possibile,
  children,
}: {
  nome: string;
  attiva: boolean;
  cambia: (attiva: boolean) => void;
  possibile: boolean;
  children?: React.ReactNode;
}) {
  const id = useId();
  return (
    <div className="opzione">
      <input
        id={id}
        type="checkbox"
        checked={attiva && possibile}
        disabled={!possibile}
        onChange={(evento) => cambia(evento.target.checked)}
      />
      <span>
        <label htmlFor={id}>{nome}</label>
        {children}
      </span>
    </div>
  );
}

/** Perché il totale non si può scrivere, e dove rimediare. */
function SenzaPagine({ libri }: { libri: Libro[] }) {
  const senza = libri.filter(({ pagine }) => pagine === null);
  return (
    <small>
      Il totale sarebbe sbagliato: manca il numero di pagine di{' '}
      {senza.map((libro, i) => (
        <span key={libro.id}>
          {i > 0 && ', '}
          <a href={indirizzoLibro(libro.id)}>{libro.titolo}</a>
        </span>
      ))}
      .
    </small>
  );
}
