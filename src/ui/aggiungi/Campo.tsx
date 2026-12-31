import { useState } from 'react';
import type { Visibile } from '../../archivio/visibili';
import { conGeneri } from '../../dominio/generi';
import { TESTO_MASSIMO } from '../../dominio/schemi';
import type { TipoFoto } from '../../estrazione/tipi';
import { SceltaGeneri } from '../generi/SceltaGeneri';
import { type Bozza, TIPI_FOTO, testiDi } from './bozza';
import { Ritaglio } from './Ritaglio';
import {
  type CampoScheda,
  completa,
  daRighe,
  etichettaDi,
  type Fonte,
  genereDi,
  type Scelta,
  separa,
  type Vista,
} from './scheda';
import { PAGINE } from './testi';

const STATI = {
  letto: { testo: 'Letto', segno: 'M3 5h10M3 8h10M3 11h6' },
  'da-controllare': { testo: 'Da controllare', segno: 'M8 2l6.5 12h-13zM8 6.5v3.5M8 12v.01' },
  vuoto: { testo: 'Vuoto', segno: 'M3 8h2M7 8h2M11 8h2' },
  inserito: { testo: 'Inserito da te', segno: 'M3 13l1-3 7-7 2 2-7 7z' },
  ripreso: { testo: 'Dall’altra edizione', segno: 'M5 2h8v10H5zM3 4v10h8' },
} as const;

/** Lo stato si capisce dalla parola e dal segno, non solo dal colore. Nessuno dice "sicuro". */
export function Stato({ vista }: { vista: Vista }) {
  const { testo, segno } = STATI[vista.stato];
  const quante = vista.stato === 'vuoto' ? vista.alternative.length : 0;
  return (
    <span className="stato-campo" data-stato={vista.stato}>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d={segno} />
      </svg>
      {testo}
      {quante > 0 && (quante === 1 ? ', 1 suggerimento' : `, ${quante} suggerimenti`)}
    </span>
  );
}

export const idCampo = (campo: CampoScheda) => `campo-${campo}`;

export function Campo({
  vista,
  prova,
  pagine,
  noti,
  dati,
  autori,
  errore,
  aperto,
  apri,
  scegli,
}: {
  vista: Vista;
  /** Da dove viene il valore, se non si vede già nel ritaglio della riga. */
  prova: Fonte | null;
  pagine: Pick<Bozza, 'foto' | 'testo'>;
  noti: string[];
  dati: Visibile | undefined;
  /** Gli autori come sono ora: da loro dipende quali generi proporre per primi. */
  autori: string;
  errore: string | undefined;
  aperto: boolean;
  apri: (campo: CampoScheda | null) => void;
  scegli: (campo: CampoScheda, scelta: Scelta) => void;
}) {
  const { campo, testo, fonte } = vista;
  const id = idCampo(campo);
  const nome = etichettaDi(campo);
  const genere = genereDi(campo);
  const comuni = {
    id,
    value: testo,
    'aria-describedby': `${id}-stato${errore ? ` ${id}-errore` : ''}`,
    'aria-invalid': errore ? true : undefined,
    autoComplete: 'off',
    onFocus: () => apri(campo),
  };
  // Il ritaglio resta anche mentre si corregge: è lì che si guarda.
  const scrivi = (nuovo: string) => scegli(campo, { testo: nuovo, fonte });
  if (campo === 'generi') {
    const generi = separa(testo);
    return (
      <div className="campo" id={`${id}-zona`} tabIndex={-1} data-campo={campo}>
        <SceltaGeneri
          titolo={nome}
          dati={dati}
          libro={{ id: null, autori: separa(autori), generi }}
          scelti={generi}
          cambia={(genere, presente) => scrivi(conGeneri(generi, [[genere, presente]]).join(', '))}
        />
      </div>
    );
  }
  return (
    <div
      className="campo"
      id={`${id}-zona`}
      tabIndex={-1}
      data-campo={campo}
      data-stato={vista.stato}
    >
      <div className="intestazione">
        <label htmlFor={id}>
          {nome}
          {/* Solo quando servono: lo spazio sul telefono è poco. */}
          {genere === 'elenco' && (aperto || !testo) && <small> separati da virgole</small>}
          {campo === 'titolo' && !testo.trim() && <small> obbligatorio</small>}
        </label>
        <span id={`${id}-stato`}>
          <Stato vista={vista} />
        </span>
      </div>
      <div className="valore">
        {genere === 'anno' || genere === 'numero' ? (
          <input {...comuni} inputMode="numeric" onChange={(e) => scrivi(e.target.value)} />
        ) : (
          // Più righe, così un titolo lungo si vede tutto e si può confrontare con la foto.
          <textarea
            {...comuni}
            maxLength={TESTO_MASSIMO}
            rows={Math.min(4, Math.max(1, Math.ceil(testo.length / 30)))}
            onChange={(e) => scrivi(e.target.value.replace(/\s*\n\s*/g, ' '))}
            onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
          />
        )}
        {prova && <Ritaglio fonte={prova} pagine={pagine} di={nome} />}
      </div>
      {errore && (
        <p id={`${id}-errore`} className="errore">
          {errore}
        </p>
      )}
      {aperto && (
        <Suggerimenti
          vista={vista}
          pagine={pagine}
          noti={noti}
          scegli={(scelta) => scegli(campo, scelta)}
          chiudi={() => apri(null)}
        />
      )}
    </div>
  );
}

