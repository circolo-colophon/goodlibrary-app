import { useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { CopertinaPronta } from '../copertina/CopertinaPronta';
import { EditorCopertina } from '../copertina/EditorCopertina';
import { BORDI_DUBBI, RITOCCO_INIZIALE } from '../copertina/ritocco';
import { useSync } from '../dati';
import { Finestra } from '../Finestra';
import { type Bozza, daLeggere, TIPI_FOTO, testiDellaFonte } from './bozza';
import { idCampo, Stato } from './Campo';
import { useSessioneAttuale } from './contesto';
import { BarraSalva, type Lettura, Riga, useCampi } from './modulo';
import { AzioniLettura, StatoLettura } from './PassoFoto';
import { Ritaglio, Zona } from './Ritaglio';
import {
  type CampoScheda,
  componi,
  compresa,
  correzioni,
  etichettaDi,
  type Gruppo,
  IN_EVIDENZA,
  interpreta,
  raggruppa,
  type Vista,
} from './scheda';
import type { StatoSessione } from './sessione';
import { PAGINE } from './testi';

export function SchedaLibro({ stato, lettura }: { stato: StatoSessione; lettura: Lettura }) {
  const sessione = useSessioneAttuale();
  const { bozza, fase, errore } = stato;
  const { io } = useSync();
  const { estrazione, viste } = lettura;
  // Un dettaglio letto dalla stessa riga di un campo in evidenza sta lì, accanto al suo ritaglio.
  const gruppi = useMemo(() => {
    const tutti = raggruppa(componi(estrazione, {}));
    const principale = (g: Gruppo) => g.campi.some((c) => IN_EVIDENZA.includes(c));
    return { principali: tutti.filter(principale), altri: tutti.filter((g) => !principale(g)) };
  }, [estrazione]);
  const { rendi, vaiA, restano } = useCampi(bozza, lettura);
  const [dettagli, setDettagli] = useState(false);
  const [mostraErrori, setMostraErrori] = useState(false);
  const { valori, errori } = useMemo(() => interpreta(viste), [viste]);

  const inLettura = TIPI_FOTO.filter((tipo) => daLeggere(bozza.foto[tipo]));
  const occupate = stato.inArrivo.length > 0 || inLettura.length > 0;
  // Dall'alto in basso, come si vedono.
  const daVedere = [...gruppi.principali, ...gruppi.altri]
    .flatMap((g) => g.campi)
    .filter((campo) => restano.includes(campo));
  const mostra = (campo: CampoScheda) => {
    if (gruppi.altri.some((g) => g.campi.includes(campo))) flushSync(() => setDettagli(true));
  };

  function salva() {
    const primo = viste.find((v) => errori[v.campo])?.campo;
    if (primo) {
      flushSync(() => setMostraErrori(true));
      mostra(primo);
      document.getElementById(idCampo(primo))?.focus();
      return;
    }
    const { titolo } = valori;
    if (!titolo) return;
    void sessione.salva({ ...valori, titolo }, io, {
      proposti: componi(estrazione, {}).filter((v) => v.testo).length,
      correzioni: correzioni(estrazione, viste, (fonte) => testiDellaFonte(bozza, fonte)),
    });
  }

  const modificabili = (gruppo: Gruppo) => (
    <Riga key={gruppo.campi[0]} gruppo={gruppo} viste={viste} bozza={bozza}>
      {gruppo.campi.map((nome) => rendi(nome, gruppo, mostraErrori ? errori[nome] : undefined))}
    </Riga>
  );

  return (
    <div className="scheda-libro" aria-busy={fase === 'salvo'}>
      <section aria-label="Dati principali" className="principali">
        {gruppi.principali.map(modificabili)}
      </section>
      <section aria-labelledby="altri-dettagli" className="dettagli">
        <h2 id="altri-dettagli">Altri dettagli</h2>
        {dettagli ? (
          gruppi.altri.map(modificabili)
        ) : (
          <Riassunto gruppi={gruppi.altri} viste={viste} bozza={bozza} />
        )}
        <button
          type="button"
          className="secondario"
          aria-expanded={dettagli}
          onClick={() => setDettagli(!dettagli)}
        >
          {dettagli ? 'Chiudi gli altri dettagli' : 'Modifica gli altri dettagli'}
        </button>
      </section>
      <section aria-labelledby="foto-lette" className="foto-lette">
        <h2 id="foto-lette">Le tue foto</h2>
        {Object.keys(bozza.foto).length > 0 && (
          <>
            <p>
              Confronta ogni valore con il ritaglio della foto: possono essere sbagliati anche
              quelli letti.
            </p>
            <StrisciaFoto bozza={bozza} />
          </>
        )}
        <button
          type="button"
          className="secondario"
          onClick={() => sessione.imposta({ passo: 'foto' })}
        >
          Torna alle foto
        </button>
      </section>
      <CopertinaDaSalvare bozza={bozza} />
      <BarraSalva
        restano={daVedere.length}
        vaiAlPrimo={() => {
          const [primo] = daVedere;
          if (!primo) return;
          mostra(primo);
          vaiA(primo);
        }}
        occupate={occupate}
        salvo={fase === 'salvo'}
        salva={salva}
        avviso={
          <>
            {errore && (
              <p role="alert" className="errore">
                {errore}
              </p>
            )}
            {mostraErrori && Object.keys(errori).length > 0 && (
              <p className="errore">Prima di salvare correggi i campi segnalati.</p>
            )}
          </>
        }
      >
        {inLettura.length > 0 && (
          <button
            type="button"
            className="secondario"
            onClick={() => {
              for (const tipo of inLettura) sessione.annulla(tipo);
            }}
          >
            Non aspettare la lettura
          </button>
        )}
      </BarraSalva>
    </div>
  );
}

/** Gli altri dettagli a sezione chiusa: si leggono e si controllano, ma non si modificano. */
function Riassunto({ gruppi, viste, bozza }: { gruppi: Gruppo[]; viste: Vista[]; bozza: Bozza }) {
  const di = (gruppo: Gruppo) => viste.filter((v) => gruppo.campi.includes(v.campo));
  const vuote = gruppi.flatMap(di).filter((v) => v.stato === 'vuoto');
  return (
    <>
      {gruppi.map((gruppo) => {
        const piene = di(gruppo).filter((v) => v.stato !== 'vuoto');
        if (!piene.length) return null;
        return (
          <Riga key={gruppo.campi[0]} gruppo={gruppo} viste={viste} bozza={bozza}>
            <dl>
              {piene.map((vista) => (
                <div
                  key={vista.campo}
                  className="campo"
                  data-campo={vista.campo}
                  data-stato={vista.stato}
                >
                  <dt className="intestazione">
                    {etichettaDi(vista.campo)} <Stato vista={vista} />
                  </dt>
                  <dd className="valore">
                    <span>{vista.testo}</span>
                    {vista.fonte && !compresa(vista.fonte, gruppo.fonte) && (
                      <Ritaglio fonte={vista.fonte} pagine={bozza} di={etichettaDi(vista.campo)} />
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </Riga>
        );
      })}
      {vuote.length > 0 && (
        <ul className="vuoti">
          {vuote.map((vista) => (
            <li key={vista.campo}>
              {etichettaDi(vista.campo)} <Stato vista={vista} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function StrisciaFoto({ bozza }: { bozza: Bozza }) {
  const [grande, setGrande] = useState<(typeof TIPI_FOTO)[number] | null>(null);
  const foto = grande && bozza.foto[grande];
  return (
    <div>
      <ul className="striscia">
        {TIPI_FOTO.map((tipo) => {
          const sua = bozza.foto[tipo];
          if (!sua) return null;
          return (
            <li key={tipo}>
              <button
                type="button"
                className="ritaglio"
                aria-label={`Ingrandisci la foto ${PAGINE[tipo].della}`}
                onClick={() => setGrande(tipo)}
              >
                <Zona tipo={tipo} misure={sua} altezza={6} />
              </button>
              <div>
                <strong>{PAGINE[tipo].nome}</strong>
                <p role="status">
                  <StatoLettura foto={sua} />
                </p>
                <AzioniLettura tipo={tipo} foto={sua} />
              </div>
            </li>
          );
        })}
      </ul>
      {grande && foto && (
        <Finestra titolo={PAGINE[grande].nome} chiudi={() => setGrande(null)}>
          <div className="ingrandita">
            <Zona tipo={grande} misure={foto} alt={`Foto intera ${PAGINE[grande].della}`} />
          </div>
          <button type="button" onClick={() => setGrande(null)}>
            Chiudi
          </button>
        </Finestra>
      )}
    </div>
  );
}

function CopertinaDaSalvare({ bozza }: { bozza: Bozza }) {
  const sessione = useSessioneAttuale();
  const [ritaglia, setRitaglia] = useState(false);
  const foto = bozza.foto.copertina;
  const { copertina } = sessione.leggiStato().immagini;
  if (!foto || !copertina) return null;
  const ritocco = bozza.ritocco ?? RITOCCO_INIZIALE;
  return (
    <section aria-labelledby="copertina-da-salvare">
      <h2 id="copertina-da-salvare">Copertina</h2>
      <p className="nota">
        È l’unica foto che si conserva. Le altre si eliminano dopo il salvataggio.
      </p>
      <CopertinaPronta
        foto={copertina}
        ritocco={ritocco}
        altezza={14}
        alt="La copertina come sarà salvata"
      />
      {!ritocco.angoli && (
        <p className="nota">Non ho trovato i bordi del libro: così si salva la foto intera.</p>
      )}
      {ritocco.dubbi && <p className="avviso-foto">{BORDI_DUBBI}</p>}
      <div className="azioni">
        <button type="button" className="secondario" onClick={() => setRitaglia(true)}>
          Sistema la copertina
        </button>
      </div>
      {ritaglia && (
        <EditorCopertina
          key={foto.id}
          foto={copertina}
          iniziale={ritocco}
          conferma="Usa questa copertina"
          chiudi={() => setRitaglia(false)}
          usa={(scelto) => {
            setRitaglia(false);
            sessione.imposta({ ritocco: scelto });
          }}
        />
      )}
    </section>
  );
}
