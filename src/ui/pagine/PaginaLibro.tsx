import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { type Cancellazione, ErroreLibroInUso } from '../../archivio/archivio';
import type { NomeTabella } from '../../archivio/deposito';
import { modificaLibro } from '../../dominio/crea';
import { dataInParole, oggi } from '../../dominio/date';
import { dallaPiuRecente } from '../../dominio/libreria';
import type { Lettura, Libro } from '../../dominio/schemi';
import type { Valori } from '../aggiungi/scheda';
import { archivio, colori, servizio, useDati, useSync } from '../dati';
import { Copertina } from '../libreria/Copertina';
import type { Fonte } from '../libreria/colori';
import { autoriDi } from '../libreria/testi';
import { CambiaCopertina, type CopertinaCambiata } from '../libro/CambiaCopertina';
import { CancellaLibro } from '../libro/CancellaLibro';
import { Copie } from '../libro/Copie';
import { LettureAmici } from '../libro/LettureAmici';
import { MieLetture } from '../libro/MieLetture';
import { ModuloLibro } from '../libro/ModuloLibro';
import { Testata } from '../Testata';
import '../libreria/libreria.css';
import '../libro/libro.css';
import '../amici/amici.css';

const TABELLE: NomeTabella[] = ['libri', 'letture', 'utenti'];
const fonte: Fonte = { copertina: (id) => servizio.copertina(id), colori };

const CAMPI: [string, (libro: Libro) => string | number | null][] = [
  ['Sottotitolo', (l) => l.sottotitolo],
  ['Editore', (l) => l.editore],
  ['Collana', (l) => [l.collana, l.numeroCollana].filter(Boolean).join(', ')],
  ['Anno dell’edizione', (l) => l.annoEdizione],
  ['Prima edizione', (l) => l.annoPrimaEdizione],
  ['Edizione', (l) => l.edizione],
  ['Ristampa', (l) => l.ristampa],
  ['Anno di stampa', (l) => l.annoStampa],
  ['Titolo originale', (l) => l.titoloOriginale],
  ['Traduzione', (l) => l.traduttori.join(', ')],
  ['A cura di', (l) => l.curatori.join(', ')],
  ['Pagine', (l) => l.pagine],
  ['Generi', (l) => l.generi.join(', ')],
  ['ISBN', (l) => l.isbn],
  ['Altro', (l) => l.altro],
];

/** I libri cancellati da quando l'app è aperta: tornando sulla scheda si può ancora annullare. */
const cancellati = new Map<string, Cancellazione>();

