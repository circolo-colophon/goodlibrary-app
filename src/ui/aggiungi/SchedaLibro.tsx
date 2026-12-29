import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { doppioni } from '../../dominio/doppioni';
import type { Libro } from '../../dominio/schemi';
import { eMio } from '../../dominio/stesso';
import type { Estrazione } from '../../estrazione/tipi';
import { CopertinaPronta } from '../copertina/CopertinaPronta';
import { EditorCopertina } from '../copertina/EditorCopertina';
import { RITOCCO_INIZIALE } from '../copertina/ritocco';
import { archivio, sessione, useDati, useSync } from '../dati';
import { Finestra } from '../Finestra';
import { type Bozza, daLeggere, estraiDa, TIPI_FOTO, testiDellaFonte } from './bozza';
import { Campo, idCampo, Stato } from './Campo';
import { AzioniLettura, StatoLettura } from './PassoFoto';
import { Ritaglio, Zona } from './Ritaglio';
import {
  type CampoScheda,
  componi,
  compresa,
  correzioni,
  DETTAGLI,
  etichettaDi,
  type Gruppo,
  IN_EVIDENZA,
  interpreta,
  raggruppa,
  type Scelta,
  type Vista,
} from './scheda';
import type { StatoSessione } from './sessione';
import { PAGINE } from './testi';

const caricaLibri = async () => (await archivio.elenca('libri')).dati;
const NESSUNO: Libro[] = [];

/** Nomi già noti, anche dai libri degli amici, per il completamento e per correggere la grafia di quelli letti. */
function notiDa(libri: Libro[]): Partial<Record<CampoScheda, string[]>> & {
  autori: string[];
  editori: string[];
  collane: string[];
} {
  const unici = (voci: (string | null)[]) =>
    [...new Set(voci.filter((v) => v !== null))].sort((a, b) => a.localeCompare(b, 'it'));
  const [editori, collane] = [libri.map((l) => l.editore), libri.map((l) => l.collana)].map(unici);
  return {
    autori: unici(libri.flatMap((l) => l.autori)),
    traduttori: unici(libri.flatMap((l) => l.traduttori)),
    curatori: unici(libri.flatMap((l) => l.curatori)),
    generi: unici(libri.flatMap((l) => l.generi)),
    editore: editori ?? [],
    collana: collane ?? [],
    editori: editori ?? [],
    collane: collane ?? [],
  };
}

type Noti = ReturnType<typeof notiDa>;

/** L'estrazione si rifà solo quando cambia ciò che si è letto, non a ogni lettera scritta. */
function useEstrazione({ foto, testo }: Bozza, noti: Noti): Estrazione {
  const copertina = foto.copertina?.righe;
  const frontespizio = foto.frontespizio?.righe;
  const colophon = foto.colophon?.righe;
  const finito = foto.finito?.righe;
  return useMemo(() => {
    const lette = {
      copertina: copertina && { righe: copertina },
      frontespizio: frontespizio && { righe: frontespizio },
      colophon: colophon && { righe: colophon },
      finito: finito && { righe: finito },
    };
    return estraiDa({ foto: lette, testo }, noti);
  }, [copertina, frontespizio, colophon, finito, testo, noti]);
}