function Suggerimenti({
  vista,
  pagine,
  noti,
  scegli,
  chiudi,
}: {
  vista: Vista;
  pagine: Pick<Bozza, 'foto' | 'testo'>;
  noti: string[];
  scegli: (scelta: Scelta) => void;
  chiudi: () => void;
}) {
  const { campo, testo, alternative, fonte } = vista;
  const [dalTesto, setDalTesto] = useState(false);
  const nome = etichettaDi(campo);
  const completamenti = completa(campo, testo, noti);
  const lette = TIPI_FOTO.filter((tipo) => testiDi(pagine, tipo).length > 0);
  if (!alternative.length && !completamenti.length && !lette.length) return null;
  return (
    <fieldset className="suggerimenti">
      <legend className="nascosto">Suggerimenti per {nome}</legend>
      {completamenti.length > 0 && (
        <>
          <p>Già in libreria</p>
          <div className="azioni">
            {completamenti.map((voce) => (
              <button
                key={voce}
                type="button"
                className="secondario"
                onClick={() => scegli({ testo: voce, fonte })}
              >
                {voce}
              </button>
            ))}
          </div>
        </>
      )}
      {alternative.length > 0 && (
        <>
          <p>{alternative.length === 1 ? 'Un’altra possibilità' : 'Altre possibilità'}</p>
          <ul>
            {alternative.map((altra) => (
              <li key={altra.testo}>
                <button
                  type="button"
                  className="secondario"
                  aria-label={`Usa «${altra.testo}» per ${nome}`}
                  onClick={() => scegli(altra)}
                >
                  {altra.testo}
                </button>
                <Ritaglio fonte={altra.fonte} pagine={pagine} di={`${nome}: ${altra.testo}`} />
              </li>
            ))}
          </ul>
        </>
      )}
      {dalTesto && <DalTesto campo={campo} lette={lette} pagine={pagine} scegli={scegli} />}
      <div className="azioni">
        {lette.length > 0 && (
          <button
            type="button"
            className="secondario"
            aria-expanded={dalTesto}
            onClick={() => setDalTesto(!dalTesto)}
          >
            Prendi dal testo
          </button>
        )}
        <button type="button" className="secondario" onClick={chiudi}>
          Chiudi i suggerimenti
        </button>
      </div>
    </fieldset>
  );
}

/** Tutte le righe lette. Un tocco assegna la riga al campo; altri tocchi ne aggiungono altre. */
function DalTesto({
  campo,
  lette,
  pagine,
  scegli,
}: {
  campo: CampoScheda;
  lette: TipoFoto[];
  pagine: Pick<Bozza, 'foto' | 'testo'>;
  scegli: (scelta: Scelta) => void;
}) {
  const [prese, setPrese] = useState<{ foto: TipoFoto; righe: number[] } | null>(null);
  const unaSola = !['testo', 'elenco'].includes(genereDi(campo)) || campo === 'isbn';

  function tocca(foto: TipoFoto, riga: number) {
    const prima = prese?.foto === foto && !unaSola ? prese.righe : [];
    const righe = prima.includes(riga) ? prima.filter((r) => r !== riga) : [...prima, riga];
    setPrese({ foto, righe });
    const testi = testiDi(pagine, foto);
    const testo = daRighe(
      campo,
      righe.map((r) => testi[r] ?? ''),
    );
    scegli({ testo: testo ?? '', fonte: { foto, righe } });
  }

  return (
    <div className="righe-lette">
      {lette.map((foto) => {
        // Per un anno si offrono solo le righe che ne contengono uno.
        const utili = testiDi(pagine, foto).flatMap((testo, riga) =>
          daRighe(campo, [testo]) === null ? [] : [{ testo, riga }],
        );
        if (!utili.length) return null;
        return (
          <div key={foto}>
            <p>{PAGINE[foto].nome}</p>
            {utili.map(({ testo, riga }) => (
              <button
                key={riga}
                type="button"
                aria-pressed={prese?.foto === foto && prese.righe.includes(riga)}
                onClick={() => tocca(foto, riga)}
              >
                {testo}
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}
