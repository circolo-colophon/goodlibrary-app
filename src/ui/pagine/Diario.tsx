import { useState } from 'react';
import { dataInParole, MESI } from '../../dominio/date';
import {
  type AnnoDiario,
  contaPerAnno,
  type Finita,
  perAnnoEMese,
  primeParole,
} from '../../dominio/diario';
import { useLargo } from '../aspetto';
import { fonte } from '../dati';
import { useFinite } from '../diario/letture';
import { SenzaLetture } from '../diario/SenzaLetture';
import { Copertina } from '../libreria/Copertina';
import { autoriDi, quantiLibri, votoInTesto } from '../libreria/testi';
import { indirizzoLibro } from '../rotte';
import { Stelle } from '../Voto';
import '../libreria/libreria.css';
import '../diario/diario.css';

/** Quante letture si mostrano per volta: ognuna ha la sua copertina da caricare. */
const PER_VOLTA = 60;

export function Diario() {
  const { finite, io, citazioni } = useFinite();
  const largo = useLargo();
  const [quante, setQuante] = useState(PER_VOLTA);
  if (!finite) return null;
  // Sul telefono è l'unica strada: serve anche a chi non ha finito nessun libro, per l'obiettivo.
  const statistiche = !largo && io;
  const altrePagine = (statistiche || citazioni) && (
    <div className="azioni altre-pagine">
      {statistiche && (
        <a className="bottone secondario" href="#/statistiche">
          Statistiche
        </a>
      )}
      {citazioni && (
        <a className="bottone secondario" href="#/citazioni">
          Le tue citazioni
        </a>
      )}
    </div>
  );
  if (!finite.length) {
    return (
      <>
        {altrePagine}
        <SenzaLetture io={io} />
      </>
    );
  }
  const conti = contaPerAnno(finite);
  return (
    <>
      {altrePagine}
      {perAnnoEMese(finite.slice(0, quante)).map((anno) => (
        <Anno key={anno.anno} anno={anno} quanti={conti.get(anno.anno) ?? 0} />
      ))}
      {finite.length > quante && (
        <button type="button" className="secondario" onClick={() => setQuante(quante + PER_VOLTA)}>
          Mostra altre letture
        </button>
      )}
    </>
  );
}

function Anno({ anno: { anno, mesi }, quanti }: { anno: AnnoDiario; quanti: number }) {
  const id = `anno-${anno ?? 'senza-data'}`;
  return (
    <section aria-labelledby={id} className="diario-anno">
      <h2 id={id}>
        {anno ?? 'Senza data'} <small>{quantiLibri(quanti)}</small>
      </h2>
      {mesi.map(({ mese, finite }) => (
        <div key={mese}>
          {anno !== null && <h3>{mese === null ? 'Senza mese' : maiuscola(MESI[mese] ?? '')}</h3>}
          <ul className="diario">
            {finite.map((finita) => (
              <Voce key={finita.lettura.id} finita={finita} />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

const maiuscola = (testo: string) => testo.charAt(0).toUpperCase() + testo.slice(1);

function Voce({ finita: { libro, lettura, rilettura } }: { finita: Finita }) {
  const { fine, voto } = lettura;
  const recensione = primeParole(lettura.recensione);
  return (
    <li>
      <a href={indirizzoLibro(libro.id)}>
        <Copertina libro={libro} fonte={fonte} />
        <span className="diario-testo">
          <strong>{libro.titolo}</strong>
          <span>{autoriDi(libro)}</span>
          {(fine || rilettura) && (
            <small>
              {[fine && `Finito: ${dataInParole(fine)}`, rilettura && 'rilettura']
                .filter(Boolean)
                .join(', ')}
            </small>
          )}
          {voto && (
            <span className="diario-voto">
              <Stelle voto={voto} /> {votoInTesto(voto)}
            </span>
          )}
          {recensione && <span className="diario-recensione">{recensione}</span>}
        </span>
      </a>
    </li>
  );
}
