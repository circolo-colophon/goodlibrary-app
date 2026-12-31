import { Fragment } from 'react';
import { REGISTRO, TEMPI_CITAZIONI } from '../../archivio/archivio';
import { istante } from '../../dominio/date';
import {
  inSecondi,
  MODI,
  mediana,
  perModo,
  riassumi,
  SCHEMA_REGISTRO,
  type VoceRegistro,
} from '../aggiungi/registro';
import { BottoneConferma } from '../BottoneConferma';
import { SCHEMA_TEMPI } from '../citazioni/tempi';
import { archivio, useDati } from '../dati';
import { scarica } from '../scarica';

const carica = async () => ({
  voci: (await archivio.leggiMeta(REGISTRO, SCHEMA_REGISTRO)) ?? [],
  pagine: (await archivio.leggiMeta(TEMPI_CITAZIONI, SCHEMA_TEMPI)) ?? [],
});

/** Due elenchi in uno: chi lo cancella li vuole via tutti e due. */
async function cancella() {
  await archivio.eliminaMeta(REGISTRO);
  await archivio.eliminaMeta(TEMPI_CITAZIONI);
}

/** Il file va in `samples/`: serve a migliorare le regole di estrazione. */
function esporta(voci: VoceRegistro[]) {
  const file = new Blob([JSON.stringify(voci, null, 2)], { type: 'application/json' });
  scarica(file, `errori-lettura-${istante().slice(0, 10)}.json`);
}

export function ErroriLettura() {
  const dati = useDati(carica);
  if (!dati) return null;
  const { voci, pagine } = dati;
  const riassunto = riassumi(voci);
  const { libri, correzioni } = riassunto;
  const { letturaMediana, letturaMassima } = riassunto;
  // Dal tocco alla pagina letta, senza il primo avvio del motore, che si paga una volta sola.
  const attese = pagine.map(({ spiana, lettura }) => spiana + lettura);
  const attesa = mediana(attese);
  return (
    <section aria-labelledby="errori-lettura">
      <h3 id="errori-lettura">Tempi ed errori di lettura</h3>
      {libri === 0 && attesa === null ? (
        <p>
          Quando aggiungi un libro dalle foto, qui trovi quanto ci è voluto e che cosa hai dovuto
          correggere.
        </p>
      ) : (
        <>
          <p>
            Restano su questo dispositivo.{' '}
            {libri > 0 && 'Il file contiene i titoli e i valori corretti.'}
          </p>
          <dl className="dati">
            {libri > 0 && (
              <>
                <dt>Libri aggiunti dalle foto</dt>
                <dd>{libri}</dd>
                <dt>Campi corretti a mano, in tutto</dt>
                <dd>{correzioni}</dd>
              </>
            )}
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
            {attesa !== null && (
              <>
                <dt>Lettura di una pagina per una citazione, mediana e massimo</dt>
                <dd>
                  {inSecondi(attesa)} s e {inSecondi(Math.max(...attese))} s, su {pagine.length}
                </dd>
              </>
            )}
          </dl>
          <div className="azioni">
            {libri > 0 && (
              <button type="button" onClick={() => esporta(voci)}>
                Esporta errori di lettura
              </button>
            )}
            <BottoneConferma
              domanda="Cancellare l’elenco? I libri restano."
              conferma="Sì, cancella"
              esegui={() => void cancella()}
            >
              Cancella l’elenco
            </BottoneConferma>
          </div>
        </>
      )}
    </section>
  );
}