export function SchedaLibro({ stato }: { stato: StatoSessione }) {
  const { bozza, fase, errore } = stato;
  const { io } = useSync();
  const libri = useDati(caricaLibri) ?? NESSUNO;
  const noti = useMemo(() => notiDa(libri), [libri]);
  const estrazione = useEstrazione(bozza, noti);
  const viste = useMemo(() => componi(estrazione, bozza.scelte), [estrazione, bozza.scelte]);
  // Un dettaglio letto dalla stessa riga di un campo in evidenza sta lì, accanto al suo ritaglio.
  const gruppi = useMemo(() => {
    const tutti = raggruppa(componi(estrazione, {}));
    const principale = (g: Gruppo) => g.campi.some((c) => IN_EVIDENZA.includes(c));
    return { principali: tutti.filter(principale), altri: tutti.filter((g) => !principale(g)) };
  }, [estrazione]);
  const [aperto, setAperto] = useState<CampoScheda | null>(null);
  const [dettagli, setDettagli] = useState(false);
  const [mostraErrori, setMostraErrori] = useState(false);
  const { valori, errori } = useMemo(() => interpreta(viste), [viste]);

  const inLettura = TIPI_FOTO.filter((tipo) => daLeggere(bozza.foto[tipo]));
  const occupate = stato.inArrivo.length > 0 || inLettura.length > 0;
  const gia = doppioni(
    { titolo: valori.titolo ?? '', autori: valori.autori ?? [] },
    libri.filter((libro) => eMio(libro, io)),
  );

  // Si apre un campo per volta. Chiudendosi, i suggerimenti di quello sopra farebbero scorrere la
  // pagina sotto il dito: si riporta il campo toccato dov'era.
  const apri = useCallback((campo: CampoScheda | null) => {
    const nodo = campo && document.getElementById(idCampo(campo));
    const prima = nodo?.getBoundingClientRect().top;
    flushSync(() => setAperto(campo));
    if (nodo && prima !== undefined) {
      window.scrollBy(0, nodo.getBoundingClientRect().top - prima);
    }
  }, []);

  const scegli = useCallback(
    (campo: CampoScheda, scelta: Scelta) => {
      // Tornare al valore proposto non è una correzione.
      const proposta = componi(estrazione, {}).find((v) => v.campo === campo);
      sessione.scegli(campo, scelta.testo === proposta?.testo ? null : scelta);
    },
    [estrazione],
  );

  function salva() {
    const primo = viste.find((v) => errori[v.campo])?.campo;
    if (primo) {
      flushSync(() => {
        setMostraErrori(true);
        if (DETTAGLI.includes(primo)) setDettagli(true);
      });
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

  const campo = (nome: CampoScheda, gruppo: Gruppo) => {
    const vista = viste.find((v) => v.campo === nome);
    return (
      vista && (
        <Campo
          key={nome}
          vista={vista}
          prova={vista.fonte && !compresa(vista.fonte, gruppo.fonte) ? vista.fonte : null}
          pagine={bozza}
          noti={noti[nome] ?? []}
          errore={mostraErrori ? errori[nome] : undefined}
          aperto={aperto === nome}
          apri={apri}
          scegli={scegli}
        />
      )
    );
  };
  const modificabili = (gruppo: Gruppo) => (
    <Riga key={gruppo.campi[0]} gruppo={gruppo} viste={viste} bozza={bozza}>
      {gruppo.campi.map((nome) => campo(nome, gruppo))}
    </Riga>
  );

  return (
    <div className="scheda-libro" aria-busy={fase === 'salvo'}>
      <button
        type="button"
        className="secondario"
        onClick={() => sessione.imposta({ passo: 'foto' })}
      >
        Torna alle foto
      </button>
      {Object.keys(bozza.foto).length > 0 && (
        <>
          <p>
            Confronta ogni valore con il ritaglio della foto: possono essere sbagliati anche quelli
            letti.
          </p>
          <StrisciaFoto bozza={bozza} />
        </>
      )}
      <section aria-label="Dati principali">{gruppi.principali.map(modificabili)}</section>
      <div role="status">
        {gia.map((libro) => (
          <p key={libro.id} className="avviso-foto">
            Forse è già in libreria: «{libro.titolo}»
            {[libro.autori.join(', '), libro.editore, libro.annoEdizione]
              .filter(Boolean)
              .map((v) => `, ${v}`)}
            . Puoi salvarlo lo stesso.
          </p>
        ))}
      </div>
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
      <CopertinaDaSalvare bozza={bozza} />
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
      {mostraErrori && Object.keys(errori).length > 0 && (
        <p className="errore">Prima di salvare correggi i campi segnalati.</p>
      )}
      <div role="status">
        {occupate && (
          <p>
            Prima di salvare aspetto di leggere tutte le foto: i valori possono ancora cambiare.
          </p>
        )}
      </div>
      <div className="azioni">
        <button type="button" disabled={occupate || fase === 'salvo'} onClick={salva}>
          {fase === 'salvo' ? 'Salvo…' : 'Salva in libreria'}
        </button>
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
      </div>
    </div>
  );
}

/** Un ritaglio solo, con accanto tutti i valori che vengono da quelle righe. */
function Riga({
  gruppo,
  viste,
  bozza,
  children,
}: {
  gruppo: Gruppo;
  viste: Vista[];
  bozza: Bozza;
  children: ReactNode;
}) {
  const { fonte, campi } = gruppo;
  const qui = viste.filter((v) => campi.includes(v.campo) && v.fonte && compresa(v.fonte, fonte));
  const nomi = (qui.length ? qui.map((v) => v.campo) : campi).map(etichettaDi).join(', ');
  return (
    <div className="riga" data-campi={campi.join(' ')}>
      {fonte && <Ritaglio fonte={fonte} pagine={bozza} di={nomi} />}
      <div>{children}</div>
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
    <section aria-label="Le tue foto">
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
    </section>
  );
}

function CopertinaDaSalvare({ bozza }: { bozza: Bozza }) {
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
