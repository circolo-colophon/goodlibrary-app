import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Cancellazione } from '../../archivio/archivio';
import { cercaUguali, possibiliDoppioni } from '../../dominio/confronta';
import { modificaLibro } from '../../dominio/crea';
import { dallaPiuRecente } from '../../dominio/libreria';
import type { Lettura } from '../../dominio/schemi';
import { eMio } from '../../dominio/stesso';
import { QuantePagine } from '../aggiungi/QuantePagine';
import type { Valori } from '../aggiungi/scheda';
import { MieCitazioni } from '../citazioni/Citazioni';
import { archivio, completamento, fonte, useSync, visibili } from '../dati';
import { GeneriLibro } from '../generi/GeneriLibro';
import { Copertina } from '../libreria/Copertina';
import { autoriDi, edizioneAConfronto } from '../libreria/testi';
import { AltreEdizioni } from '../libro/AltreEdizioni';
import { CambiaCopertina, type CopertinaCambiata } from '../libro/CambiaCopertina';
import { CancellaLibro } from '../libro/CancellaLibro';
import { ChiAltro } from '../libro/ChiAltro';
import { DaCompletare } from '../libro/DaCompletare';
import { DatiLibro } from '../libro/DatiLibro';
import { LibroAmico } from '../libro/LibroAmico';
import { MieLetture } from '../libro/MieLetture';
import { ModuloLibro } from '../libro/ModuloLibro';
import { RiquadroCopertina } from '../libro/RiquadroCopertina';
import { Testata } from '../Testata';
import { desideratiDi, useVisibili } from '../visibili';
import '../libreria/libreria.css';
import '../libro/libro.css';
import '../amici/amici.css';

/** I libri cancellati da quando l'app è aperta: tornando sulla scheda si può ancora annullare. */
const cancellati = new Map<string, Cancellazione>();