export function PaginaLibro({ id }: { id: string }) {
  const { login, fase } = useSync();
  const carica = useCallback(async () => {
    const [libro, letture, utenti] = await Promise.all([
      archivio.leggi('libri', id),
      archivio.elenca('letture'),
      archivio.elenca('utenti'),
      colori.carica(),
    ]);
    const sue = dallaPiuRecente(letture.dati.filter(({ libroId }) => libroId === id));
    return { libro, letture: sue, tutte: letture.dati, utenti: utenti.dati };
  }, [id]);
  const dati = useDati(carica, TABELLE);
  const [modifica, setModifica] = useState(false);
  const [tolte, setTolte] = useState<Lettura[]>([]);
  const [copertina, setCopertina] = useState<CopertinaCambiata | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const datiLibro = useRef<HTMLHeadingElement>(null);
  const titolo = dati?.libro?.titolo;
  useEffect(() => {
    if (titolo) document.title = `${titolo} - GoodLibrary`;
  }, [titolo]);

  // Prima di sapere chi usa l'app, le sue letture sembrerebbero di altri.
  if (!dati || fase === 'avvio') return null;
  const { libro, letture, tutte, utenti } = dati;

  const nomeDi = (utente: string) => utenti.find((u) => u.login === utente)?.nome ?? utente;
  const prova = async (lavoro: () => Promise<void>): Promise<boolean> => {
    setErrore(null);
    try {
      await lavoro();
      return true;
    } catch (problema) {
      setErrore(
        problema instanceof ErroreLibroInUso
          ? `Non si può cancellare: nel frattempo lo ha segnato ${problema.utenti.map(nomeDi).join(', ')}.`
          : problema instanceof Error
            ? problema.message
            : 'Non riuscito.',
      );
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
            <p role="status">«{tolto.libro.titolo}» non è più in libreria.</p>
            <div className="azioni">
              <button
                type="button"
                onClick={() =>
                  void prova(async () => {
                    await archivio.annullaCancellazione(tolto, login);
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
          <p>Questo libro non c’è, o è stato cancellato. {indietro}</p>
        )}
        {avviso}
      </div>
    );
  }

  const mie = letture.filter(({ utente }) => utente === login);
  const etichetteNote = [
    ...new Set(tutte.filter((l) => l.utente === login).flatMap((l) => l.etichette)),
  ].sort((a, b) => a.localeCompare(b, 'it'));
  const altri = [
    ...letture.map(({ utente }) => utente),
    ...utenti.filter(({ copie }) => copie.includes(id)).map((u) => u.login),
  ].filter((utente) => utente !== login);
  const chiudiModifica = () => {
    // Subito, così il titolo a cui dare il fuoco c'è già.
    flushSync(() => setModifica(false));
    datiLibro.current?.focus({ preventScroll: true });
  };
  const salva = async (cambiati: Valori) => {
    const riuscito = await prova(async () => {
      if (!Object.keys(cambiati).length) return;
      const attuale = await archivio.leggi('libri', id);
      if (!attuale) throw new Error('Nel frattempo questo libro è stato cancellato.');
      await archivio.salva('libri', modificaLibro(attuale, cambiati, login));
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
      cancellati.set(id, await archivio.cancellaLibro(id, login));
      setModifica(false);
      window.scrollTo(0, 0);
    });

  const campi = CAMPI.map(([nome, di]) => ({ nome, valore: di(libro) })).filter((c) => c.valore);
  return (
    <div className="pagina">
      <Testata titolo={libro.titolo} />
      <div className="pagina-libro">
        <div className="pagina-libro-copertina">
          <Copertina libro={libro} fonte={fonte} grande />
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
          <CambiaCopertina libro={libro} login={login} nomeDi={nomeDi} cambiata={setCopertina} />
        </div>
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
          <MieLetture
            libro={libro}
            letture={mie}
            diAmici={altri.length > 0 || (libro.creatoDa !== null && libro.creatoDa !== login)}
            etichetteNote={etichetteNote}
            login={login}
            prova={prova}
            togli={togli}
          />
          <LettureAmici
            letture={letture.filter(({ utente }) => utente !== login)}
            nomeDi={nomeDi}
          />
          <Copie libroId={id} utenti={utenti} login={login} prova={prova} />
          {modifica ? (
            <ModuloLibro libro={libro} salva={salva} annulla={chiudiModifica} />
          ) : (
            <section aria-labelledby="dati-libro">
              <h2 id="dati-libro" ref={datiLibro} tabIndex={-1}>
                Dati del libro
              </h2>
              <dl className="dati">
                {campi.map(({ nome, valore }) => (
                  <div key={nome}>
                    <dt>{nome}</dt>
                    <dd>{valore}</dd>
                  </div>
                ))}
              </dl>
              <p className="nota">{ultimaModifica(libro, login, nomeDi)}</p>
              <div className="azioni">
                <button type="button" className="secondario" onClick={() => setModifica(true)}>
                  Modifica i dati
                </button>
                <CancellaLibro
                  titolo={libro.titolo}
                  altri={[...new Set(altri)].map(nomeDi)}
                  mie={mie}
                  cancella={cancella}
                  togli={() => togli(mie)}
                />
              </div>
            </section>
          )}
          <p>{indietro}</p>
        </div>
      </div>
    </div>
  );
}

/** `Modificato da Bea il 28 dicembre 2026`, oppure chi l'ha aggiunto se non l'ha toccato nessuno. */
function ultimaModifica(
  { creatoDa, creatoIl, modificatoDa, modificatoIl }: Libro,
  login: string | null,
  nomeDi: (utente: string) => string,
): string {
  const intatto = modificatoIl === creatoIl;
  const [chi, quando] = intatto ? [creatoDa, creatoIl] : [modificatoDa, modificatoIl];
  const da = chi && (chi === login ? ' da te' : ` da ${nomeDi(chi)}`);
  const il = quando && ` il ${dataInParole(oggi(new Date(quando)))}`;
  return `${intatto ? 'Aggiunto' : 'Modificato'}${da ?? ''}${il ?? ''}`;
}
