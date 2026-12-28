import { useCallback, useId, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { doppioni } from '../../dominio/doppioni';
import { type Libro, STATI, type Stato as StatoDiLettura } from '../../dominio/schemi';
import type { Estrazione } from '../../estrazione/tipi';
import { archivio, sessione, useDati, useSync } from '../dati';
import { type Bozza, daLeggere, estraiDa, TIPI_FOTO, testiDellaFonte } from './bozza';
import { Campo, idCampo, Stato } from './Campo';
import { Finestra } from './Finestra';
import { AzioniLettura, StatoLettura } from './PassoFoto';
import { RitagliaFoto } from './RitagliaFoto';
import { Ritaglio, Zona } from './Ritaglio';
import {
  type CampoScheda,
  componi,
  correzioni,
  DETTAGLI,
  etichettaDi,
  IN_EVIDENZA,
  interpreta,
  type Scelta,
  type Vista,
} from './scheda';
import type { StatoSessione } from './sessione';
import { PAGINE } from './testi';

const caricaLibri = async () => (await archivio.elenca('libri')).dati;
const NESSUNO: Libro[] = [];

/** Nomi già in libreria, per il completamento e per correggere la grafia di quelli letti. */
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
  const { login } = useSync();
  const libri = useDati(caricaLibri) ?? NESSUNO;
  const noti = useMemo(() => notiDa(libri), [libri]);
  const estrazione = useEstrazione(bozza, noti);
  const viste = useMemo(() => componi(estrazione, bozza.scelte), [estrazione, bozza.scelte]);
  const [aperto, setAperto] = useState<CampoScheda | null>(null);
  const [dettagli, setDettagli] = useState(false);
  const [mostraErrori, setMostraErrori] = useState(false);
  const { valori, errori } = useMemo(() => interpreta(viste), [viste]);

  const inLettura = TIPI_FOTO.filter((tipo) => daLeggere(bozza.foto[tipo]));
  const occupate = stato.inArrivo.length > 0 || inLettura.length > 0;
  const gia = doppioni({ titolo: valori.titolo ?? '', autori: valori.autori ?? [] }, libri);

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
    void sessione.salva({ ...valori, titolo }, login, {
      proposti: componi(estrazione, {}).filter((v) => v.testo).length,
      correzioni: correzioni(estrazione, viste, (fonte) => testiDellaFonte(bozza, fonte)),
    });
  }

  const campo = (nome: CampoScheda) => {
    const vista = viste.find((v) => v.campo === nome);
    return (
      vista && (
        <Campo
          key={nome}
          vista={vista}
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
  const altri = viste.filter((v) => DETTAGLI.includes(v.campo));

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
            Confronta ogni valore con la foto accanto: possono essere sbagliati anche quelli letti.
          </p>
          <StrisciaFoto bozza={bozza} />
        </>
      )}
      <section aria-label="Dati principali">{IN_EVIDENZA.map(campo)}</section>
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
        {dettagli ? DETTAGLI.map(campo) : <Riassunto viste={altri} bozza={bozza} />}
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
      <MiaLettura bozza={bozza} login={login} />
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

/** Gli altri dettagli a sezione chiusa: si leggono e si controllano, ma non si modificano. */
function Riassunto({ viste, bozza }: { viste: Vista[]; bozza: Bozza }) {
  const vuote = viste.filter((v) => v.stato === 'vuoto');
  return (
    <>
      <dl>
        {viste
          .filter((v) => v.stato !== 'vuoto')
          .map((vista) => (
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
                {vista.fonte && (
                  <Ritaglio fonte={vista.fonte} pagine={bozza} di={etichettaDi(vista.campo)} />
                )}
              </dd>
            </div>
          ))}
      </dl>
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
  if (!foto) return null;
  return (
    <section aria-labelledby="copertina-da-salvare">
      <h2 id="copertina-da-salvare">Copertina</h2>
      <p className="nota">
        È l’unica foto che si conserva. Le altre si eliminano dopo il salvataggio.
      </p>
      <Zona
        tipo="copertina"
        misure={foto}
        altezza={14}
        alt="La copertina come sarà salvata"
        {...(bozza.ritaglio && { zona: bozza.ritaglio })}
      />
      <div className="azioni">
        <button type="button" className="secondario" onClick={() => setRitaglia(true)}>
          Ritaglia la copertina
        </button>
      </div>
      {ritaglia && (
        <RitagliaFoto
          key={foto.id}
          tipo="copertina"
          foto={foto}
          iniziale={bozza.ritaglio}
          chiudi={() => setRitaglia(false)}
          usa={(ritaglio) => {
            setRitaglia(false);
            sessione.imposta({ ritaglio });
          }}
        />
      )}
    </section>
  );
}

const NOMI_STATI: Record<StatoDiLettura, string> = {
  'da-leggere': 'Da leggere',
  'in-lettura': 'In lettura',
  letto: 'Letto',
  abbandonato: 'Abbandonato',
};
const VOTI = Array.from({ length: 10 }, (_, i) => (i + 1) / 2);

function MiaLettura({ bozza, login }: { bozza: Bozza; login: string | null }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="modulo">
      <h2 id={id}>La tua lettura</h2>
      {login ? (
        <>
          <label>
            A che punto sei (facoltativo)
            <select
              value={bozza.stato ?? ''}
              onChange={(evento) => {
                const scelto = STATI.find((s) => s === evento.target.value) ?? null;
                sessione.imposta({ stato: scelto, ...(!scelto && { voto: null }) });
              }}
            >
              <option value="">Non lo indico</option>
              {STATI.map((s) => (
                <option key={s} value={s}>
                  {NOMI_STATI[s]}
                </option>
              ))}
            </select>
          </label>
          {bozza.stato && (
            <label>
              Voto (facoltativo)
              <select
                value={bozza.voto ?? ''}
                onChange={(evento) =>
                  sessione.imposta({ voto: Number(evento.target.value) || null })
                }
              >
                <option value="">Nessun voto</option>
                {VOTI.map((voto) => (
                  <option key={voto} value={voto}>
                    {String(voto).replace('.', ',')} su 5
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      ) : (
        <p>
          Per indicare a che punto sei e dare un voto,{' '}
          <a href="#/impostazioni">collega prima GitHub</a>. La bozza resta qui.
        </p>
      )}
    </section>
  );
}
