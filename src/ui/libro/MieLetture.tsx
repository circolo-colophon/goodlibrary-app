import { useRef, useState } from 'react';
import { creaLettura, modificaLettura } from '../../dominio/crea';
import type { Lettura, Libro } from '../../dominio/schemi';
import { archivio, visibili } from '../dati';
import { Sole } from '../Sole';
import { ModuloLettura, type SceltaLettura } from './ModuloLettura';
import { MiaRecensione } from './Recensione';
import { Etichette, riassunto } from './riassunto';

/** Le letture di chi usa l'app. Di solito è una sola; dopo una rilettura di più. */
export function MieLetture({
  libro,
  letture,
  etichetteNote,
  io,
  prova,
  togli,
}: {
  libro: Libro;
  /** Dalla più recente. */
  letture: Lettura[];
  etichetteNote: string[];
  io: string | null;
  prova: (lavoro: () => Promise<void>) => Promise<boolean>;
  togli: (letture: Lettura[]) => void;
}) {
  /** L'id della lettura che si sta modificando, oppure `nuova`. */
  const [aperta, setAperta] = useState<string | null>(null);
  const titolo = useRef<HTMLHeadingElement>(null);
  /** Quante volte, da quando la pagina è aperta, il libro è diventato letto. */
  const [finiti, setFiniti] = useState(0);
  const passaA = (quale: string | null) => {
    setAperta(quale);
    // Il pulsante toccato sparisce: senza questo la tastiera ripartirebbe dall'inizio della pagina.
    titolo.current?.focus({ preventScroll: true });
  };

  const salva = (lettura: Lettura | null) => async (scelta: SceltaLettura) => {
    const riuscito = await prova(async () => {
      if (!lettura) {
        if (!io) return;
        await archivio.salva('letture', creaLettura({ ...scelta, libroId: libro.id, utente: io }));
        return;
      }
      // La recensione resta: si parte da com'è adesso nell'archivio.
      const attuale = await visibili.miaLettura(lettura.id);
      if (!attuale) throw new Error('Nel frattempo questa lettura è stata tolta.');
      await archivio.salva('letture', modificaLettura(attuale, scelta));
    });
    if (!riuscito) return;
    passaA(null);
    if (scelta.stato === 'letto' && lettura?.stato !== 'letto') setFiniti((n) => n + 1);
  };

  return (
    <section aria-labelledby="mia-lettura" className="mia-lettura">
      <h2 id="mia-lettura" ref={titolo} tabIndex={-1}>
        La tua lettura
        {finiti > 0 && <Sole key={finiti} />}
      </h2>
      {!io ? (
        <p>
          Per indicare a che punto sei e dare un voto, <a href="#/invito">usa il tuo invito</a>.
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
            <button type="button" onClick={() => passaA('nuova')}>
              Segna a che punto sei
            </button>
          </>
        )
      )}
      {io &&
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
      {io && aperta !== 'nuova' && letture.some(finita) && (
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
