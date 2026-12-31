import { useEffect, useMemo, useState } from 'react';
import type { Amico } from '../../dominio/amici';
import { abbastanza, cercaTraAmici, type Posseduto, type TraAmici } from '../../dominio/traAmici';
import { fonte } from '../dati';
import { Medaglione } from '../emblemi/Medaglione';
import { CampoCerca } from '../libreria/CampoCerca';
import { Copertina } from '../libreria/Copertina';
import { autoriDi, dettaglioEdizione, edizioneDi, quantiLibri } from '../libreria/testi';
import { indirizzoLibro } from '../rotte';

/** Quanti libri si mostrano per volta: ognuno ha la sua copertina da caricare. */
const PER_VOLTA = 30;

/** Aprendo un libro e tornando indietro si ritrova ciò che si era cercato. */
let ultimo = '';

/** Cerca un libro nelle librerie di tutti gli amici insieme. `amici` sono solo quelli veri. */
export function ChiCeLHa({ amici }: { amici: Amico[] }) {
  const [cercato, setCercato] = useState(ultimo);
  const [quanti, setQuanti] = useState(PER_VOLTA);
  useEffect(() => {
    ultimo = cercato;
  }, [cercato]);
  const { prepara, cerca } = useMemo(
    () => cercaTraAmici(amici.flatMap(({ posseduti }) => posseduti)),
    [amici],
  );
  const trovati = useMemo(() => cerca(cercato, quanti), [cerca, cercato, quanti]);
  const persone = new Map(amici.map((amico) => [amico.login, amico]));
  // Se nessuno ha ancora un libro non c'è dove cercare.
  if (!amici.some(({ posseduti }) => posseduti.length)) return null;
  return (
    <section aria-labelledby="chi-ce-l-ha" className="chi-ce-l-ha">
      <h2 id="chi-ce-l-ha">Chi ce l’ha?</h2>
      <CampoCerca
        nome="Cerca un libro tra quelli degli amici"
        esempio="Titolo, autore, genere…"
        cercato={cercato}
        prepara={prepara}
        cambia={(testo) => {
          setCercato(testo);
          setQuanti(PER_VOLTA);
        }}
      />
      <p role="status" className="chi-esito">
        {abbastanza(cercato) && esito(trovati, cercato.trim())}
      </p>
      {trovati.libri.length > 0 && (
        <ul className="diario">
          {trovati.libri.map((uno) => (
            <Trovato key={uno.libro.id} uno={uno} persone={persone} />
          ))}
        </ul>
      )}
      {trovati.altri && (
        <button
          type="button"
          className="secondario chi-altri"
          onClick={() => setQuanti(quanti + PER_VOLTA)}
        >
          Mostra altri libri
        </button>
      )}
    </section>
  );
}

function esito({ libri, altri, simili }: TraAmici, cercato: string): string {
  // Vale anche se il libro ce l'ha qualcuno che non è un amico: non si deve capire.
  if (!libri.length) return `Nessuno dei tuoi amici ha un libro che corrisponde a «${cercato}».`;
  const quanti = altri ? `I primi ${quantiLibri(libri.length)}` : quantiLibri(libri.length);
  return simili ? `Non c’è «${cercato}». Con un errore di battitura: ${quanti}.` : `${quanti}.`;
}

function Trovato({
  uno: { libro, copie },
  persone,
}: {
  uno: Posseduto;
  persone: ReadonlyMap<string, Amico>;
}) {
  return (
    <li className="trovato">
      <Copertina libro={libro} fonte={fonte} />
      <div className="diario-testo">
        <strong>{libro.titolo}</strong>
        <span>{autoriDi(libro)}</span>
        <small>{edizioneDi(libro)}</small>
        <ul className="chi-copie" aria-label="Chi ce l’ha">
          {copie.map((copia) => {
            const login = copia.libro.creatoDa ?? '';
            const chi = persone.get(login) ?? { login, nome: login };
            return (
              <li key={copia.libro.id} className="chi-copia">
                <a
                  className="chi-nome"
                  href={indirizzoLibro(copia.libro.id)}
                  aria-label={`${chi.nome}: ${copia.libro.titolo}`}
                >
                  <Medaglione persona={chi} misura={32} />
                  {chi.nome}
                </a>
                {copia.altraEdizione && (
                  <small>
                    {['Un’altra edizione', dettaglioEdizione(copia.libro)]
                      .filter(Boolean)
                      .join(': ')}
                  </small>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </li>
  );
}
