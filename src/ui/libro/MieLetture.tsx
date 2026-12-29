import { useRef, useState } from 'react';
import { creaLettura, modificaLettura } from '../../dominio/crea';
import { dataInParole } from '../../dominio/date';
import type { Lettura } from '../../dominio/schemi';
import { archivio } from '../dati';
import { NOMI_STATI } from '../libreria/testi';
import { ModuloLettura, type SceltaLettura, votoInTesto } from './ModuloLettura';

/** Stato, date e voto di chi usa l'app. Di solito una lettura sola; dopo una rilettura di più. */
export function MieLetture({
  libroId,
  letture,
  login,
  prova,
  togli,
}: {
  libroId: string;
  /** Dalla più recente. */
  letture: Lettura[];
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
        await archivio.salva('letture', creaLettura({ ...scelta, libroId, utente: login }));
        return;
      }
      // Recensione ed etichette restano: si parte da com'è adesso nell'archivio.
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
      {login &&
        letture.map((lettura) =>
          aperta === lettura.id ? (
            <ModuloLettura
              key={lettura.id}
              lettura={lettura}
              salva={salva(lettura)}
              annulla={() => passaA(null)}
              togli={() => {
                togli([lettura]);
                passaA(null);
              }}
            />
          ) : (
            <div key={lettura.id} className="riga-lettura">
              <p>{riassunto(lettura)}</p>
              <button type="button" className="secondario" onClick={() => passaA(lettura.id)}>
                Modifica la lettura
              </button>
            </div>
          ),
        )}
    </section>
  );
}

/** `Letto, dal 3 marzo 2026 al 12 aprile 2026, voto 4,5 su 5`. */
function riassunto({ stato, inizio, fine, voto }: Lettura): string {
  return [
    NOMI_STATI[stato],
    inizio && `iniziato: ${dataInParole(inizio)}`,
    fine && `${stato === 'abbandonato' ? 'lasciato' : 'finito'}: ${dataInParole(fine)}`,
    voto && `voto ${votoInTesto(voto)}`,
  ]
    .filter(Boolean)
    .join(', ');
}