export function PaginaLibro({ id }: { id: string }) {
  const { io, fase } = useSync();
  const dati = useVisibili();
  const [modifica, setModifica] = useState(false);
  const [tolte, setTolte] = useState<Lettura[]>([]);
  const [copertina, setCopertina] = useState<CopertinaCambiata | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const datiLibro = useRef<HTMLHeadingElement>(null);
  // Si arriva qui dopo averlo completato con le foto: è il momento di chiedere pagine e genere.
  const [completato] = useState(() => {
    const { salvato } = completamento.leggiStato();
    return salvato?.libroId === id ? salvato : null;
  });
  useEffect(() => completamento.prosegui(), []);
  const libro = dati?.libri.find((l) => l.id === id) ?? null;
  // Lo stesso libro, in qualunque edizione, nella mia libreria e in quelle degli amici.
  const stessi = useMemo(
    () => (dati && libro ? cercaUguali(dati.libri)(libro) : []),
    [dati, libro],
  );
  const titolo = libro?.titolo;
  useEffect(() => {
    if (titolo) document.title = `${titolo} - GoodLibrary`;
  }, [titolo]);

  // Prima di sapere chi usa l'app, i suoi libri sembrerebbero di altri.
  if (!dati || fase === 'avvio') return null;
  const { letture: tutte, citazioni, utenti } = dati;

  const nomeDi = (utente: string) => utenti.find((u) => u.login === utente)?.nome ?? utente;
  /** Le letture di un libro fatte da chi lo possiede. */
  const lettureDi = (libroId: string, utente: string | null) =>
    dallaPiuRecente(tutte.filter((l) => l.libroId === libroId && l.utente === utente));
  /** Anche le citazioni sono sempre di chi possiede il libro. */
  const citazioniDi = (libroId: string, utente: string | null) =>
    citazioni.filter((c) => c.libroId === libroId && c.utente === utente);
  const prova = async (lavoro: () => Promise<void>): Promise<boolean> => {
    setErrore(null);
    try {
      await lavoro();
      return true;
    } catch (problema) {
      setErrore(problema instanceof Error ? problema.message : 'Non riuscito.');
      return false;
    }
  };
  const avviso = errore && (
    <p role="alert" className="errore">
      {errore}
    </p>
  );
  const indietro = <a href="#/libri">Torna alla libreria</a>;

  if (!libro) {
    const tolto = cancellati.get(id);
    return (
      <div className="pagina">
        <Testata titolo={tolto ? 'Libro cancellato' : 'Libro non trovato'} />
        {tolto ? (
          <>
            <p role="status">«{tolto.libro.titolo}» non è più nella tua libreria.</p>
            <div className="azioni">
              <button
                type="button"
                onClick={() =>
                  void prova(async () => {
                    await archivio.annullaCancellazione(tolto);
                    cancellati.delete(id);
                  })
                }
              >
                Annulla la cancellazione
              </button>
              <a className="bottone secondario" href="#/libri">
                Torna alla libreria
              </a>
            </div>
            <p className="nota">Si può annullare finché non chiudi l’app.</p>
          </>
        ) : (
          // Uguale se il libro c'è ma è di chi non è un amico: l'indirizzo non deve rivelarlo.
          <>
            <p>
              Questo libro non c’è, o non è di un tuo amico. Se te ne hanno mandato l’indirizzo, in{' '}
              <a href="#/amici">Amici</a> puoi chiedere l’amicizia a chi te l’ha mandato.
            </p>
            <p>{indietro}</p>
          </>
        )}
        {avviso}
      </div>
    );
  }

  const { creatoDa } = libro;
  const desiderati = desideratiDi(dati);
  if (creatoDa && !eMio(libro, io)) {
    const mio = stessi.find((altro) => eMio(altro.libro, io)) ?? null;
    return (
      <LibroAmico
        libro={libro}
        fonte={fonte}
        login={creatoDa}
        nome={nomeDi(creatoDa)}
        letture={lettureDi(id, creatoDa)}
        citazioni={citazioniDi(id, creatoDa)}
        io={io}
        mio={mio}
        mioDesiderato={mio !== null && desiderati.has(mio.libro.id)}
        desiderato={desiderati.has(id)}
      />
    );
  }

  const mie = lettureDi(id, io);
  const mieCitazioni = citazioniDi(id, io);
  const etichetteNote = [
    ...new Set(tutte.filter((l) => l.utente === io).flatMap((l) => l.etichette)),
  ].sort((a, b) => a.localeCompare(b, 'it'));
  const amici = stessi
    .flatMap((altro) => {
      const { id: suo, creatoDa: di } = altro.libro;
      // Chi lo desidera soltanto non ce l'ha.
      if (!di || eMio(altro.libro, io) || desiderati.has(suo)) return [];
      const edizione = edizioneAConfronto(altro);
      return [
        {
          libro: altro.libro,
          nome: nomeDi(di),
          edizione,
          letture: lettureDi(suo, di),
          citazioni: citazioniDi(suo, di).length,
        },
      ];
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
  const altreMie = stessi.filter((altro) => eMio(altro.libro, io));
  const doppione = possibiliDoppioni([libro, ...altreMie.map((altro) => altro.libro)]).some(
    (coppia) => coppia.includes(libro),
  );
  const chiudiModifica = () => {
    // Subito, così il titolo a cui dare il fuoco c'è già.
    flushSync(() => setModifica(false));
    datiLibro.current?.focus({ preventScroll: true });
  };
  const salva = async (cambiati: Valori) => {
    const riuscito = await prova(async () => {
      if (!Object.keys(cambiati).length) return;
      const attuale = await visibili.libro(id);
      if (!attuale) throw new Error('Nel frattempo questo libro è stato cancellato.');
      await archivio.salva('libri', modificaLibro(attuale, cambiati, io));
    });
    if (riuscito) chiudiModifica();
  };
  const togli = (quali: Lettura[]) =>
    void prova(async () => {
      for (const lettura of quali) await archivio.cancellaLettura(lettura.id);
      setTolte(quali);
    });
  const cancella = () =>
    void prova(async () => {
      cancellati.set(id, await archivio.cancellaLibro(id));
      setModifica(false);
      window.scrollTo(0, 0);
    });

  return (
    <div className="pagina">
      <Testata titolo={libro.titolo} diLibro />
      {completato && !modifica && (
        <>
          {completato.pagine === null && <QuantePagine libroId={id} note={libro.pagine} />}
          <GeneriLibro dati={dati} libro={libro} />
        </>
      )}
      <div className="pagina-libro">
        <RiquadroCopertina id={libro.id}>
          <Copertina
            libro={libro}
            fonte={fonte}
            grande
            letto={mie.some(({ stato }) => stato === 'letto')}
          />
          <div role="status">
            {copertina && (
              <p className="appena-finito">
                {copertina.testo}{' '}
                {copertina.annulla && (
                  <button
                    type="button"
                    className="secondario"
                    aria-label="Annulla: rimetti la copertina di prima"
                    onClick={() =>
                      void prova(async () => {
                        await copertina.annulla?.();
                        setCopertina(null);
                      })
                    }
                  >
                    Annulla
                  </button>
                )}
              </p>
            )}
          </div>
          <CambiaCopertina libro={libro} io={io} cambiata={setCopertina} />
        </RiquadroCopertina>
        <div>
          <p className="pagina-libro-autore">{autoriDi(libro)}</p>
          {avviso}
          <div role="status">
            {tolte.length > 0 && (
              <p className="appena-finito">
                La tua lettura è stata tolta.{' '}
                <button
                  type="button"
                  className="secondario"
                  onClick={() =>
                    void prova(async () => {
                      for (const lettura of tolte) await archivio.salva('letture', lettura);
                      setTolte([]);
                    })
                  }
                >
                  Annulla
                </button>
              </p>
            )}
          </div>
          <DaCompletare libro={libro} io={io} prova={prova} />
          <MieLetture
            libro={libro}
            letture={mie}
            etichetteNote={etichetteNote}
            io={io}
            prova={prova}
            togli={togli}
          />
          <MieCitazioni
            libroId={id}
            citazioni={mieCitazioni}
            aggiungi={io !== null && !desiderati.has(id)}
          />
          <ChiAltro amici={amici} ioNo={desiderati.has(id)} />
          <AltreEdizioni altre={altreMie} desiderati={desiderati} doppione={doppione} />
          {modifica ? (
            <ModuloLibro dati={dati} libro={libro} salva={salva} annulla={chiudiModifica} />
          ) : (
            <DatiLibro libro={libro} titolo={datiLibro}>
              <div className="azioni">
                <button type="button" className="secondario" onClick={() => setModifica(true)}>
                  Modifica i dati
                </button>
                <CancellaLibro
                  titolo={libro.titolo}
                  conLettura={mie.length > 0}
                  citazioni={mieCitazioni.length}
                  cancella={cancella}
                />
              </div>
            </DatiLibro>
          )}
          <p>{indietro}</p>
        </div>
      </div>
    </div>
  );
}
