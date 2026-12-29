import { useRef, useState } from 'react';
import { creaLettura, modificaLettura } from '../../dominio/crea';
import type { Lettura, Libro } from '../../dominio/schemi';
import { AnchIo } from '../amici/AnchIo';
import { archivio } from '../dati';
import { ModuloLettura, type SceltaLettura } from './ModuloLettura';
import { MiaRecensione } from './Recensione';
import { Etichette, riassunto } from './riassunto';

/** Le letture di chi usa l'app. Di solito è una sola; dopo una rilettura di più. */
export function MieLetture({
  libro,
  letture,
  diAmici,
  etichetteNote,
  login,
  prova,
  togli,
}: {
  libro: Libro;
  /** Dalla più recente. */
  letture: Lettura[];
  /** Un amico l'ha inserito, segnato o ce l'ha: allora si può dire «Anch'io». */
  diAmici: boolean;
  etichetteNote: string[];
  login: string | null;
  prova: (lavoro: () => Promise<void>) => Promise<boolean>;
  togli: (letture: Lettura[]) => void;
}) {
  /** L'id della lettura che si sta modificando, oppure `nuova`. */
  const [aperta, setAperta] = useState<string | null>(null);
  const titolo = useRef<HTMLHeadingElement>(null);
  const passaA = (quale: string | null) => {
    setAperta(quale);
    // Il pulsante toccato sparisce: senza questo la tastiera ripartirebbe dall'inizio della pagina.
    titolo.current?.focus({ preventScroll: true });
  };

  const salva = (lettura: Lettura | null) => async (scelta: SceltaLettura) => {
    const riuscito = await prova(async () => {
      if (!lettura) {
        if (!login) return;
        await archivio.salva(
          'letture',
          creaLettura({ ...scelta, libroId: libro.id, utente: login }),
        );
        return;
      }
      // La recensione resta: si parte da com'è adesso nell'archivio.
      const attuale = await archivio.leggi('letture', lettura.id);
      if (!attuale) throw new Error('Nel frattempo questa lettura è stata tolta.');
      await archivio.salva('letture', modificaLettura(attuale, scelta));
    });
    if (riuscito) passaA(null);
  };

  return (
    <section aria-labelledby="mia-lettura" className="mia-lettura">
      <h2 id="mia-lettura" ref={titolo} tabIndex={-1}>
        La tua lettura
      </h2>
      {!login ? (
        <p>
          Per indicare a che punto sei e dare un voto,{' '}
          <a href="#/impostazioni">collega prima GitHub</a>.
        </p>
      ) : aperta === 'nuova' ? (
        <ModuloLettura
          lettura={null}
          rilettura={letture.length > 0}
          etichetteNote={etichetteNote}
          salva={salva(null)}
          annulla={() => passaA(null)}
          togli={() => {}}
        />
      ) : (
        !letture.length && (
          <>
            <p>Non hai ancora segnato questo libro.</p>
            {diAmici ? (
              <AnchIo libro={libro} login={login} mio={null} poi={() => passaA(null)} />
            ) : (
              <button type="button" onClick={() => passaA('nuova')}>
                Segna a che punto sei
              </button>
            )}
          </>
        )
      )}
      {login &&
        letture.map((lettura, i) =>
          aperta === lettura.id ? (
            <ModuloLettura
              key={lettura.id}
              lettura={lettura}
              etichetteNote={etichetteNote}
              salva={salva(lettura)}
              annulla={() => passaA(null)}
              togli={() => {
                togli([lettura]);
                passaA(null);
              }}
            />
          ) : (
            <div key={lettura.id} className="riga-lettura">
              {letture.length > 1 && <h3>{ordinale(letture.length - i)}</h3>}
              <p>{riassunto(lettura)}</p>
              <Etichette etichette={lettura.etichette} />
              <div className="azioni">
                <button type="button" className="secondario" onClick={() => passaA(lettura.id)}>
                  Modifica la lettura
                </button>
              </div>
              {(lettura.stato !== 'da-leggere' || lettura.recensione) && (
                <MiaRecensione lettura={lettura} />
              )}
            </div>
          ),
        )}
      {login && aperta !== 'nuova' && letture.some(finita) && (
        <div className="azioni">
          <button type="button" className="secondario" onClick={() => passaA('nuova')}>
            Aggiungi una rilettura
          </button>
        </div>
      )}
    </section>
  );
}

const finita = ({ stato }: Lettura) => stato === 'letto' || stato === 'abbandonato';

const ORDINALI = ['Prima', 'Seconda', 'Terza', 'Quarta', 'Quinta', 'Sesta', 'Settima', 'Ottava'];
const ordinale = (n: number) => `${ORDINALI[n - 1] ?? `${n}ª`} lettura`;
