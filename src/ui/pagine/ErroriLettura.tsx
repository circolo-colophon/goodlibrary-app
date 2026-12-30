import { Fragment } from 'react';
import { REGISTRO } from '../../archivio/archivio';
import { istante } from '../../dominio/date';
import {
  inSecondi,
  MODI,
  perModo,
  riassumi,
  SCHEMA_REGISTRO,
  type VoceRegistro,
} from '../aggiungi/registro';
import { BottoneConferma } from '../BottoneConferma';
import { archivio, useDati } from '../dati';
import { scarica } from '../scarica';

const carica = async () => (await archivio.leggiMeta(REGISTRO, SCHEMA_REGISTRO)) ?? [];

/** Il file va in `samples/`: serve a migliorare le regole di estrazione. */
function esporta(voci: VoceRegistro[]) {
  const file = new Blob([JSON.stringify(voci, null, 2)], { type: 'application/json' });
  scarica(file, `errori-lettura-${istante().slice(0, 10)}.json`);
}

export function ErroriLettura() {
  const voci = useDati(carica);
  if (!voci) return null;
  const riassunto = riassumi(voci);
  const { libri, correzioni } = riassunto;
  const { letturaMediana, letturaMassima } = riassunto;
  return (
    <section aria-labelledby="errori-lettura">
      <h2 id="errori-lettura">Tempi ed errori di lettura</h2>
      {libri === 0 ? (
        <p>
          Quando aggiungi un libro dalle foto, qui trovi quanto ci è voluto e che cosa hai dovuto
          correggere.
        </p>
      ) : (
        <>
          <p>Restano su questo dispositivo. Il file contiene i titoli e i valori corretti.</p>
          <dl className="dati">
            <dt>Libri aggiunti dalle foto</dt>
            <dd>{libri}</dd>
            <dt>Campi corretti a mano, in tutto</dt>
            <dd>{correzioni}</dd>
            {perModo(voci).map(({ modo, libri: quanti, ...tempi }) => (
              <Fragment key={modo}>
                <dt>
                  {MODI[modo]}: {quanti}
                </dt>
                <dd>
                  {tempi.secondi === null
                    ? 'tempo non noto'
                    : `${Math.round(tempi.secondi)} s, mediana`}
                  {tempi.secondiFoto !== null &&
                    tempi.secondiControllo !== null &&
                    ` (foto ${Math.round(tempi.secondiFoto)} s, controllo ${Math.round(tempi.secondiControllo)} s)`}
                </dd>
              </Fragment>
            ))}
            {letturaMediana !== null && letturaMassima !== null && (
              <>
                <dt>Lettura di una foto, mediana e massimo</dt>
                <dd>
                  {inSecondi(letturaMediana)} s e {inSecondi(letturaMassima)} s
                </dd>
              </>
            )}
          </dl>
          <div className="azioni">
            <button type="button" onClick={() => esporta(voci)}>
              Esporta errori di lettura
            </button>
            <BottoneConferma
              domanda="Cancellare l’elenco? I libri restano."
              conferma="Sì, cancella"
              esegui={() => void archivio.eliminaMeta(REGISTRO)}
            >
              Cancella l’elenco
            </BottoneConferma>
          </div>
        </>
      )}
    </section>
  );
}
